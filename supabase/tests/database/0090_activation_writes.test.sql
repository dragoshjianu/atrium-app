-- Unit 9 activation_writes: the write grants and policies of client_modules and feature_activations, the RPCs
-- set_client_module_active, set_client_feature_active and client_module_states, and the audit attribution of the
-- RPCs. Test accounts use the prefix 90000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(59);

-- Short ids: c = clients, d = sites, e = accounts.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('90000000-0000-0000-0000-00000000' || p)::uuid $$;

-- Rows changed by one statement.
create function pg_temp.n(p_sql text) returns int language plpgsql
as $$ declare v int; begin execute p_sql; get diagnostics v = row_count; return v; end $$;

-- The SQLSTATE of the statements run as the given account, or 'ok'; the account is cleared afterwards.
create function pg_temp.try_as(p_actor text, p_sql text) returns text language plpgsql
as $$
begin
  perform tests.authenticate_as(pg_temp.id(p_actor));
  execute p_sql;
  perform tests.clear_auth();
  return 'ok';
exception when others then
  perform tests.clear_auth();
  return sqlstate;
end;
$$;

-- A client_modules row read as the session role: is_active, activated_at = now(), deactivated_at = now() or null,
-- purged_at or null; 'none' when there is no row.
create function pg_temp.cm(p_client text, p_module text) returns text language sql
as $$ select coalesce((select cm.is_active::text || ' ' || (cm.activated_at = now())::text || ' '
                               || coalesce((cm.deactivated_at = now())::text, 'null') || ' '
                               || coalesce(cm.purged_at::text, 'null')
                          from public.client_modules cm
                         where cm.client_id = pg_temp.id(p_client) and cm.module_code = p_module), 'none') $$;

-- A client-level feature_activations row read as the session role, as for pg_temp.cm without purged_at.
create function pg_temp.fa(p_client text, p_feature text) returns text language sql
as $$ select coalesce((select fa.is_active::text || ' ' || (fa.activated_at = now())::text || ' '
                               || coalesce((fa.deactivated_at = now())::text, 'null')
                          from public.feature_activations fa
                         where fa.client_id = pg_temp.id(p_client) and fa.feature_code = p_feature
                           and fa.site_id is null), 'none') $$;

-- The audit entries of one row, read as the session role: action:actor_kind:actor is e001, oldest first.
create function pg_temp.audit(p_table text, p_entity_id text) returns text language sql
as $$ select coalesce(string_agg(a.action || ':' || a.actor_kind || ':'
                                 || coalesce((a.actor_user_id = pg_temp.id('e001'))::text, 'null'), ' ' order by a.id), '')
        from public.audit_log a
       where a.entity_table = p_table and a.entity_id = p_entity_id $$;

-- client_module_states of a client as the current account: code:is_active:deactivated:deadline is deactivated_at
-- plus 30 days, in the order the function returns.
create function pg_temp.states(p_client uuid) returns text language sql
as $$ select coalesce(string_agg(s.module_code || ':' || s.is_active::text || ':' || (s.deactivated_at is not null)::text
                                 || ':' || coalesce((s.purge_deadline = s.deactivated_at + interval '30 days')::text, '-'),
                                 ' ' order by s.ordinality), '')
        from public.client_module_states(p_client) with ordinality as s $$;

