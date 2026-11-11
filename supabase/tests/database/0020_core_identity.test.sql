-- Unit 2 core_identity: identity tables, RLS helpers and read policies, support sessions, attribution of
-- client_user and platform_admin in the audit log. Test accounts use the prefix 20000000- (the seed uses
-- another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(62);

-- Short ids: c = clients, d = sites, e = accounts, f = support sessions.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('20000000-0000-0000-0000-00000000' || p)::uuid $$;

-- Test data, written by the session role with no user
select tests.create_user(pg_temp.id(x), 't20-' || x || '@atrium.test')
  from unnest(array['e001', 'e002', 'e003', 'e011', 'e012', 'e021', 'e022', 'e023', 'e024', 'e025',
                    'e031', 'e041', 'e051', 'e052', 'e053']) as x;
insert into public.platform_admins (user_id) values (pg_temp.id('e001')), (pg_temp.id('e002')), (pg_temp.id('e003'));
insert into public.clients (id, name) values (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B');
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
  (pg_temp.id('e052'), pg_temp.id('c00a'), 'individual', 'Unassigned A', false),
  (pg_temp.id('e053'), pg_temp.id('c00b'), 'individual', 'Unassigned B', false);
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
-- An expired and a closed session: inserted with the guard disabled, in this transaction only
alter table public.support_access_sessions disable trigger support_access_sessions_guard;
insert into public.support_access_sessions (id, client_id, platform_admin_id, reason, opened_at, expires_at, closed_at) values
  (pg_temp.id('f002'), pg_temp.id('c00a'), pg_temp.id('e003'), 'Test: expired session',
   now() - interval '5 hours', now() - interval '1 hour', null),
  (pg_temp.id('f003'), pg_temp.id('c00b'), pg_temp.id('e002'), 'Test: closed session',
   now() - interval '1 hour', now() + interval '2 hours', now() - interval '30 minutes');
alter table public.support_access_sessions enable trigger support_access_sessions_guard;

-- Catalog: grants, helpers, platform constant
select is(
  (select jsonb_object_agg(t, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                 from unnest(array['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']) as p
                                where has_table_privilege(r, 'public.' || t, p)))
     from unnest(array['clients', 'sites', 'users', 'platform_admins', 'site_members', 'site_shared_accounts',
                       'support_access_sessions']) as t
    cross join (values ('authenticated')) as v(r)),
  '{"clients": ["SELECT"], "sites": ["SELECT"], "users": ["SELECT"], "platform_admins": ["SELECT"],
    "site_members": ["SELECT"], "site_shared_accounts": ["SELECT"], "support_access_sessions": ["SELECT"]}'::jsonb,
  'authenticated has only SELECT on the identity tables'
);
select is_empty(
  $$ select t || ' ' || r from unnest(array['clients', 'sites', 'users', 'platform_admins', 'site_members',
                                            'site_shared_accounts', 'support_access_sessions']) as t
      cross join unnest(array['anon', 'service_role']) as r
      where has_any_column_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege(r, 'public.' || t, 'DELETE, TRUNCATE, TRIGGER') $$,
  'anon and service_role have no privilege on the identity tables'
);
select is(
  (select jsonb_build_object(
     'insert', (select jsonb_agg(c order by c) from unnest(array['id', 'client_id', 'platform_admin_id', 'reason', 'opened_at',
                'expires_at', 'closed_at', 'created_at']) as c
                where has_column_privilege('authenticated', 'public.support_access_sessions', c, 'INSERT')),
     'update', (select jsonb_agg(c order by c) from unnest(array['id', 'client_id', 'platform_admin_id', 'reason', 'opened_at',
                'expires_at', 'closed_at', 'created_at']) as c
                where has_column_privilege('authenticated', 'public.support_access_sessions', c, 'UPDATE')))),
  '{"insert": ["client_id", "expires_at", "platform_admin_id", "reason"], "update": ["closed_at"]}'::jsonb,
  'authenticated inserts four columns of support_access_sessions and updates only closed_at'
);
select is(
  (select array_agg(p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text order by p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('is_platform_admin', 'is_client_admin', 'current_client_id', 'current_site_id',
                        'has_support_access', 'platform_support_session_max_hours')),
  array['current_client_id s true', 'current_site_id s true', 'has_support_access s true', 'is_client_admin s true',
        'is_platform_admin s true', 'platform_support_session_max_hours s false'],
  'the helpers are STABLE SECURITY DEFINER; the platform constant is STABLE'
);
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  array['account_email', 'account_is_client_admin', 'current_client_id', 'current_site_id', 'has_support_access', 'is_client_admin', 'is_host',
        'is_platform_admin', 'is_reception', 'is_security', 'is_site_responsible', 'module_purge_deadline', 'participant_host',
        'participant_insertable', 'participant_readable', 'participant_visit', 'platform_module_grace_days', 'record_privacy_acceptance', 'visit_readable', 'visit_writable',
        'visitor_autofill_match', 'visitor_for_visit', 'visitor_readable'],
  'authenticated can execute the seventeen RLS helpers (is_site_responsible from unit 4, is_host from unit 5, eight from unit 6, two from unit 8), module_purge_deadline and platform_module_grace_days (unit 9), visitor_autofill_match and visitor_for_visit (unit 10), record_privacy_acceptance (unit 11), participant_visit (unit 12), and no other function in private'
);
select ok(has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated has USAGE on the schema private');
select is(private.platform_support_session_max_hours(), 4, 'a support session lasts at most 4 hours');

-- Constraints and triggers, as the session role
select throws_ok(
  $$ insert into public.sites (client_id, name, address, time_zone) values (pg_temp.id('c00a'), 'Site A3', 'x', 'Europe/Atlantis') $$,
  '23514', 'unknown time zone: Europe/Atlantis', 'an unknown time zone is rejected on insert'
);
select throws_ok(
  $$ update public.sites set time_zone = 'Mars/Olympus' where id = pg_temp.id('d0a1') $$,
  '23514', null, 'an unknown time zone is rejected on update'
);
select throws_ok(
  $$ insert into public.sites (client_id, name, address, time_zone) values (pg_temp.id('c00a'), 'Site A1', 'x', 'UTC') $$,
  '23505', null, 'two sites of one client cannot have the same name'
);
select throws_ok(
  $$ insert into public.users (id, client_id, account_type, display_name) values (pg_temp.id('e001'), pg_temp.id('c00a'), 'individual', 'x') $$,
  '23514', null, 'a platform admin cannot become a client user'
);
select throws_ok(
  $$ insert into public.platform_admins (user_id) values (pg_temp.id('e011')) $$,
  '23514', null, 'a client user cannot become a platform admin'
);
select throws_ok(
  $$ insert into public.users (id, client_id, account_type, display_name, is_client_admin)
     values (pg_temp.id('e051'), pg_temp.id('c00a'), 'shared', 'Shared admin', true) $$,
  '23514', null, 'a shared account cannot be a client-admin'
);
select throws_ok(
  $$ insert into public.site_members (user_id, site_id, client_id) values (pg_temp.id('e052'), pg_temp.id('d0a1'), pg_temp.id('c00a')) $$,
  '23514', null, 'a member has at least one role'
);
select throws_ok(
  $$ insert into public.site_members (user_id, site_id, client_id, is_host) values (pg_temp.id('e021'), pg_temp.id('d0a2'), pg_temp.id('c00a'), true) $$,
  '23505', null, 'an individual account is a member of one site only'
);
select throws_ok(
  $$ insert into public.site_members (user_id, site_id, client_id, is_host) values (pg_temp.id('e024'), pg_temp.id('d0a2'), pg_temp.id('c00a'), true) $$,
  '23503', null, 'a shared account cannot be an individual member'
);
select throws_ok(
  $$ insert into public.site_members (user_id, site_id, client_id, is_host) values (pg_temp.id('e053'), pg_temp.id('d0a1'), pg_temp.id('c00b'), true) $$,
  '23503', null, 'an account cannot be a member of a site of another client'
);
select throws_ok(
  $$ insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values (pg_temp.id('d0a1'), 'reception', pg_temp.id('e052'), pg_temp.id('c00a')) $$,
  '23505', null, 'a site has at most one reception account'
);
select throws_ok(
  $$ insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values (pg_temp.id('d0a2'), 'reception', pg_temp.id('e052'), pg_temp.id('c00a')) $$,
  '23503', null, 'an individual account cannot be a shared account'
);
select throws_ok(
  $$ update public.sites set client_id = pg_temp.id('c00b') where id = pg_temp.id('d0a2') $$,
  '23514', null, 'a site never moves to another client'
);
select throws_ok(
  $$ update public.users set client_id = pg_temp.id('c00b') where id = pg_temp.id('e052') $$,
  '23514', null, 'an account never moves to another client'
);
select throws_ok(
  $$ update public.site_members set site_id = pg_temp.id('d0a2') where user_id = pg_temp.id('e022') $$,
  '23514', null, 'a member never moves to another site'
);
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason) values (pg_temp.id('c00b'), pg_temp.id('e001'), '   ') $$,
  '23514', null, 'a support session needs a reason'
);
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason, closed_at)
     values (pg_temp.id('c00b'), pg_temp.id('e001'), 'x', now()) $$,
  '23514', 'a support session cannot be opened closed', 'a support session cannot be opened closed'
);
select throws_ok(
  $$ update public.support_access_sessions set reason = 'changed' where id = pg_temp.id('f001') $$,
  '23514', 'only closed_at can change on a support session', 'only closed_at can change, also for the owner'
);

