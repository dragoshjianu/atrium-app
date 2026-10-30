-- Unit 1 core_foundation: the schema private, platform constants, audit_log (grants, append-only guard),
-- the generic audit trigger and the ownership immutability trigger. Probe tables are temporary and
-- everything is rolled back. Attribution of client_user and platform_admin is tested in 0020.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Schema and platform constants
select has_schema('private', 'the schema private exists');
select is(private.platform_audit_retention_months(), 24, 'audit retention is 24 months');
select is(private.platform_module_grace_days(), 30, 'module grace period is 30 days');
select is(
  (select array_agg(p.provolatile::text order by p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('platform_audit_retention_months', 'platform_module_grace_days')),
  array['s', 's'],
  'platform constants are STABLE'
);
select is_empty(
  $$ select f from unnest(array['private.platform_audit_retention_months()',
                                 'private.audit_log_guard()', 'private.audit_row_change()',
                                 'private.ownership_immutable()']) as f
      where has_function_privilege('authenticated', f, 'EXECUTE') $$,
  'authenticated cannot execute the unit 1 functions other than platform_module_grace_days (unit 9)'
);

-- audit_log grants
select table_privs_are('public', 'audit_log', 'authenticated', array['SELECT'], 'authenticated may only SELECT audit_log');
select table_privs_are('public', 'audit_log', 'anon', array[]::text[], 'anon has no privilege on audit_log');
select table_privs_are('public', 'audit_log', 'service_role', array[]::text[], 'service_role has no privilege on audit_log');
select is_empty(
  $$ select a.privilege_type
       from pg_catalog.pg_class c
      cross join lateral aclexplode(c.relacl) as a
      where c.oid = 'public.audit_log_id_seq'::regclass
        and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid, 'service_role'::regrole::oid) $$,
  'the audit_log sequence is granted to no API role'
);

-- authenticated: no row before the read policies of unit 2, no write
insert into public.audit_log (actor_kind, action, entity_table) values ('system', 'read_probe', 'audit_log');
set local role authenticated;
select is_empty('select id from public.audit_log', 'authenticated reads no row before the read policies of unit 2');
select throws_ok(
  $$ insert into public.audit_log (actor_kind, action, entity_table) values ('system', 'x', 'x') $$,
  '42501', null, 'authenticated cannot insert into audit_log'
);
select throws_ok($$ update public.audit_log set action = 'x' $$, '42501', null, 'authenticated cannot update audit_log');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'authenticated cannot delete from audit_log');
reset role;

-- Append-only guard, as the table owner
select lives_ok(
  $$ insert into public.audit_log (occurred_at, actor_kind, action, entity_table)
     values ('2000-01-01', 'system', 'backdate_probe', 'audit_log') $$,
  'the owner can insert'
);
select is(
  (select occurred_at from public.audit_log where action = 'backdate_probe'),
  now(),
  'an insert always gets occurred_at = now()'
);
select throws_ok(
  $$ update public.audit_log set action = 'changed' where action = 'backdate_probe' $$,
  '42501', 'audit_log is append-only: UPDATE is not allowed', 'UPDATE is blocked, also for the owner'
);
select throws_ok(
  $$ delete from public.audit_log where action = 'backdate_probe' $$,
  '42501', null, 'a recent entry cannot be deleted, also by the owner'
);
select throws_ok(
  $$ truncate public.audit_log $$,
  '42501', 'audit_log is append-only: TRUNCATE is not allowed', 'TRUNCATE is blocked'
);
-- Expired entries: inserted with the row guard disabled, in this transaction only
alter table public.audit_log disable trigger audit_log_guard_row;
insert into public.audit_log (occurred_at, actor_kind, action, entity_table) values
  (now() - interval '24 months' - interval '1 day', 'system', 'expired_probe', 'audit_log'),
  (now() - interval '24 months' + interval '1 day', 'system', 'boundary_probe', 'audit_log');
alter table public.audit_log enable trigger audit_log_guard_row;
select lives_ok(
  $$ delete from public.audit_log where action = 'expired_probe' $$,
  'an entry older than the retention period can be deleted'
);
select is(
  (select count(*) from public.audit_log where action = 'expired_probe'),
  0::bigint,
  'the expired entry is gone'
);
select throws_ok(
  $$ delete from public.audit_log where action = 'boundary_probe' $$,
  '42501', null, 'an entry one day inside the retention period cannot be deleted'
);

-- Generic audit trigger
create temp table audit_probe (
  id uuid primary key,
  client_id uuid,
  site_id uuid,
  status text,
  email text,
  note text
);
create trigger audit_probe_audit
after insert or update or delete on audit_probe
for each row execute function private.audit_row_change('client_id', 'site_id', 'status');

select set_config('request.jwt.claims', '', true);
insert into audit_probe values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000c001',
   '00000000-0000-0000-0000-00000000d001', 'open', 'probe@example.test', null);
