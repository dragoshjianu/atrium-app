-- Unit 4 visitor_settings: visitor_client_settings and visitor_site_settings (clients trigger, CHECKs,
-- shorten-only retention, read and write policies, audit) and visitor_site_effective_settings. Test accounts
-- use the prefix 40000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(62);

-- Short ids: c = clients, d = sites, e = accounts, f = support sessions.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('40000000-0000-0000-0000-00000000' || p)::uuid $$;

-- What the current account sees of the test rows, as sorted labels: client rows (A, B) and site rows (A:A1);
-- then, after a bar, the test sites for which visitor_site_effective_settings returns a row.
create function pg_temp.seen() returns text language sql
as $$ select coalesce((select string_agg(x, ' ' order by x collate "C") from (
            select case client_id when pg_temp.id('c00a') then 'A' else 'B' end as x
              from public.visitor_client_settings where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b'))
            union all
            select case client_id when pg_temp.id('c00a') then 'A' else 'B' end || ':'
                   || case site_id when pg_temp.id('d0a1') then 'A1' when pg_temp.id('d0a2') then 'A2' else 'B1' end
              from public.visitor_site_settings where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b'))) s), '')
        || ' | ' || coalesce((select string_agg(x, ' ' order by x collate "C") from (
            select case e.site_id when pg_temp.id('d0a1') then 'A1' when pg_temp.id('d0a2') then 'A2' else 'B1' end as x
              from unnest(array[pg_temp.id('d0a1'), pg_temp.id('d0a2'), pg_temp.id('d0b1')]) as t(id)
             cross join lateral public.visitor_site_effective_settings(t.id) as e) s), '') $$;

-- Rows changed by the current account (RLS filters silently on update and delete).
create function pg_temp.upd_client(p_client text, p_minutes int) returns int language sql
as $$ with u as (update public.visitor_client_settings set host_wait_minutes = p_minutes
                  where client_id = pg_temp.id(p_client) returning 1) select count(*)::int from u $$;
create function pg_temp.upd_site(p_site text, p_minutes int) returns int language sql
as $$ with u as (update public.visitor_site_settings set host_wait_minutes = p_minutes
                  where site_id = pg_temp.id(p_site) returning 1) select count(*)::int from u $$;
create function pg_temp.del_site(p_site text) returns int language sql
as $$ with u as (delete from public.visitor_site_settings where site_id = pg_temp.id(p_site) returning 1)
      select count(*)::int from u $$;

-- Catalog: grants, functions
select is(
  (select jsonb_object_agg(t, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                 from unnest(array['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']) as p
                                where has_table_privilege('authenticated', 'public.' || t, p)))
     from unnest(array['visitor_client_settings', 'visitor_site_settings']) as t),
  '{"visitor_client_settings": ["SELECT"], "visitor_site_settings": ["DELETE", "SELECT"]}'::jsonb,
  'authenticated has SELECT on both tables and DELETE on the site table at table level'
);
select is(
  (select jsonb_object_agg(t || ' ' || p, (select coalesce(jsonb_agg(a.attname::text order by a.attname::text collate "C"), '[]'::jsonb)
                                             from pg_catalog.pg_attribute a
                                            where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped
                                              and has_column_privilege('authenticated', ('public.' || t)::regclass, a.attnum, p)))
     from unnest(array['visitor_client_settings', 'visitor_site_settings']) as t
    cross join unnest(array['INSERT', 'UPDATE']) as p),
  '{"visitor_client_settings INSERT": [],
    "visitor_client_settings UPDATE": ["auto_checkout_time", "host_wait_minutes", "number_retention_months", "office_walk_ins_allowed", "retention_months", "working_hours_end", "working_hours_start"],
    "visitor_site_settings INSERT": ["auto_checkout_time", "client_id", "host_wait_minutes", "number_retention_months", "office_walk_ins_allowed", "retention_months", "site_id", "working_hours_end", "working_hours_start"],
    "visitor_site_settings UPDATE": ["auto_checkout_time", "host_wait_minutes", "number_retention_months", "office_walk_ins_allowed", "retention_months", "working_hours_end", "working_hours_start"]}'::jsonb,
  'authenticated inserts and updates only the setting columns (and the keys of a new site row)'
);
select is_empty(
  $$ select t || ' ' || r from unnest(array['visitor_client_settings', 'visitor_site_settings']) as t
      cross join unnest(array['anon', 'service_role']) as r
      where has_any_column_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege(r, 'public.' || t, 'DELETE, TRUNCATE, TRIGGER') $$,
  'anon and service_role have no privilege on the settings tables'
);
select results_eq(
  $$ select r::text, has_function_privilege(r, 'public.visitor_site_effective_settings(uuid)', 'EXECUTE'),
            has_function_privilege(r, 'private.is_site_responsible()', 'EXECUTE')
       from unnest(array['anon', 'authenticated', 'service_role']) as r order by 1 $$,
  $$ values ('anon', false, false), ('authenticated', true, true), ('service_role', false, false) $$,
  'only authenticated executes visitor_site_effective_settings and is_site_responsible'
);
select is_empty(
  $$ select r || ' ' || f from unnest(array['anon', 'authenticated', 'service_role']) as r
      cross join unnest(array['private.is_module_active(uuid, text)', 'private.visitor_client_settings_create()',
                              'private.visitor_site_retention_guard()']) as f
      where has_function_privilege(r, f, 'EXECUTE') $$,
  'no API role executes is_module_active or the trigger functions of this unit'
);
select results_eq(
  $$ select p.oid::regprocedure::text, p.prosecdef, p.provolatile::text from pg_catalog.pg_proc p
      where p.proname in ('visitor_site_effective_settings', 'is_site_responsible', 'visitor_client_settings_create',
                          'visitor_site_retention_guard')
      order by p.proname collate "C" $$,
  $$ values ('private.is_site_responsible()', true, 's'), ('private.visitor_client_settings_create()', true, 'v'),
            ('visitor_site_effective_settings(uuid)', false, 's'),
            ('private.visitor_site_retention_guard()', true, 'v') $$,
  'the RPC is STABLE SECURITY INVOKER in public; the helper and the trigger functions are SECURITY DEFINER in private'
);

-- Test data, written by the session role with no user
select tests.create_user(pg_temp.id(x), 't40-' || x || '@atrium.test')
  from unnest(array['e001', 'e002', 'e003', 'e011', 'e012', 'e021', 'e022', 'e023', 'e024', 'e025',
                    'e031', 'e041', 'e052']) as x;
insert into public.platform_admins (user_id) values (pg_temp.id('e001')), (pg_temp.id('e002')), (pg_temp.id('e003'));
insert into public.clients (id, name) values
  (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B'), (pg_temp.id('c00c'), 'Test client C');

-- The clients trigger
select results_eq(
  $$ select auto_checkout_time, working_hours_start, working_hours_end, host_wait_minutes::int,
            number_retention_months::int, retention_months::int
       from public.visitor_client_settings where client_id = pg_temp.id('c00a') $$,
  $$ values ('22:00'::time, '08:00'::time, '18:00'::time, 25, 12, 12) $$,
  'a new client gets its settings row with the platform defaults'
);
select results_eq(
  $$ select actor_kind, action, entity_id, changes -> 'values' -> 'host_wait_minutes' ->> 'new'
       from public.audit_log where entity_table = 'visitor_client_settings' and client_id = pg_temp.id('c00a') $$,
  $$ values ('system', 'insert', pg_temp.id('c00a')::text, '25') $$,
  'the created row is audited as system, with its values'
);
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d0a1'), pg_temp.id('c00a'), 'Site A1', 'Test street 1', 'Europe/Brussels'),
  (pg_temp.id('d0a2'), pg_temp.id('c00a'), 'Site A2', 'Test street 2', 'Europe/Bucharest'),
  (pg_temp.id('d0a3'), pg_temp.id('c00a'), 'Site A3', 'Test street 3', 'Europe/Bucharest'),
  (pg_temp.id('d0b1'), pg_temp.id('c00b'), 'Site B1', 'Test street 4', 'Europe/Bucharest');
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e011'), pg_temp.id('c00a'), 'individual', 'Client-admin A', true),
  (pg_temp.id('e012'), pg_temp.id('c00a'), 'individual', 'Client-admin A, host A1', true),
  (pg_temp.id('e021'), pg_temp.id('c00a'), 'individual', 'Responsible A1', false),
  (pg_temp.id('e022'), pg_temp.id('c00a'), 'individual', 'Host A1', false),
  (pg_temp.id('e023'), pg_temp.id('c00a'), 'individual', 'HSE A1', false),
  (pg_temp.id('e024'), pg_temp.id('c00a'), 'shared', 'Reception A1', false),
  (pg_temp.id('e025'), pg_temp.id('c00a'), 'shared', 'Security A1', false),
  (pg_temp.id('e031'), pg_temp.id('c00a'), 'individual', 'Host A2', false),
  (pg_temp.id('e041'), pg_temp.id('c00b'), 'individual', 'Host B1', false),
  (pg_temp.id('e052'), pg_temp.id('c00a'), 'individual', 'Unassigned A', false);
insert into public.site_members (user_id, site_id, client_id, is_responsible, is_host, is_hse) values
  (pg_temp.id('e012'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e021'), pg_temp.id('d0a1'), pg_temp.id('c00a'), true, false, false),
  (pg_temp.id('e022'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e023'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, false, true),
  (pg_temp.id('e031'), pg_temp.id('d0a2'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e041'), pg_temp.id('d0b1'), pg_temp.id('c00b'), false, true, false);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d0a1'), 'reception', pg_temp.id('e024'), pg_temp.id('c00a')),
  (pg_temp.id('d0a1'), 'security', pg_temp.id('e025'), pg_temp.id('c00a'));
insert into public.support_access_sessions (id, client_id, platform_admin_id, reason)
  values (pg_temp.id('f001'), pg_temp.id('c00a'), pg_temp.id('e002'), 'Test: active session');
alter table public.support_access_sessions disable trigger support_access_sessions_guard;
insert into public.support_access_sessions (id, client_id, platform_admin_id, reason, opened_at, expires_at) values
  (pg_temp.id('f002'), pg_temp.id('c00a'), pg_temp.id('e003'), 'Test: expired session',
   now() - interval '5 hours', now() - interval '1 hour');
alter table public.support_access_sessions enable trigger support_access_sessions_guard;

-- CHECKs
select throws_ok(
  $$ update public.visitor_client_settings set host_wait_minutes = 4 where client_id = pg_temp.id('c00a') $$,
  '23514', null, 'the waiting period is at least 5 minutes'
);
select throws_ok(
  $$ update public.visitor_client_settings set host_wait_minutes = 121 where client_id = pg_temp.id('c00a') $$,
  '23514', null, 'the waiting period is at most 120 minutes'
);
select throws_ok(
  $$ update public.visitor_client_settings set retention_months = 0 where client_id = pg_temp.id('c00a') $$,
  '23514', null, 'a retention is greater than 0'
);
select throws_ok(
  $$ update public.visitor_client_settings set working_hours_end = '08:00' where client_id = pg_temp.id('c00a') $$,
  '23514', null, 'the working hours end after they start'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, working_hours_start)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), '09:00') $$,
  '23514', null, 'a site sets the working hours as a pair'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, working_hours_start, working_hours_end)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), '17:00', '09:00') $$,
  '23514', null, 'a site''s working hours end after they start'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id) values (pg_temp.id('d0a1'), pg_temp.id('c00a')) $$,
  '23514', null, 'a site row holds at least one override'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0a1'), pg_temp.id('c00b'), 30) $$,
  '23503', null, 'a site row belongs to its site''s client (composite foreign key)'
);

