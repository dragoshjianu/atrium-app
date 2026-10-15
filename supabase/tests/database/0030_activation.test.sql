-- Unit 3 activation: registries, client_modules and feature_activations (guards, read policies, audit),
-- is_module_active and module_purge_deadline. Test accounts use the prefix 30000000- (the seed uses another one)
-- and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(62);

-- Short ids: c = clients, d = sites, e = accounts, f = support sessions, a = feature activations.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('30000000-0000-0000-0000-00000000' || p)::uuid $$;

-- What the current account sees of the test clients (the dev seed may hold other rows), as sorted labels:
-- client:module and client:site:feature.
create function pg_temp.cm_seen() returns text language sql
as $$ select coalesce(string_agg(x, ' ' order by x collate "C"), '')
        from (select case client_id when pg_temp.id('c00a') then 'A' when pg_temp.id('c00b') then 'B' else 'C' end
                     || ':' || module_code as x
                from public.client_modules
               where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b'), pg_temp.id('c00c'))) s $$;
create function pg_temp.fa_seen() returns text language sql
as $$ select coalesce(string_agg(x, ' ' order by x collate "C"), '')
        from (select case client_id when pg_temp.id('c00a') then 'A' when pg_temp.id('c00b') then 'B' else 'C' end
                     || ':' || case site_id when pg_temp.id('d0a1') then 'A1' when pg_temp.id('d0a2') then 'A2'
                                            when pg_temp.id('d0b1') then 'B1' else '-' end
                     || ':' || feature_code as x
                from public.feature_activations
               where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b'), pg_temp.id('c00c'))) s $$;

-- Catalog: registry content, grants, functions
select results_eq(
  $$ select code, label, is_mandatory from public.modules order by code collate "C" $$,
  $$ values ('compliance', 'Compliance', false), ('emergency_response', 'Emergency Response', false),
            ('hse', 'HSE', false), ('permanent_contractors', 'Permanent Contractors', false),
            ('security_management', 'Security Management', false), ('visitors', 'Visitors', true),
            ('workforce', 'Workforce', false) $$,
  'the module registry holds the seven modules; only visitors is mandatory'
);
select is_empty($$ select code from public.features $$, 'the feature registry is empty');
select is(
  (select jsonb_object_agg(t, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                 from unnest(array['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']) as p
                                where has_table_privilege('authenticated', 'public.' || t, p)))
     from unnest(array['modules', 'features', 'client_modules', 'feature_activations']) as t),
  '{"modules": ["SELECT"], "features": ["SELECT"], "client_modules": ["SELECT"], "feature_activations": ["SELECT"]}'::jsonb,
  'authenticated has only SELECT on the registries and the activation tables'
);
select is_empty(
  $$ select t || ' ' || r from unnest(array['modules', 'features', 'client_modules', 'feature_activations']) as t
      cross join unnest(array['anon', 'service_role']) as r
      where has_any_column_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege(r, 'public.' || t, 'DELETE, TRUNCATE, TRIGGER') $$,
  'anon and service_role have no privilege on the registries and the activation tables'
);
select is_empty(
  $$ select r || ' ' || f from unnest(array['anon', 'authenticated', 'service_role']) as r
      cross join unnest(array['private.is_module_active(uuid, text)', 'private.module_purge_deadline(uuid, text)']) as f
      where has_function_privilege(r, f, 'EXECUTE') $$,
  'no API role can execute is_module_active or module_purge_deadline in this unit'
);
select results_eq(
  $$ select p.proname::text collate "default", p.prosecdef, p.provolatile::text from pg_catalog.pg_proc p
      where p.pronamespace = 'private'::regnamespace and p.proname in ('is_module_active', 'module_purge_deadline')
      order by 1 $$,
  $$ values ('is_module_active', true, 's'), ('module_purge_deadline', false, 's') $$,
  'is_module_active is STABLE SECURITY DEFINER, module_purge_deadline STABLE SECURITY INVOKER'
);

-- Test data, written by the session role with no user
select tests.create_user(pg_temp.id(x), 't30-' || x || '@atrium.test')
  from unnest(array['e001', 'e002', 'e003', 'e011', 'e012', 'e021', 'e022', 'e023', 'e024', 'e025',
                    'e031', 'e041', 'e052']) as x;
insert into public.platform_admins (user_id) values (pg_temp.id('e001')), (pg_temp.id('e002')), (pg_temp.id('e003'));
insert into public.clients (id, name) values
  (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B'), (pg_temp.id('c00c'), 'Test client C');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d0a1'), pg_temp.id('c00a'), 'Site A1', 'Test street 1', 'Europe/Brussels'),
  (pg_temp.id('d0a2'), pg_temp.id('c00a'), 'Site A2', 'Test street 2', 'Europe/Bucharest'),
  (pg_temp.id('d0b1'), pg_temp.id('c00b'), 'Site B1', 'Test street 3', 'Europe/Bucharest');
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
insert into public.features (code, module_code, label, toggle_level) values
  ('test_site', 'hse', 'Test site feature', 'site'),
  ('test_client', null, 'Test client feature', 'client'),
  ('test_platform', 'visitors', 'Test platform feature', 'platform');