-- Read access per actor: visible test rows and helper values
create function pg_temp.state() returns jsonb language sql as $$
  select jsonb_build_object(
    'clients', (select coalesce(jsonb_agg(right(id::text, 4) order by id), '[]') from public.clients where id::text like '20000000-%'),
    'sites', (select coalesce(jsonb_agg(right(id::text, 4) order by id), '[]') from public.sites where id::text like '20000000-%'),
    'users', (select coalesce(jsonb_agg(right(id::text, 4) order by id), '[]') from public.users where id::text like '20000000-%'),
    'members', (select coalesce(jsonb_agg(right(user_id::text, 4) order by user_id), '[]') from public.site_members
                 where user_id::text like '20000000-%'),
    'shared', (select coalesce(jsonb_agg(right(user_id::text, 4) order by user_id), '[]') from public.site_shared_accounts
                where user_id::text like '20000000-%'),
    'admins', (select coalesce(jsonb_agg(right(user_id::text, 4) order by user_id), '[]') from public.platform_admins
                where user_id::text like '20000000-%'),
    'sessions', (select coalesce(jsonb_agg(right(id::text, 4) order by id), '[]') from public.support_access_sessions
                  where id::text like '20000000-%'),
    'audit', (select coalesce(jsonb_agg(distinct coalesce(right(client_id::text, 4), 'none')), '[]') from public.audit_log
               where entity_id like '20000000-%'),
    'helpers', jsonb_build_object(
      'platform_admin', private.is_platform_admin(),
      'client_admin', private.is_client_admin(),
      'client', right(private.current_client_id()::text, 4),
      'site', right(private.current_site_id()::text, 4),
      'support_a', private.has_support_access(pg_temp.id('c00a')),
      'support_b', private.has_support_access(pg_temp.id('c00b'))))
