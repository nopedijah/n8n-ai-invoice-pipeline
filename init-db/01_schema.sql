CREATE TYPE invoice_status AS ENUM ('auto_approved','needs_review','approved','rejected');
CREATE TABLE invoices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vendor text, invoice_number text, invoice_date date, due_date date,
  currency text, subtotal numeric, tax numeric, total numeric,
  confidence numeric CHECK (confidence BETWEEN 0 AND 1),
  status invoice_status NOT NULL,
  reasons jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vendor,invoice_number)
);
CREATE INDEX review_queue ON invoices(status,created_at);
CREATE TABLE invoice_line_items (
  invoice_id bigint REFERENCES invoices NOT NULL,
  position int NOT NULL, description text, amount numeric,
  PRIMARY KEY(invoice_id,position)
);
CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id bigint REFERENCES invoices, event text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_history ON audit_logs(invoice_id,created_at);

CREATE FUNCTION capture(doc jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  rec invoices;
BEGIN
  INSERT INTO invoices(vendor,invoice_number,invoice_date,due_date,currency,subtotal,tax,total,confidence,status,reasons)
  SELECT vendor,invoice_number,invoice_date,due_date,currency,subtotal,tax,total,confidence,status,reasons
  FROM jsonb_populate_record(NULL::invoices,doc)
  ON CONFLICT (vendor,invoice_number) DO NOTHING RETURNING * INTO rec;
  IF rec.id IS NULL THEN
    SELECT * INTO rec FROM invoices WHERE vendor=doc->>'vendor' AND invoice_number=doc->>'invoice_number';
    INSERT INTO audit_logs(invoice_id,event) VALUES(rec.id,'duplicate_skipped');
    RETURN NULL;
  END IF;
  INSERT INTO invoice_line_items
  SELECT rec.id, ord, item->>'description',(item->>'amount')::numeric
  FROM jsonb_array_elements(doc->'line_items') WITH ORDINALITY AS items(item,ord);
  INSERT INTO audit_logs(invoice_id,event) VALUES(rec.id,rec.status::text);
  RETURN to_jsonb(rec);
END $$;

CREATE FUNCTION decide(target bigint, accepted boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE outcome invoice_status;
BEGIN
  IF accepted IS NULL THEN RAISE EXCEPTION 'Decision required'; END IF;
  UPDATE invoices SET status=CASE WHEN accepted THEN 'approved'::invoice_status ELSE 'rejected' END
  WHERE id=target AND status='needs_review' RETURNING status INTO outcome;
  IF NOT FOUND THEN RAISE EXCEPTION 'No pending invoice'; END IF;
  INSERT INTO audit_logs(invoice_id,event) VALUES(target,outcome::text);
END $$;