-- client_modules: guard
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code) values (pg_temp.id('c00a'), 'visitors') $$,
  '23514', null, 'a mandatory module cannot get an activation row'
);
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code, is_active, deactivated_at)
     values (pg_temp.id('c00a'), 'hse', false, now()) $$,
  '23514', null, 'a client module is inserted active'
);
insert into public.client_modules (client_id, module_code, activated_at) values
  (pg_temp.id('c00a'), 'hse', '2000-01-01'), (pg_temp.id('c00a'), 'compliance', default),
  (pg_temp.id('c00a'), 'workforce', default), (pg_temp.id('c00b'), 'hse', default),
  (pg_temp.id('c00b'), 'emergency_response', default);
select is(
  (select activated_at from public.client_modules where client_id = pg_temp.id('c00a') and module_code = 'hse'),
  now(), 'an insert sets activated_at to server time'
);
update public.client_modules set is_active = false
 where (client_id, module_code) in ((pg_temp.id('c00a'), 'compliance'), (pg_temp.id('c00a'), 'workforce'),
                                    (pg_temp.id('c00b'), 'emergency_response'));
update public.client_modules set purged_at = now()
 where client_id = pg_temp.id('c00a') and module_code = 'workforce';
alter table public.client_modules disable trigger client_modules_guard;
insert into public.client_modules (client_id, module_code, activated_at)
  values (pg_temp.id('c00c'), 'permanent_contractors', now() - interval '10 days');
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code, is_active, deactivated_at)
     values (pg_temp.id('c00c'), 'hse', true, now()) $$,
  '23514', null, 'CHECK: an active client module has no deactivated_at'
);
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code, purged_at)
     values (pg_temp.id('c00c'), 'workforce', now()) $$,
  '23514', null, 'CHECK: an active client module is not purged'
);
alter table public.client_modules enable trigger client_modules_guard;
update public.client_modules set is_active = false, activated_at = '2000-01-01', deactivated_at = '2000-01-01'
 where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors';