-- Shorten-only retention
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, retention_months)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), 13) $$,
  '23514', null, 'a site retention cannot exceed the client value'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, number_retention_months)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), 13) $$,
  '23514', null, 'a site number retention cannot exceed the client value'
);
insert into public.visitor_site_settings (site_id, client_id, working_hours_start, working_hours_end,
                                          host_wait_minutes, retention_months)
  values (pg_temp.id('d0a1'), pg_temp.id('c00a'), '09:00', '17:00', 40, 6);
select throws_ok(
  $$ update public.visitor_site_settings set retention_months = 13 where site_id = pg_temp.id('d0a1') $$,
  '23514', null, 'an update cannot raise a site retention above the client value'
);
select lives_ok(
  $$ update public.visitor_site_settings set retention_months = 12 where site_id = pg_temp.id('d0a1') $$,
  'a site retention equal to the client value is accepted'
);
update public.visitor_client_settings set retention_months = 4 where client_id = pg_temp.id('c00a');
select lives_ok(
  $$ update public.visitor_site_settings set host_wait_minutes = 45 where site_id = pg_temp.id('d0a1') $$,
  'an override made ineffective by the client does not block the other columns'
);
select throws_ok(
  $$ update public.visitor_site_settings set retention_months = 10 where site_id = pg_temp.id('d0a1') $$,
  '23514', null, 'changing that retention is checked against the current client value'
);
select throws_ok(
  $$ update public.visitor_site_settings set client_id = pg_temp.id('c00b') where site_id = pg_temp.id('d0a1') $$,
  '23514', null, 'client_id cannot change on a site row'
);

