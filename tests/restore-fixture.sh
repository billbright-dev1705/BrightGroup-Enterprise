#!/usr/bin/env bash
set -euo pipefail
# Never connect the synthetic restore test to production.
test "${PGHOST:-}" != "" || test -n "${PGPORT:-}"
createdb fixture_source
psql -X -v ON_ERROR_STOP=1 -d fixture_source -f tests/desk-subscription.sql -f tests/staff-security.sql -f tests/desk-teams.sql -f tests/platform-activity.sql -f tests/gateway.sql -f tests/desk-workspace.sql -f tests/desk-assets.sql
createdb fixture_restore
pg_dump -Fc fixture_source | pg_restore --exit-on-error -d fixture_restore
for database in fixture_source fixture_restore; do
  psql -X -v ON_ERROR_STOP=1 -d "$database" -c "
    select public.ensure((select count(*)=1 from public.tickets));
    select public.ensure((select entries->0->>'text'='Fixture note' from public.ticket_internal_notes));
    select public.ensure((select count(*)=2 from bgoc_private.claim_audit));
    select public.ensure((select relrowsecurity from pg_class where oid='public.ticket_internal_notes'::regclass));
    select public.ensure(not has_function_privilege('anon','public.elloling_desk_status(boolean)','EXECUTE'));"
done
echo 'Synthetic PostgreSQL dump restored and checked'
