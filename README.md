# Invoice triage for finance teams

**Two invoices clear automatically. One goes to finance for a $100 discrepancy, even at 97% model confidence.** Run the included fixtures offline with `node scripts/validator.mjs`.

![Invoice triage example](assets/portfolio-1-n8n-pipeline.png)

## Overview

This self-hosted n8n template accepts one text-based PDF per authenticated request. OpenAI returns structured fields, JavaScript checks them in integer cents, and PostgreSQL records the invoice, lines and audit event in one transaction. Slack delivers summaries and collects decisions. Approval updates a ledger entry only. It never moves money.

| Fixture | Stated total | Expected route |
|---|---:|---|
| Atlas Cloud Labs · AC-2048 | $480 | Auto-approved |
| Fieldstone Advisory · FA-9031 | $2,754 | Auto-approved |
| Harbor Print Studio · HP-1072 | $1,234 | Review. Lines plus tax equal $1,134 |

## Architecture

```mermaid
flowchart LR
 A[Authenticated PDF upload] --> B[Extract text] --> C[OpenAI JSON schema]
 C --> D[Postgres lookup] --> E{Validation}
 E -->|Pass| F[Save auto_approved]
 E -->|Exception| G[Save needs_review]
 F --> H[Slack summary]
 F -.-> I[Optional Sheets]
 G --> J[Slack approval] --> K[Record decision]
 L[Error trigger] --> M[Audit failure]
```

A unique vendor and invoice number pair closes the race between lookup and insert. Replays log `duplicate_skipped` and return no new invoice. Missing identifiers require manual reconciliation. The first valid decision closes the pending record. Repeated decisions fail.

## 5-minute quickstart

For a local preview, use Node 20+ and run the fixture command above. For live intake, prepare Docker Compose v2, a TLS reverse proxy, OpenAI access and a Slack bot invited to a private finance channel.

1. Copy `.env.example` to `.env`, set permissions to 600 and replace all four database and encryption placeholders with independent values from `openssl rand -hex 32`. Set the HTTPS public URL with a trailing slash. Keep the encryption key stable.
2. Run `docker compose config --quiet && docker compose up -d --wait`. Route one trusted proxy to loopback port 5678. Restrict editor access, allow production webhook and waiting callbacks, then create the owner account. Initialization runs only on an empty PostgreSQL volume.
3. In n8n choose **Import from File** and open [the workflow](workflows/invoice-triage-pipeline.json). Save it. In workflow settings select this same workflow as the error workflow. Assign credentials as listed below.
4. Replace both Slack channel IDs, leave Sheets disabled and publish the workflow. Set the local shell variables `WEBHOOK_URL` and `INVOICE_TOKEN` to your base URL and inbound token. Run the upload below.
5. Confirm the Slack request and review the source PDF. Reject the mismatch. Check the ledger with the read-only queries below. A webhook receipt confirms intake only. Live model extractions can vary.

```sh
curl --fail-with-body -H "X-Invoice-Key: $INVOICE_TOKEN" \
  -F 'data=@samples/inv_003_mismatch_edge_case.pdf;type=application/pdf' \
  "${WEBHOOK_URL}webhook/invoices"

docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT id, invoice_number, total, status, reasons FROM invoices ORDER BY id DESC LIMIT 10;
SELECT invoice_id, event, created_at FROM audit_logs ORDER BY id DESC LIMIT 15;
SQL
```


| Node | n8n credential |
|---|---|
| Invoice PDF | Header Auth with `X-Invoice-Key` and an independent random token |
| Structured extraction | Separate Header Auth with `Authorization` and `Bearer YOUR_OPENAI_KEY` |
| All PostgreSQL nodes | Host `postgres`, port 5432, database from POSTGRES_DB, user `intake`, password from INVOICE_DB_PASSWORD. Internal Compose network only |
| Both Slack nodes | Slack API credential with bot token, `chat:write` and access to the chosen channel. Incoming webhooks alone cannot handle decisions |
| Optional Sheets sync | Google Sheets credential and a shared spreadsheet with an Invoices tab and headers id, total, status |

## Security & cost controls

- Self-hosting covers orchestration and storage. Up to 40,000 text characters go to OpenAI. Slack receives limited ledger details. Obtain data-processing approval first. Waiting executions can retain documents. Encrypt backups and restrict database access.
- Enforce PDF type, size, rate and sender limits at the proxy. Scan untrusted uploads. Image-only files require upstream OCR. Use dedicated credentials and rotate them. Changing environment variables alone does not rotate initialized database users.
- Model output is untrusted. The template checks dates, supported currencies, required values, line totals and confidence. Confidence is self-reported. It cannot establish vendor identity, PO authorization or fraud clearance.
- Slack approval links grant authority to whoever holds them. Restrict channel membership, disable link scanning for decision links where appropriate, and require authenticated approver identity and an audit of the actor before regulated use.
- Set provider spend limits. Output is capped at 3,500 tokens. Pin a tested n8n image digest before rollout. Monitor stale pending rows and failed executions externally. A database outage also disables database error logging. Recover failed notifications separately because re-uploading a stored invoice skips delivery.

## Customization guide

1. For email or Drive, place one attachment in binary field `data` per execution before **Extract text**. Scanned invoices need OCR first.
2. Change the model and strict response schema in **Structured extraction**. To require a PO, add it to the schema, database, fixtures and both validators. The current exception is triggered by arithmetic.
3. Adjust the 0.90 threshold or currency allowlist in both **Validate invoice** and `scripts/validator.mjs`. Re-run verification. Negative credit notes and non-cent currencies require separate rules.
4. Configure and enable the Sheets node for automatic approvals only. For CRM delivery use the ledger ID as an idempotency key. Add a separate post-decision export if needed.

## Verification

The offline CLI pairs source text with a recorded extraction in each JSON file. It makes no network calls. Tests execute the workflow Code node against the same fixtures and additional edge cases.

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install PyYAML pglast
python scripts/verify_repo.py
# Optional embedded PostgreSQL integration test
npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4
node scripts/test_db.mjs
# Optional artwork rebuild with installed Google Chrome
pip install playwright
python scripts/render.py
```

The verifier uses Compose config when Docker is available and checks YAML independently. Live credentials, n8n import, Slack callbacks and restoration from backup require staging acceptance.

## Portfolio kit

[45-second walkthrough](DEMO_SCRIPT_45S.md) · [n8n cover](assets/catalog-1-n8n-cover.png) · [MCP reference design](assets/portfolio-2-mcp-server.png) · [MCP cover](assets/catalog-2-mcp-cover.png)

The MCP visuals describe a separate service offering. This repository ships the invoice workflow. The portfolio approval panel is an illustration.
