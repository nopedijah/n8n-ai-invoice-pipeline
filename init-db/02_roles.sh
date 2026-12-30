(
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v editor_pass="$N8N_DB_PASSWORD" -v ledger_pass="$INVOICE_DB_PASSWORD" <<'SQL'
CREATE ROLE editor LOGIN PASSWORD :'editor_pass';
CREATE SCHEMA editor AUTHORIZATION editor;
CREATE ROLE intake LOGIN PASSWORD :'ledger_pass';
REVOKE EXECUTE ON FUNCTION capture(jsonb), decide(bigint,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION capture(jsonb), decide(bigint,boolean) TO intake;
GRANT SELECT ON invoices TO intake;
GRANT INSERT ON audit_logs TO intake;
SQL
)