$$;

\set pa_none '{"clients": ["c00a", "c00b"], "sites": ["d0a1", "d0a2", "d0b1"], "users": [], "members": [], "shared": [], "admins": ["e001"], "sessions": ["f001", "f002", "f003"], "audit": ["c00a", "c00b", "none"], "helpers": {"platform_admin": true, "client_admin": false, "client": null, "site": null, "support_a": false, "support_b": false}}'
\set admin_a '{"clients": ["c00a"], "sites": ["d0a1", "d0a2"], "users": ["e011", "e012", "e021", "e022", "e023", "e024", "e025", "e031", "e052"], "members": ["e012", "e021", "e022", "e023", "e031"], "shared": ["e024", "e025"], "admins": [], "sessions": ["f001", "f002"], "audit": ["c00a"], "helpers": {"platform_admin": false, "client_admin": true, "client": "c00a", "site": null, "support_a": false, "support_b": false}}'
\set site_a1 '{"clients": ["c00a"], "sites": ["d0a1"], "users": ["e012", "e021", "e022", "e023", "e024", "e025"], "members": ["e012", "e021", "e022", "e023"], "shared": ["e024", "e025"], "admins": [], "sessions": [], "audit": [], "helpers": {"platform_admin": false, "client_admin": false, "client": "c00a", "site": "d0a1", "support_a": false, "support_b": false}}'