-- Catalog: grants, functions, policies
select is(
  (select array_agg(t || '.' || a.attname || ' ' || p order by t, a.attname::text, p)
     from unnest(array['client_modules', 'feature_activations']) as t
     cross join unnest(array['INSERT', 'UPDATE']) as p
     join pg_catalog.pg_attribute a on a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped
    where has_column_privilege('authenticated', ('public.' || t)::regclass, a.attname, p)),
  array['client_modules.client_id INSERT', 'client_modules.is_active UPDATE', 'client_modules.module_code INSERT',
        'feature_activations.client_id INSERT', 'feature_activations.feature_code INSERT',
        'feature_activations.is_active UPDATE'],
  'authenticated inserts and updates only the listed columns of the activation tables'
);
select is_empty(
  $$ select t from unnest(array['client_modules', 'feature_activations']) as t
      where has_table_privilege('authenticated', 'public.' || t, 'DELETE') $$,
  'authenticated deletes nothing from the activation tables'
);
select is(
  (select jsonb_object_agg(f, (select coalesce(jsonb_agg(r order by r), '[]'::jsonb)
                                 from unnest(array['anon', 'authenticated', 'service_role']) as r
                                where has_function_privilege(r, f, 'EXECUTE')))
     from unnest(array['public.set_client_module_active(uuid, text, boolean)',
                       'public.set_client_feature_active(uuid, text, boolean)',
                       'public.client_module_states(uuid)',
                       'private.module_purge_deadline(uuid, text)',
                       'private.platform_module_grace_days()']) as f),
  '{"public.set_client_module_active(uuid, text, boolean)": ["authenticated"],
    "public.set_client_feature_active(uuid, text, boolean)": ["authenticated"],
    "public.client_module_states(uuid)": ["authenticated"],
    "private.module_purge_deadline(uuid, text)": ["authenticated"],
    "private.platform_module_grace_days()": ["authenticated"]}'::jsonb,
  'only authenticated executes the three RPCs, module_purge_deadline and platform_module_grace_days'
);
select is(
  (select array_agg(n.nspname || '.' || p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text || ' '
                    || coalesce(array_to_string(p.proconfig, ','), '') order by n.nspname, p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('set_client_module_active', 'set_client_feature_active',
                                                    'client_module_states'))
       or (n.nspname = 'private' and p.proname in ('module_purge_deadline', 'platform_module_grace_days'))),
  array['private.module_purge_deadline s false search_path=""', 'private.platform_module_grace_days s false search_path=""',
        'public.client_module_states s false search_path=""', 'public.set_client_feature_active v false search_path=""',
        'public.set_client_module_active v false search_path=""'],
  'the RPCs and the two private functions are SECURITY INVOKER, with an empty search_path'
);
select results_eq(
  $$ select tablename::text collate "default", policyname::text collate "default", cmd from pg_catalog.pg_policies
      where schemaname = 'public' and tablename in ('client_modules', 'feature_activations')
      order by 1, 2 $$,
  $$ values ('client_modules', 'client_modules_insert', 'INSERT'), ('client_modules', 'client_modules_select', 'SELECT'),
            ('client_modules', 'client_modules_update', 'UPDATE'),
            ('feature_activations', 'feature_activations_insert', 'INSERT'),
            ('feature_activations', 'feature_activations_select', 'SELECT'),
            ('feature_activations', 'feature_activations_update', 'UPDATE') $$,
  'the activation tables have select, insert and update policies, and none for delete'
);

-- Test data, written by the session role with no user. Clients A (site A1) and B (site B1). e001 is a platform
-- admin; e011 the client-admin of A; e021 responsible, e022 host and e024 reception on A1; e041 the client-admin of
-- B. Four test features, one per toggle level, plus a core feature at platform level.
select tests.create_user(pg_temp.id(x), 't90-' || x || '@atrium.test')
  from unnest(array['e001', 'e011', 'e021', 'e022', 'e024', 'e041']) as x;
insert into public.platform_admins (user_id) values (pg_temp.id('e001'));
insert into public.clients (id, name) values (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d0a1'), pg_temp.id('c00a'), 'Site A1', 'Address A1', 'Europe/Brussels'),
  (pg_temp.id('d0b1'), pg_temp.id('c00b'), 'Site B1', 'Address B1', 'Europe/Bucharest');
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e011'), pg_temp.id('c00a'), 'individual', 'Client-admin A', true),
  (pg_temp.id('e021'), pg_temp.id('c00a'), 'individual', 'Responsible A1', false),
  (pg_temp.id('e022'), pg_temp.id('c00a'), 'individual', 'Host A1', false),
  (pg_temp.id('e024'), pg_temp.id('c00a'), 'shared', 'Reception A1', false),
  (pg_temp.id('e041'), pg_temp.id('c00b'), 'individual', 'Client-admin B', true);
insert into public.site_members (user_id, site_id, client_id, is_responsible, is_host, is_hse) values
  (pg_temp.id('e021'), pg_temp.id('d0a1'), pg_temp.id('c00a'), true, false, false),
  (pg_temp.id('e022'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, true, false);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d0a1'), 'reception', pg_temp.id('e024'), pg_temp.id('c00a'));
insert into public.features (code, module_code, label, toggle_level) values
  ('t90_platform', 'hse', 'Test platform feature', 'platform'),
  ('t90_core', null, 'Test core feature', 'platform'),
  ('t90_client', null, 'Test client feature', 'client'),
  ('t90_site', 'visitors', 'Test site feature', 'site');

-- W2: a platform admin switches a module of a client
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', true) $$,
  'a platform admin activates HSE for client A');
select is(pg_temp.cm('c00a', 'hse'), 'true true null null', 'the row is active, with activated_at at server time');
select is(pg_temp.audit('client_modules', pg_temp.id('c00a')::text || '/hse'), 'insert:platform_admin:true',
  'the activation is audited with the platform admin as actor');
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', true) $$,
  'activating an active module again succeeds');
