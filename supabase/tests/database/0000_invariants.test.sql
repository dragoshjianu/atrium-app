-- Invariants checked from the catalog after every unit (SPRINTS.md, Sprint 3, build rules;
-- docs/schema/core.md, Function placement).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select is_empty(
  $$ select c.oid::regclass::text
       from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every table in public has RLS enabled'
);

select is_empty(
  $$ select p.oid::regprocedure::text
       from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) as cfg
                         where cfg like 'search_path=%') $$,
  'every SECURITY DEFINER function in public and private has a fixed search_path'
);

select is_empty(
  $$ select c.oid::regclass::text || ' ' || a.privilege_type
       from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(c.relacl) as a
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
        and a.grantee in (0, 'anon'::regrole::oid) $$,
  'no table, view or sequence in public is granted to anon or PUBLIC'
);

select is_empty(
  $$ select p.oid::regprocedure::text
       from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef $$,
  'no SECURITY DEFINER function in public'
);

select is_empty(
  $$ select p.oid::regprocedure::text
       from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and (p.proacl is null
             or exists (select 1 from aclexplode(p.proacl) as a
                         where a.grantee in (0, 'anon'::regrole::oid) and a.privilege_type = 'EXECUTE')) $$,
  'neither PUBLIC nor anon can execute a function in private'
);

select ok(
  not has_schema_privilege('anon', 'private', 'USAGE'),
  'anon has no USAGE on the schema private'
);

select is_empty(
  $$ select c.oid::regclass::text || ' ' || a.grantee::regrole::text || ' ' || a.privilege_type
       from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(c.relacl) as a
      where n.nspname = 'public'
        and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid, 'service_role'::regrole::oid)
        and (c.relkind = 'S' or (c.relkind in ('r', 'p') and a.privilege_type not in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))) $$,
  'the API roles have no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN on a table and nothing on a sequence in public'
);

select is_empty(
  $$ select p.oid::regprocedure::text
       from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and (p.proacl is null
             or exists (select 1 from aclexplode(p.proacl) as a
                         where a.grantee in (0, 'anon'::regrole::oid) and a.privilege_type = 'EXECUTE')) $$,
  'neither PUBLIC nor anon can execute a function in public'
);

select * from finish();
rollback;