select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.state(), :'pa_none'::jsonb, 'platform admin without a session: clients and sites, no user data, own admin row, all sessions and audit');
select tests.authenticate_as(pg_temp.id('e002'));
select is(
  pg_temp.state(),
  :'pa_none'::jsonb || '{"users": ["e011", "e012", "e021", "e022", "e023", "e024", "e025", "e031", "e052"],
    "members": ["e012", "e021", "e022", "e023", "e031"], "shared": ["e024", "e025"], "admins": ["e002"],
    "helpers": {"platform_admin": true, "client_admin": false, "client": null, "site": null, "support_a": true, "support_b": false}}'::jsonb,
  'platform admin with an active session on A: the accounts of A, not those of B (session closed)'
);
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.state(), :'pa_none'::jsonb || '{"admins": ["e003"]}'::jsonb, 'platform admin with an expired session: no user data');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.state(), :'admin_a'::jsonb, 'client-admin: every site, account and support session of the client, the audit of the client');
select tests.authenticate_as(pg_temp.id('e012'));
select is(
  pg_temp.state(),
  :'admin_a'::jsonb || '{"helpers": {"platform_admin": false, "client_admin": true, "client": "c00a", "site": "d0a1", "support_a": false, "support_b": false}}'::jsonb,
  'client-admin who is also a member of A1: the same as a client-admin'
);
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.state(), :'site_a1'::jsonb, 'site-responsible of A1: own client and site, the accounts of A1');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.state(), :'site_a1'::jsonb, 'host of A1: the same as the site-responsible');
select tests.authenticate_as(pg_temp.id('e023'));
select is(pg_temp.state(), :'site_a1'::jsonb, 'hse of A1: the same as the site-responsible');
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.state(), :'site_a1'::jsonb, 'reception account of A1: the same as the site-responsible');
select tests.authenticate_as(pg_temp.id('e025'));
select is(pg_temp.state(), :'site_a1'::jsonb, 'security account of A1: the same as the site-responsible');
select tests.authenticate_as(pg_temp.id('e031'));
select is(
  pg_temp.state(),
  '{"clients": ["c00a"], "sites": ["d0a2"], "users": ["e031"], "members": ["e031"], "shared": [], "admins": [], "sessions": [],
    "audit": [], "helpers": {"platform_admin": false, "client_admin": false, "client": "c00a", "site": "d0a2",
    "support_a": false, "support_b": false}}'::jsonb,
  'member of another site of the same client: nothing of A1'
);
select tests.authenticate_as(pg_temp.id('e041'));
select is(
  pg_temp.state(),
  '{"clients": ["c00b"], "sites": ["d0b1"], "users": ["e041"], "members": ["e041"], "shared": [], "admins": [], "sessions": [],
    "audit": [], "helpers": {"platform_admin": false, "client_admin": false, "client": "c00b", "site": "d0b1",
    "support_a": false, "support_b": false}}'::jsonb,
  'user of another client: nothing of client A'
);
select tests.clear_auth();
set local role anon;
select throws_ok($$ select 1 from public.clients $$, '42501', null, 'anon cannot read clients');
reset role;