select ok(
  (select not is_active and activated_at = now() - interval '10 days' and deactivated_at = now()
     from public.client_modules where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors'),
  'a deactivation keeps activated_at and sets deactivated_at to server time'
);
select is(
  private.module_purge_deadline(pg_temp.id('c00c'), 'permanent_contractors'), now() + interval '30 days',
  'the purge deadline is deactivated_at plus 30 days'
);
select ok(
  private.module_purge_deadline(pg_temp.id('c00a'), 'hse') is null
  and private.module_purge_deadline(pg_temp.id('c00a'), 'visitors') is null
  and private.module_purge_deadline(pg_temp.id('c00a'), 'security_management') is null,
  'no purge deadline for an active, a mandatory or an absent module'
);
update public.client_modules set purged_at = '2000-01-01', deactivated_at = '2000-01-01'
 where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors';
select ok(
  (select purged_at = now() and deactivated_at = now() and activated_at = now() - interval '10 days'
     from public.client_modules where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors'),
  'the purge sets purged_at to server time and changes no other timestamp'
);
select throws_ok(
  $$ update public.client_modules set purged_at = now() + interval '1 day'
      where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors' $$,
  '23514', null, 'purged_at is set only once'
);
select throws_ok(
  $$ update public.client_modules set purged_at = null
      where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors' $$,
  '23514', null, 'purged_at is not cleared without a reactivation'
);
update public.client_modules set is_active = true
 where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors';
select ok(
  (select is_active and activated_at = now() and deactivated_at is null and purged_at is null
     from public.client_modules where client_id = pg_temp.id('c00c') and module_code = 'permanent_contractors'),
  'a reactivation sets activated_at to server time and clears deactivated_at and purged_at'
);
select throws_ok(
  $$ update public.client_modules set purged_at = now()
      where client_id = pg_temp.id('c00a') and module_code = 'hse' $$,
  '23514', null, 'an active client module cannot be purged'
);
select throws_ok(
  $$ update public.client_modules set is_active = false, purged_at = now()
      where client_id = pg_temp.id('c00b') and module_code = 'hse' $$,
  '23514', null, 'a deactivation does not purge in the same update'
);
select throws_ok(
  $$ update public.client_modules set module_code = 'compliance'
      where client_id = pg_temp.id('c00b') and module_code = 'hse' $$,
  '23514', null, 'module_code cannot change'
);
select throws_ok(
  $$ update public.client_modules set client_id = pg_temp.id('c00c')
      where client_id = pg_temp.id('c00b') and module_code = 'hse' $$,
  '23514', null, 'client_id cannot change'
);
select throws_ok(
  $$ update public.client_modules set created_at = now() - interval '1 day'
      where client_id = pg_temp.id('c00b') and module_code = 'hse' $$,
  '23514', null, 'created_at cannot change'
);
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code) values (pg_temp.id('c00a'), 'no_such_module') $$,
  '23503', null, 'a client module references the module registry'
);
select throws_ok(
  $$ delete from public.clients where id = pg_temp.id('c00c') $$,
  '23503', null, 'a client with activation rows cannot be deleted'
);

-- is_module_active
select ok(private.is_module_active(gen_random_uuid(), 'visitors'), 'a mandatory module is active for every client');
select is(
  array[private.is_module_active(pg_temp.id('c00a'), 'hse'), private.is_module_active(pg_temp.id('c00a'), 'compliance'),
        private.is_module_active(pg_temp.id('c00a'), 'workforce'),
        private.is_module_active(pg_temp.id('c00a'), 'security_management'),
        private.is_module_active(pg_temp.id('c00a'), 'no_such_module'), private.is_module_active(pg_temp.id('c00b'), 'compliance'),
        private.is_module_active(pg_temp.id('c00c'), 'permanent_contractors')],
  array[true, false, false, false, false, false, true],
  'an optional module is active only with an active row of that client'
);