select is(pg_temp.audit('client_modules', pg_temp.id('c00a')::text || '/hse'), 'insert:platform_admin:true',
  'and writes no audit entry');
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', false) $$,
  'a platform admin deactivates HSE');
select is(pg_temp.cm('c00a', 'hse'), 'false true true null', 'the row is inactive, with deactivated_at at server time');
select is(pg_temp.audit('client_modules', pg_temp.id('c00a')::text || '/hse'),
  'insert:platform_admin:true update:platform_admin:true', 'the deactivation is audited');
select is((select s.purge_deadline from public.client_module_states(pg_temp.id('c00a')) s where s.module_code = 'hse'),
  now() + interval '30 days', 'client_module_states gives the purge deadline, 30 days after the deactivation');
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', false) $$,
  'deactivating an inactive module again succeeds');
select is(pg_temp.audit('client_modules', pg_temp.id('c00a')::text || '/hse'),
  'insert:platform_admin:true update:platform_admin:true', 'and writes no audit entry');
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', true) $$,
  'a platform admin reactivates HSE');
select is(pg_temp.cm('c00a', 'hse'), 'true true null null', 'the row is active again, deactivated_at cleared');
select is(pg_temp.audit('client_modules', pg_temp.id('c00a')::text || '/hse'),
  'insert:platform_admin:true update:platform_admin:true update:platform_admin:true', 'the reactivation is audited');
select lives_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'workforce', false) $$,
  'deactivating a module that was never activated succeeds');
select is(pg_temp.cm('c00a', 'workforce'), 'none', 'and leaves no row');
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'visitors', true) $$, '23514',
  'module visitors is mandatory and cannot be switched', 'Visitors cannot be activated');
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'visitors', false) $$, '23514',
  'module visitors is mandatory and cannot be switched', 'Visitors cannot be deactivated');
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'no_such_module', true) $$, '23503',
  'module no_such_module does not exist', 'an unknown module is refused');
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00c'), 'hse', true) $$, '23503', null,
  'an unknown client is refused');
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', null) $$, '22023',
  'p_is_active is required', 'a null switch is refused');
select throws_ok($$ update public.client_modules set purged_at = now() where client_id = pg_temp.id('c00a') $$,
  '42501', null, 'a platform admin cannot set purged_at through the API');
select throws_ok(
  $$ insert into public.client_modules (client_id, module_code, is_active) values (pg_temp.id('c00a'), 'compliance', true) $$,
  '42501', null, 'a platform admin inserts only client_id and module_code');
select throws_ok($$ delete from public.client_modules where client_id = pg_temp.id('c00a') $$, '42501', null,
  'a platform admin cannot delete a client_modules row');

-- W3: a platform admin switches a feature with toggle_level platform
select lives_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_platform', true) $$,
  'a platform admin activates a platform feature for client A');
select is(pg_temp.fa('c00a', 't90_platform'), 'true true null', 'the client-level row is active');
select lives_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_core', true) $$,
  'a platform admin activates a core feature with toggle_level platform');
select lives_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_platform', false) $$,
  'a platform admin deactivates the platform feature');
select lives_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_platform', false) $$,
  'deactivating it again succeeds');
select is(pg_temp.fa('c00a', 't90_platform'), 'false true true', 'the row is inactive, with deactivated_at at server time');
select is(
  pg_temp.audit('feature_activations', (select fa.id::text from public.feature_activations fa
                                         where fa.client_id = pg_temp.id('c00a') and fa.feature_code = 't90_platform')),
  'insert:platform_admin:true update:platform_admin:true', 'the toggles are audited once each, with the platform admin');
select throws_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_client', true) $$, '42501',
  'feature t90_client has toggle_level client, not platform', 'a client-level feature is refused');
select throws_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_site', true) $$, '42501',
  'feature t90_site has toggle_level site, not platform', 'a site-level feature is refused');
select throws_ok($$ select public.set_client_feature_active(pg_temp.id('c00a'), 'no_such_feature', true) $$, '23503',
  'feature no_such_feature does not exist', 'an unknown feature is refused');
select throws_ok($$ select public.set_client_feature_active(pg_temp.id('c00c'), 't90_platform', true) $$, '23503', null,
  'an unknown client is refused for a feature');