-- Effective values
insert into public.visitor_site_settings (site_id, client_id, auto_checkout_time)
  values (pg_temp.id('d0b1'), pg_temp.id('c00b'), '20:00');
select results_eq(
  $$ select e.client_id, e.auto_checkout_time, e.working_hours_start, e.working_hours_end, e.host_wait_minutes::int,
            e.number_retention_months::int, e.retention_months::int
       from public.visitor_site_effective_settings(pg_temp.id('d0a1')) e $$,
  $$ values (pg_temp.id('c00a'), '22:00'::time, '09:00'::time, '17:00'::time, 45, 12, 4) $$,
  'effective values of a site with overrides: retention LEAST(client, site), the others from the site'
);
update public.visitor_site_settings set retention_months = 3, number_retention_months = 2
 where site_id = pg_temp.id('d0a1');
select results_eq(
  $$ select e.number_retention_months::int, e.retention_months::int
       from public.visitor_site_effective_settings(pg_temp.id('d0a1')) e $$,
  $$ values (2, 3) $$,
  'a shorter site retention is the effective one'
);
select results_eq(
  $$ select e.site_id, e.auto_checkout_time, e.working_hours_start, e.working_hours_end, e.host_wait_minutes::int,
            e.number_retention_months::int, e.retention_months::int
       from public.visitor_site_effective_settings(pg_temp.id('d0a2')) e $$,
  $$ values (pg_temp.id('d0a2'), '22:00'::time, '08:00'::time, '18:00'::time, 25, 12, 4) $$,
  'a site without a row gets the client values'
);
select is_empty(
  $$ select 1 from public.visitor_site_effective_settings('40000000-0000-0000-0000-000000000000') $$,
  'an unknown site returns no row'
);