-- Support sessions opened and closed by a platform admin
select tests.authenticate_as(pg_temp.id('e002'));
select lives_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason)
     values (pg_temp.id('c00b'), pg_temp.id('e002'), 'Test: opened by the admin') $$,
  'a platform admin opens a session for himself'
);
select is(
  (select jsonb_build_object('opened', opened_at = now(), 'expires', expires_at = now() + interval '4 hours', 'open', closed_at is null)
     from public.support_access_sessions where reason = 'Test: opened by the admin'),
  '{"opened": true, "expires": true, "open": true}'::jsonb,
  'the session opens now and expires after the maximum by default'
);
select ok(private.has_support_access(pg_temp.id('c00b')), 'the new session gives access to client B');
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason, expires_at)
     values (pg_temp.id('c00b'), pg_temp.id('e002'), 'x', now() + interval '4 hours 1 minute') $$,
  '23514', null, 'a session cannot last longer than the maximum'
);
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason, expires_at)
     values (pg_temp.id('c00b'), pg_temp.id('e002'), 'x', now()) $$,
  '23514', null, 'a session must expire after now'
);
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason, closed_at)
     values (pg_temp.id('c00b'), pg_temp.id('e002'), 'x', now()) $$,
  '42501', null, 'closed_at cannot be set on insert from the API'
);
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason)
     values (pg_temp.id('c00b'), pg_temp.id('e001'), 'x') $$,
  '42501', null, 'a platform admin cannot open a session for another admin'
);
select throws_ok(
  $$ update public.support_access_sessions set reason = 'changed' where reason = 'Test: opened by the admin' $$,
  '42501', null, 'the reason cannot be changed from the API'
);
select throws_ok(
  $$ update public.support_access_sessions set expires_at = now() + interval '1 hour' where reason = 'Test: opened by the admin' $$,
  '42501', null, 'a session cannot be extended'
);
select throws_ok(
  $$ delete from public.support_access_sessions where reason = 'Test: opened by the admin' $$,
  '42501', null, 'a session cannot be deleted from the API'
);
with u as (update public.support_access_sessions set closed_at = now() where id = pg_temp.id('f002') returning 1)
select is(count(*), 0::bigint, 'a platform admin cannot close the session of another admin') from u;
select lives_ok(
  $$ update public.support_access_sessions set closed_at = '2000-01-01' where reason = 'Test: opened by the admin' $$,
  'a platform admin closes his own session'
);
select is(
  (select closed_at from public.support_access_sessions where reason = 'Test: opened by the admin'),
  now(),
  'closed_at is always now()'
);
select ok(not private.has_support_access(pg_temp.id('c00b')), 'a closed session gives no access');
select throws_ok(
  $$ update public.support_access_sessions set closed_at = now() where reason = 'Test: opened by the admin' $$,
  '23514', null, 'a session is closed only once'
);
select tests.authenticate_as(pg_temp.id('e011'));
select throws_ok(
  $$ insert into public.support_access_sessions (client_id, platform_admin_id, reason)
     values (pg_temp.id('c00a'), pg_temp.id('e011'), 'x') $$,
  '42501', null, 'a client user cannot open a support session'
);