select throws_ok(
  $$ insert into public.feature_activations (client_id, feature_code) values (pg_temp.id('c00a'), 't90_client') $$,
  '42501', null, 'the insert policy refuses a client-level feature, even for a platform admin');
select throws_ok(
  $$ insert into public.feature_activations (client_id, site_id, feature_code)
     values (pg_temp.id('c00a'), pg_temp.id('d0a1'), 't90_site') $$,
  '42501', null, 'a platform admin cannot insert site_id');

-- Read states for the checks below: compliance deactivated for A, HSE active.
select lives_ok(
  $$ select public.set_client_module_active(pg_temp.id('c00a'), 'compliance', true),
            public.set_client_module_active(pg_temp.id('c00a'), 'compliance', false) $$,
  'a platform admin activates, then deactivates Compliance');
select tests.clear_auth();

-- Other accounts cannot switch anything
select is(
  (select array_agg(a || ' ' || pg_temp.try_as(a, $$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', false) $$)
                    order by a)
     from unnest(array['e011', 'e021', 'e022', 'e024', 'e041']) as a),
  array['e011 42501', 'e021 42501', 'e022 42501', 'e024 42501', 'e041 42501'],
  'client-admins, a responsible, a host and reception cannot deactivate a module'
);
select is(pg_temp.try_as('e011', $$ select public.set_client_module_active(pg_temp.id('c00a'), 'workforce', true) $$),
  '42501', 'a client-admin cannot activate a module of his client');
select is(pg_temp.try_as('e011', $$ select public.set_client_feature_active(pg_temp.id('c00a'), 't90_platform', true) $$),
  '42501', 'a client-admin cannot switch a platform feature');
select is(
  pg_temp.try_as('e011', $$ insert into public.client_modules (client_id, module_code) values (pg_temp.id('c00a'), 'workforce') $$),
  '42501', 'a client-admin cannot insert a client_modules row');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.n($$ update public.client_modules set is_active = false where client_id = pg_temp.id('c00a') $$), 0,
  'a client-admin updates no client_modules row');
select is(pg_temp.n($$ update public.feature_activations set is_active = false where client_id = pg_temp.id('c00a') $$),
  0, 'a client-admin updates no feature_activations row');
select tests.clear_auth();
select is(pg_temp.cm('c00a', 'hse'), 'true true null null', 'HSE of A is unchanged');
select is(pg_temp.cm('c00a', 'workforce'), 'none', 'Workforce of A has no row');
set local role anon;
select throws_ok($$ select public.set_client_module_active(pg_temp.id('c00a'), 'hse', false) $$, '42501', null,
  'anon cannot execute set_client_module_active');
select throws_ok($$ select * from public.client_module_states(pg_temp.id('c00a')) $$, '42501', null,
  'anon cannot execute client_module_states');
reset role;

-- W4: client_module_states under RLS
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.states(pg_temp.id('c00a')),
  'visitors:true:false:- compliance:false:true:true emergency_response:false:false:- hse:true:false:- '
  || 'permanent_contractors:false:false:- security_management:false:false:- workforce:false:false:-',
  'a platform admin reads the seven modules of A, Visitors first, with the deadline of Compliance');
select is(pg_temp.states(pg_temp.id('c00b')),
  'visitors:true:false:- compliance:false:false:- emergency_response:false:false:- hse:false:false:- '
  || 'permanent_contractors:false:false:- security_management:false:false:- workforce:false:false:-',
  'a platform admin reads the modules of B, none activated');
select is_empty($$ select * from public.client_module_states(pg_temp.id('c00c')) $$,
  'client_module_states returns no row for an unknown client');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.states(pg_temp.id('c00a')),
  'visitors:true:false:- compliance:false:true:true emergency_response:false:false:- hse:true:false:- '
  || 'permanent_contractors:false:false:- security_management:false:false:- workforce:false:false:-',
  'the client-admin of A reads the same states, the inactive row included');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.states(pg_temp.id('c00a')),
  'visitors:true:false:- compliance:false:false:- emergency_response:false:false:- hse:true:false:- '
  || 'permanent_contractors:false:false:- security_management:false:false:- workforce:false:false:-',
  'a host of A sees only the active rows: Compliance shows no deactivation');
select tests.authenticate_as(pg_temp.id('e041'));
select is_empty($$ select * from public.client_module_states(pg_temp.id('c00a')) $$,
  'the client-admin of B reads nothing of A');
select tests.clear_auth();

select * from finish();
rollback;