-- feature_activations: guard, keys
select throws_ok(
  $$ insert into public.feature_activations (client_id, feature_code) values (pg_temp.id('c00a'), 'test_site') $$,
  '23514', null, 'a site-level feature needs site_id'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, site_id, feature_code)
     values (pg_temp.id('c00a'), pg_temp.id('d0a1'), 'test_client') $$,
  '23514', null, 'a client-level feature has no site_id'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, site_id, feature_code)
     values (pg_temp.id('c00a'), pg_temp.id('d0a1'), 'test_platform') $$,
  '23514', null, 'a platform-level feature has no site_id'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, feature_code, is_active, deactivated_at)
     values (pg_temp.id('c00a'), 'test_client', false, now()) $$,
  '23514', null, 'a feature activation is inserted active'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, site_id, feature_code)
     values (pg_temp.id('c00a'), pg_temp.id('d0b1'), 'test_site') $$,
  '23503', null, 'a feature activation cannot use a site of another client'
);
insert into public.feature_activations (id, client_id, site_id, feature_code) values
  (pg_temp.id('a001'), pg_temp.id('c00a'), null, 'test_client'),
  (pg_temp.id('a002'), pg_temp.id('c00a'), null, 'test_platform'),
  (pg_temp.id('a003'), pg_temp.id('c00a'), pg_temp.id('d0a1'), 'test_site'),
  (pg_temp.id('a004'), pg_temp.id('c00a'), pg_temp.id('d0a2'), 'test_site'),
  (pg_temp.id('a005'), pg_temp.id('c00b'), null, 'test_client'),
  (pg_temp.id('a006'), pg_temp.id('c00b'), pg_temp.id('d0b1'), 'test_site');
update public.feature_activations set is_active = false where id in (pg_temp.id('a002'), pg_temp.id('a006'));
select throws_ok(
  $$ insert into public.feature_activations (client_id, feature_code) values (pg_temp.id('c00a'), 'test_client') $$,
  '23505', null, 'one client-level row per client and feature'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, site_id, feature_code)
     values (pg_temp.id('c00a'), pg_temp.id('d0a1'), 'test_site') $$,
  '23505', null, 'one site-level row per site and feature'
);
select throws_ok(
  $$ insert into public.feature_activations (client_id, feature_code) values (pg_temp.id('c00a'), 'no_such_feature') $$,
  '23503', null, 'a feature activation references the feature registry'
);
alter table public.feature_activations disable trigger feature_activations_guard;
insert into public.feature_activations (id, client_id, feature_code, activated_at)
  values (pg_temp.id('a007'), pg_temp.id('c00c'), 'test_client', now() - interval '5 days');
alter table public.feature_activations enable trigger feature_activations_guard;
update public.feature_activations set is_active = false, activated_at = '2000-01-01' where id = pg_temp.id('a007');
select ok(
  (select not is_active and activated_at = now() - interval '5 days' and deactivated_at = now()
     from public.feature_activations where id = pg_temp.id('a007')),
  'a feature deactivation keeps activated_at and sets deactivated_at to server time'
);
update public.feature_activations set is_active = true where id = pg_temp.id('a007');
select ok(
  (select is_active and activated_at = now() and deactivated_at is null
     from public.feature_activations where id = pg_temp.id('a007')),
  'a feature reactivation sets activated_at to server time and clears deactivated_at'
);
select throws_ok(
  $$ update public.feature_activations set feature_code = 'test_platform' where id = pg_temp.id('a001') $$,
  '23514', null, 'feature_code cannot change'
);
select throws_ok(
  $$ update public.feature_activations set site_id = pg_temp.id('d0a2') where id = pg_temp.id('a003') $$,
  '23514', null, 'site_id cannot change'
);

-- Audit: generic trigger on the activation tables, none on the registries
select results_eq(
  $$ select action, actor_kind, changes -> 'values' -> 'is_active', changes -> 'masked'
       from public.audit_log
      where entity_table = 'client_modules' and entity_id = pg_temp.id('c00a')::text || '/workforce'
      order by id $$,
  $$ values ('insert', 'system', '{"new": true}'::jsonb, '[]'::jsonb),
            ('update', 'system', '{"old": true, "new": false}'::jsonb, '[]'::jsonb),
            ('update', 'system', null::jsonb, '[]'::jsonb) $$,
  'client_modules: activation, deactivation and purge are recorded with the client/module key'
);
select ok(
  (select changes -> 'values' ? 'purged_at' and client_id = pg_temp.id('c00a') and site_id is null
     from public.audit_log
    where entity_table = 'client_modules' and entity_id = pg_temp.id('c00a')::text || '/workforce'
    order by id desc limit 1),
  'the purge entry holds purged_at and the client'
);
select results_eq(
  $$ select action, changes -> 'values' -> 'feature_code', changes -> 'values' -> 'site_id', site_id
       from public.audit_log where entity_table = 'feature_activations' and entity_id = pg_temp.id('a003')::text $$,
  $$ values ('insert', '{"new": "test_site"}'::jsonb, jsonb_build_object('new', pg_temp.id('d0a1')), pg_temp.id('d0a1')) $$,
  'feature_activations: entries carry the id, the feature, the site and the values'
);
select is_empty(
  $$ select id from public.audit_log where entity_table in ('modules', 'features') $$,
  'the registries are not audited'
);