-- Deletion follows the site and the client
insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
  values (pg_temp.id('d0a3'), pg_temp.id('c00a'), 30);
select lives_ok(
  $$ delete from public.sites where id = pg_temp.id('d0a3') $$,
  'a site with a settings row can be deleted'
);
select is_empty(
  $$ select 1 from public.visitor_site_settings where site_id = pg_temp.id('d0a3') $$,
  'deleting a site deletes its settings row'
);
select lives_ok(
  $$ delete from public.clients where id = pg_temp.id('c00c') $$,
  'a client without sites or accounts can be deleted with its settings row'
);
select is_empty(
  $$ select 1 from public.visitor_client_settings where client_id = pg_temp.id('c00c') $$,
  'deleting a client deletes its settings row'
);
insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
  values (pg_temp.id('d0a2'), pg_temp.id('c00a'), 50);

-- Read access: client rows, site rows | sites with effective values
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.seen(), 'A A:A1 A:A2 | A1 A2', 'client-admin: the client row and every site row of the client');
select tests.authenticate_as(pg_temp.id('e012'));
select is(pg_temp.seen(), 'A A:A1 A:A2 | A1 A2', 'client-admin who is also a host: the same');
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.seen(), 'A A:A1 | A1', 'site-responsible: the client row and the own site''s row');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.seen(), 'A A:A1 | A1', 'host: the client row and the own site''s row');
select tests.authenticate_as(pg_temp.id('e023'));
select is(pg_temp.seen(), 'A A:A1 | A1', 'hse account: the client row and the own site''s row');
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.seen(), 'A A:A1 | A1', 'reception account: the client row and the own site''s row');
select tests.authenticate_as(pg_temp.id('e025'));
select is(pg_temp.seen(), 'A A:A1 | A1', 'security account: the client row and the own site''s row');
select tests.authenticate_as(pg_temp.id('e031'));
select is(pg_temp.seen(), 'A A:A2 | A2', 'member of another site of the same client: only that site');
select tests.authenticate_as(pg_temp.id('e041'));
select is(pg_temp.seen(), 'B B:B1 | B1', 'user of another client: only that client');
select tests.authenticate_as(pg_temp.id('e052'));
select is(pg_temp.seen(), ' | ', 'account of the client without a site and not client-admin: nothing');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.seen(), ' | ', 'platform admin without a support session: nothing');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.seen(), 'A A:A1 A:A2 | A1 A2', 'platform admin with an active session on client A: client A only');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.seen(), ' | ', 'platform admin with an expired session: nothing');

