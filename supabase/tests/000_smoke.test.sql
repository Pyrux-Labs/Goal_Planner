-- Smoke test so the pgTAP pipeline runs from F1. Real RLS/schema tests arrive in F2.
begin;
select plan(2);

select has_extension('pgtap', 'pgTAP is available to the test runner');
select is(current_setting('server_version_num')::int / 10000, 17, 'Postgres major version is 17');

select * from finish();
rollback;