-- Audit log: attribution and masking
select tests.clear_auth();
create temp table attribution_probe (id uuid primary key, client_id uuid, note text);
create trigger attribution_probe_audit
after insert or update or delete on attribution_probe
for each row execute function private.audit_row_change('client_id');
grant insert on attribution_probe to authenticated;
select tests.authenticate_as(pg_temp.id('e011'));
select lives_ok(
  $$ insert into attribution_probe values (pg_temp.id('a001'), pg_temp.id('c00a'), 'x') $$,
  'a client user writes to the probe'
);
select tests.clear_auth();
select is(
  (select jsonb_build_object('kind', actor_kind, 'actor', right(actor_user_id::text, 4))
     from public.audit_log where entity_table = 'attribution_probe'),
  '{"kind": "client_user", "actor": "e011"}'::jsonb,
  'a change by a client user is client_user, with the user'
);
select is(
  (select jsonb_agg(jsonb_build_object('action', action, 'kind', actor_kind, 'actor', right(actor_user_id::text, 4),
                                       'client', right(client_id::text, 4), 'masked', changes -> 'masked',
                                       'values', (select jsonb_agg(k order by k) from jsonb_object_keys(changes -> 'values') as k))
                    order by id)
     from public.audit_log
    where entity_table = 'support_access_sessions'
      and entity_id = (select id::text from public.support_access_sessions where reason = 'Test: opened by the admin')),
  '[{"action": "insert", "kind": "platform_admin", "actor": "e002", "client": "c00b", "masked": ["reason"],
     "values": ["client_id", "created_at", "expires_at", "opened_at", "platform_admin_id"]},
    {"action": "update", "kind": "platform_admin", "actor": "e002", "client": "c00b", "masked": [],
     "values": ["closed_at"]}]'::jsonb,
  'opening and closing a session are recorded as platform_admin, the reason masked'
);
select is(
  (select jsonb_object_agg(entity_table, masked)
     from (select distinct on (entity_table) entity_table, changes -> 'masked' as masked
             from public.audit_log
            where action = 'insert' and entity_id like '20000000-%'
              and entity_table in ('clients', 'sites', 'users', 'platform_admins', 'site_members', 'site_shared_accounts',
                                   'support_access_sessions')
            order by entity_table, id) as t),
  '{"clients": ["name"], "sites": ["address", "name"], "users": ["display_name"], "platform_admins": [],
    "site_members": [], "site_shared_accounts": [], "support_access_sessions": ["reason"]}'::jsonb,
  'names, addresses, display names and reasons are recorded by name only'
);
select is(
  (select jsonb_build_object('kind', actor_kind, 'actor', actor_user_id)
     from public.audit_log where entity_table = 'clients' and entity_id = pg_temp.id('c00a')::text),
  '{"kind": "system", "actor": null}'::jsonb,
  'a change with no user is system'
);

-- Deleting an account
delete from auth.users where id = pg_temp.id('e022');
select is(
  (select jsonb_build_object('users', (select count(*) from public.users where id = pg_temp.id('e022')),
                             'members', (select count(*) from public.site_members where user_id = pg_temp.id('e022')),
                             'audit', (select count(*) from public.audit_log where entity_id = pg_temp.id('e022')::text) > 0)),
  '{"users": 0, "members": 0, "audit": true}'::jsonb,
  'deleting an auth account removes the account and its membership; the audit log keeps its entries'
);

-- Deleting a client: C has a site and no account, D an account and no site
insert into public.clients (id, name) values (pg_temp.id('c00c'), 'Test client C'), (pg_temp.id('c00d'), 'Test client D');
insert into public.sites (id, client_id, name, address, time_zone)
  values (pg_temp.id('d0c1'), pg_temp.id('c00c'), 'Site C1', 'Test street 4', 'UTC');
select tests.create_user(pg_temp.id('e054'), 't20-e054@atrium.test');
insert into public.users (id, client_id, account_type, display_name)
  values (pg_temp.id('e054'), pg_temp.id('c00d'), 'individual', 'Account D');
select throws_ok(
  $$ delete from public.clients where id = pg_temp.id('c00c') $$,
  '23503', null, 'a client with sites cannot be deleted'
);
select throws_ok(
  $$ delete from public.clients where id = pg_temp.id('c00d') $$,
  '23503', null, 'a client with accounts cannot be deleted'
);

select * from finish();
rollback;