select is(
  (select jsonb_build_object('actor_kind', actor_kind, 'actor_user_id', actor_user_id, 'entity_id', entity_id,
                             'client_id', client_id, 'site_id', site_id, 'changes', changes)
     from public.audit_log where entity_table = 'audit_probe' and action = 'insert'),
  '{"actor_kind": "system", "actor_user_id": null, "entity_id": "00000000-0000-0000-0000-00000000a001",
    "client_id": "00000000-0000-0000-0000-00000000c001", "site_id": "00000000-0000-0000-0000-00000000d001",
    "changes": {"values": {"client_id": {"new": "00000000-0000-0000-0000-00000000c001"},
                           "site_id": {"new": "00000000-0000-0000-0000-00000000d001"},
                           "status": {"new": "open"}},
                "masked": ["email"]}}'::jsonb,
  'an insert with no user is system; allowlisted values, other non-null columns by name, the key in entity_id'
);

update audit_probe set status = 'closed', email = 'other@example.test'
 where id = '00000000-0000-0000-0000-00000000a001';
select is(
  (select changes from public.audit_log where entity_table = 'audit_probe' and action = 'update'),
  '{"values": {"status": {"old": "open", "new": "closed"}}, "masked": ["email"]}'::jsonb,
  'an update records only the changed columns'
);

update audit_probe set status = 'closed' where id = '00000000-0000-0000-0000-00000000a001';
select is(
  (select count(*) from public.audit_log where entity_table = 'audit_probe'),
  2::bigint,
  'an update that changes nothing writes no entry'
);

delete from audit_probe where id = '00000000-0000-0000-0000-00000000a001';
select is(
  (select changes from public.audit_log where entity_table = 'audit_probe' and action = 'delete'),
  '{"values": {"client_id": {"old": "00000000-0000-0000-0000-00000000c001"},
               "site_id": {"old": "00000000-0000-0000-0000-00000000d001"},
               "status": {"old": "closed"}},
    "masked": ["email"]}'::jsonb,
  'a delete records the old allowlisted values'
);

create temp table audit_probe_parent (id uuid primary key);
create function pg_temp.audit_probe_parent_ai()
returns trigger
language plpgsql
as $$
begin
  insert into pg_temp.audit_probe (id, status) values (new.id, 'from_trigger');
  return null;
end;
$$;
create trigger audit_probe_parent_ai
after insert on audit_probe_parent
for each row execute function pg_temp.audit_probe_parent_ai();

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b1"}', true);
insert into audit_probe_parent values ('00000000-0000-0000-0000-00000000a002');
select set_config('request.jwt.claims', '', true);
select is(
  (select jsonb_build_object('actor_kind', actor_kind, 'actor_user_id', actor_user_id)
     from public.audit_log
    where entity_table = 'audit_probe' and entity_id = '00000000-0000-0000-0000-00000000a002'),
  '{"actor_kind": "system", "actor_user_id": "00000000-0000-0000-0000-0000000000b1"}'::jsonb,
  'a change made by another trigger is system, with the user who caused it'
);

create temp table audit_probe_pair (
  site_id uuid,
  kind text,
  user_id uuid,
  primary key (site_id, kind)
);
create trigger audit_probe_pair_audit
after insert or update or delete on audit_probe_pair
for each row execute function private.audit_row_change('site_id', 'kind');
insert into audit_probe_pair values
  ('00000000-0000-0000-0000-00000000d001', 'reception', '00000000-0000-0000-0000-00000000e001');
select is(
  (select jsonb_build_object('entity_id', entity_id, 'site_id', site_id, 'changes', changes)
     from public.audit_log where entity_table = 'audit_probe_pair'),
  '{"entity_id": "00000000-0000-0000-0000-00000000d001/reception",
    "site_id": "00000000-0000-0000-0000-00000000d001",
    "changes": {"values": {}, "masked": ["user_id"]}}'::jsonb,
  'a composite key is recorded in key order joined with /, and key columns are not repeated in changes'
);

-- Ownership immutability
create temp table owned_probe (
  id uuid primary key,
  client_id uuid not null,
  site_id uuid,
  status text
);
create trigger owned_probe_immutable
before update on owned_probe
for each row execute function private.ownership_immutable();
insert into owned_probe values
  ('00000000-0000-0000-0000-00000000a003', '00000000-0000-0000-0000-00000000c001',
   '00000000-0000-0000-0000-00000000d001', 'open');
select throws_ok(
  $$ update owned_probe set client_id = '00000000-0000-0000-0000-00000000c002' $$,
  '23514', null, 'client_id cannot change'
);
select throws_ok(
  $$ update owned_probe set site_id = '00000000-0000-0000-0000-00000000d002' $$,
  '23514', null, 'site_id cannot change'
);
select lives_ok($$ update owned_probe set status = 'closed' $$, 'other columns can change');

select * from finish();
rollback;