-- Registries: every signed-in account reads them
select tests.authenticate_as(pg_temp.id('e024'));
select is(
  (select count(*)::int from public.modules) * 10 + (select count(*)::int from public.features), 73,
  'a site account reads the module and feature registries'
);
select tests.clear_auth();

-- Read policies, actor by actor
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cm_seen(), 'A:compliance A:hse A:workforce B:emergency_response B:hse C:permanent_contractors',
  'platform admin without a session: every client module');
select is(pg_temp.fa_seen(), 'A:-:test_client A:-:test_platform A:A1:test_site A:A2:test_site B:-:test_client B:B1:test_site C:-:test_client',
  'platform admin without a session: every feature activation');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.cm_seen(), 'A:compliance A:hse A:workforce B:emergency_response B:hse C:permanent_contractors',
  'platform admin with an active session: every client module');
select is(pg_temp.fa_seen(), 'A:-:test_client A:-:test_platform A:A1:test_site A:A2:test_site B:-:test_client B:B1:test_site C:-:test_client',
  'platform admin with an active session: every feature activation');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.cm_seen(), 'A:compliance A:hse A:workforce B:emergency_response B:hse C:permanent_contractors',
  'platform admin with an expired session: every client module');
select is(pg_temp.fa_seen(), 'A:-:test_client A:-:test_platform A:A1:test_site A:A2:test_site B:-:test_client B:B1:test_site C:-:test_client',
  'platform admin with an expired session: every feature activation');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.cm_seen(), 'A:compliance A:hse A:workforce', 'client-admin: every module row of the client');
select is(pg_temp.fa_seen(), 'A:-:test_client A:-:test_platform A:A1:test_site A:A2:test_site',
  'client-admin: every feature activation of the client');
select tests.authenticate_as(pg_temp.id('e012'));
select is(pg_temp.cm_seen(), 'A:compliance A:hse A:workforce', 'client-admin and host: every module row of the client');
select is(pg_temp.fa_seen(), 'A:-:test_client A:-:test_platform A:A1:test_site A:A2:test_site',
  'client-admin and host: every feature activation of the client');
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A1:test_site',
  'site-responsible: active modules of the client, active features of the client and of the own site');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A1:test_site',
  'host: active modules of the client, active features of the client and of the own site');
select tests.authenticate_as(pg_temp.id('e023'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A1:test_site',
  'hse: active modules of the client, active features of the client and of the own site');
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A1:test_site',
  'reception: active modules of the client, active features of the client and of the own site');
select tests.authenticate_as(pg_temp.id('e025'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A1:test_site',
  'security: active modules of the client, active features of the client and of the own site');
select tests.authenticate_as(pg_temp.id('e031'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client A:A2:test_site',
  'member of another site of the same client: only that site''s features');
select tests.authenticate_as(pg_temp.id('e052'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'A:hse | A:-:test_client',
  'account of the client without a site: active modules and client-level features');
select tests.authenticate_as(pg_temp.id('e041'));
select is(pg_temp.cm_seen() || ' | ' || pg_temp.fa_seen(), 'B:hse | B:-:test_client',
  'user of another client: only that client''s active rows');
select tests.clear_auth();

select * from finish();
rollback;