-- Writes
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.upd_client('c00a', 30) + pg_temp.upd_site('d0a1', 30), 0,
  'platform admin with a session: read only');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.upd_client('c00a', 30), 1, 'client-admin updates the client row');
select is(pg_temp.upd_client('c00b', 30), 0, 'client-admin cannot update another client''s row');
select throws_ok(
  $$ insert into public.visitor_client_settings (client_id) values (pg_temp.id('c00b')) $$,
  '42501', null, 'no insert into the client settings from the API'
);
select throws_ok(
  $$ delete from public.visitor_client_settings where client_id = pg_temp.id('c00a') $$,
  '42501', null, 'no delete of the client settings from the API'
);
select is(pg_temp.upd_site('d0a2', 35) + pg_temp.del_site('d0a2'), 2,
  'client-admin updates and deletes the row of any site of the client');
select lives_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0a2'), pg_temp.id('c00a'), 55) $$,
  'client-admin inserts the row of any site of the client'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0b1'), pg_temp.id('c00b'), 55) $$,
  '42501', null, 'client-admin cannot write another client''s site row'
);
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.upd_client('c00a', 31), 0, 'site-responsible cannot update the client row');
select is(pg_temp.upd_site('d0a1', 32) || '/' || pg_temp.upd_site('d0a2', 32) || '/' || pg_temp.del_site('d0a2'),
  '1/0/0', 'site-responsible updates the own site''s row and no other');
select is(pg_temp.del_site('d0a1'), 1, 'site-responsible deletes the own site''s row');
select lives_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), 33) $$,
  'site-responsible inserts the own site''s row'
);
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0a2'), pg_temp.id('c00a'), 33) $$,
  '42501', null, 'site-responsible cannot insert another site''s row'
);
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.upd_client('c00a', 34) + pg_temp.upd_site('d0a1', 34) + pg_temp.del_site('d0a1'), 0,
  'host: no update or delete');
select throws_ok(
  $$ insert into public.visitor_site_settings (site_id, client_id, host_wait_minutes)
     values (pg_temp.id('d0a1'), pg_temp.id('c00a'), 34) $$,
  '42501', null, 'host: no insert'
);
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.upd_site('d0a1', 36) + pg_temp.del_site('d0a1'), 0, 'reception account: no update or delete');
select tests.clear_auth();
select results_eq(
  $$ select actor_kind, actor_user_id, changes -> 'values' -> 'host_wait_minutes' ->> 'old',
            changes -> 'values' -> 'host_wait_minutes' ->> 'new'
       from public.audit_log
      where entity_table = 'visitor_client_settings' and client_id = pg_temp.id('c00a') and action = 'update'
        and actor_user_id = pg_temp.id('e011') $$,
  $$ values ('client_user', pg_temp.id('e011'), '25', '30') $$,
  'a client-admin update is audited with the old and the new value'
);
select results_eq(
  $$ select host_wait_minutes::int from public.visitor_site_settings where site_id = pg_temp.id('d0a1') $$,
  $$ values (33) $$,
  'the site row holds the responsible''s value'
);

select * from finish();
rollback;
