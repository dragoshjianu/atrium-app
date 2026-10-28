-- Unit 8 identity_writes: write grants and policies of the identity tables, the account RPCs, the invariants
-- checked at commit (N1 client-admin, N2 placement), account_emails and the audit attribution of the RPCs. Test
-- accounts use the prefix 80000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(83);

-- Short ids: c = clients, d = sites, e = accounts, f = support sessions.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('80000000-0000-0000-0000-00000000' || p)::uuid $$;

-- Rows changed by one statement.
create function pg_temp.n(p_sql text) returns int language plpgsql
as $$ declare v int; begin execute p_sql; get diagnostics v = row_count; return v; end $$;

-- Runs the statements, then the checks deferred to commit, and rolls everything back: 'ok' or the error.
create function pg_temp.at_commit(p_sql text) returns text language plpgsql
as $$
begin
  begin
    execute p_sql;
    set constraints all immediate;
    raise exception 'at_commit: passed';
  exception when others then
    return case when sqlerrm = 'at_commit: passed' then 'ok' else sqlstate || ' ' || sqlerrm end;
  end;
end;
$$;

-- account_emails of the given short ids, as sorted labels: local part of the email and invitation_pending.
create function pg_temp.emails(p_ids text[]) returns text language sql
as $$ select coalesce(string_agg(split_part(e.email, '@', 1) || ':' || e.invitation_pending::text, ' '
                                 order by e.email collate "C"), '')
        from public.account_emails(array(select pg_temp.id(x) from unnest(p_ids) as x)) as e $$;

-- Test data, written by the session role with no user. Clients A (sites A1, A2) and B (site B1); A2 has no shared
-- account yet. e011 is a client-admin without a site, e012 a client-admin and host on A1, e041 the only
-- client-admin of B and host on B1; e021 and e027 are responsible on A1, e031 on A2. e061 to e079 are auth
-- accounts without a users row, for the accounts the tests create.
select tests.create_user(pg_temp.id(x), 't80-' || x || '@atrium.test')
  from unnest(array['e001', 'e002', 'e011', 'e012', 'e021', 'e022', 'e023', 'e024', 'e025', 'e027', 'e031', 'e032',
                    'e041', 'e042', 'e061', 'e062', 'e063', 'e064', 'e065', 'e066', 'e067', 'e068', 'e069', 'e070',
                    'e071', 'e072', 'e073', 'e074', 'e075', 'e076', 'e077', 'e078', 'e079']) as x;
update auth.users set email_confirmed_at = now() where id = pg_temp.id('e011');
insert into public.platform_admins (user_id) values (pg_temp.id('e001')), (pg_temp.id('e002'));
insert into public.clients (id, name) values (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d0a1'), pg_temp.id('c00a'), 'Site A1', 'Address A1', 'Europe/Brussels'),
  (pg_temp.id('d0a2'), pg_temp.id('c00a'), 'Site A2', 'Address A2', 'Europe/Bucharest'),
  (pg_temp.id('d0b1'), pg_temp.id('c00b'), 'Site B1', 'Address B1', 'Europe/Bucharest');
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e011'), pg_temp.id('c00a'), 'individual', 'Client-admin A', true),
  (pg_temp.id('e012'), pg_temp.id('c00a'), 'individual', 'Client-admin A, host A1', true),
  (pg_temp.id('e021'), pg_temp.id('c00a'), 'individual', 'Responsible A1', false),
  (pg_temp.id('e022'), pg_temp.id('c00a'), 'individual', 'Host A1', false),
  (pg_temp.id('e023'), pg_temp.id('c00a'), 'individual', 'HSE A1', false),
  (pg_temp.id('e024'), pg_temp.id('c00a'), 'shared', 'Reception A1', false),
  (pg_temp.id('e025'), pg_temp.id('c00a'), 'shared', 'Security A1', false),
  (pg_temp.id('e027'), pg_temp.id('c00a'), 'individual', 'Second responsible A1', false),
  (pg_temp.id('e031'), pg_temp.id('c00a'), 'individual', 'Responsible A2', false),
  (pg_temp.id('e032'), pg_temp.id('c00a'), 'individual', 'Host A2', false),
  (pg_temp.id('e041'), pg_temp.id('c00b'), 'individual', 'Client-admin B, host B1', true),
  (pg_temp.id('e042'), pg_temp.id('c00b'), 'individual', 'Host B1', false);
insert into public.site_members (user_id, site_id, client_id, is_responsible, is_host, is_hse) values
  (pg_temp.id('e012'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e021'), pg_temp.id('d0a1'), pg_temp.id('c00a'), true, false, false),
  (pg_temp.id('e022'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e023'), pg_temp.id('d0a1'), pg_temp.id('c00a'), false, false, true),
  (pg_temp.id('e027'), pg_temp.id('d0a1'), pg_temp.id('c00a'), true, true, false),
  (pg_temp.id('e031'), pg_temp.id('d0a2'), pg_temp.id('c00a'), true, false, false),
  (pg_temp.id('e032'), pg_temp.id('d0a2'), pg_temp.id('c00a'), false, true, false),
  (pg_temp.id('e041'), pg_temp.id('d0b1'), pg_temp.id('c00b'), false, true, false),
  (pg_temp.id('e042'), pg_temp.id('d0b1'), pg_temp.id('c00b'), false, true, false);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d0a1'), 'reception', pg_temp.id('e024'), pg_temp.id('c00a')),
  (pg_temp.id('d0a1'), 'security', pg_temp.id('e025'), pg_temp.id('c00a'));
insert into public.support_access_sessions (id, client_id, platform_admin_id, reason)
  values (pg_temp.id('f002'), pg_temp.id('c00a'), pg_temp.id('e002'), 'Test: open session on A');

-- Catalog
select is(
  (select jsonb_object_agg(t, jsonb_build_object(
     'insert', (select coalesce(jsonb_agg(a.attname::text order by a.attname::text collate "C"), '[]'::jsonb)
                  from pg_catalog.pg_attribute a
                 where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped
                   and has_column_privilege('authenticated', a.attrelid, a.attnum, 'INSERT')),
     'update', (select coalesce(jsonb_agg(a.attname::text order by a.attname::text collate "C"), '[]'::jsonb)
                  from pg_catalog.pg_attribute a
                 where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped
                   and has_column_privilege('authenticated', a.attrelid, a.attnum, 'UPDATE'))))
     from unnest(array['clients', 'sites', 'users', 'site_members', 'site_shared_accounts']) as t),
  '{"clients": {"insert": ["name"], "update": ["name"]},
    "sites": {"insert": ["address", "client_id", "name", "time_zone"], "update": ["address", "name", "time_zone"]},
    "users": {"insert": ["account_type", "client_id", "display_name", "id", "is_client_admin"],
              "update": ["display_name", "is_client_admin"]},
    "site_members": {"insert": ["client_id", "is_host", "is_hse", "is_responsible", "site_id", "user_id"],
                     "update": ["is_host", "is_hse", "is_responsible"]},
    "site_shared_accounts": {"insert": ["client_id", "kind", "site_id", "user_id"], "update": []}}'::jsonb,
  'authenticated inserts and updates only the listed columns of the five identity tables'
);
select is_empty(
  $$ select t from unnest(array['clients', 'sites', 'users', 'platform_admins', 'site_members',
                                'site_shared_accounts']) as t
      where has_table_privilege('authenticated', 'public.' || t, 'DELETE') $$,
  'authenticated deletes nothing from the identity tables'
);
select is(
  (select jsonb_object_agg(f, (select coalesce(jsonb_agg(r order by r), '[]'::jsonb)
                                 from unnest(array['anon', 'authenticated', 'service_role']) as r
                                where has_function_privilege(r, f, 'EXECUTE')))
     from unnest(array['public.create_client(text, uuid, text)',
                       'public.create_individual_account(uuid, uuid, text, boolean, uuid, boolean, boolean, boolean)',
                       'public.create_shared_account(uuid, uuid, uuid, text, text)',
                       'public.account_emails(uuid[])']) as f),
  '{"public.create_client(text, uuid, text)": ["authenticated"],
    "public.create_individual_account(uuid, uuid, text, boolean, uuid, boolean, boolean, boolean)": ["authenticated"],
    "public.create_shared_account(uuid, uuid, uuid, text, text)": ["authenticated"],
    "public.account_emails(uuid[])": ["authenticated"]}'::jsonb,
  'only authenticated executes the four RPCs'
);
select is(
  (select array_agg(n.nspname || '.' || p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text || ' '
                    || coalesce(array_to_string(p.proconfig, ','), '') order by n.nspname, p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('create_client', 'create_individual_account', 'create_shared_account',
                                                    'account_emails'))
       or (n.nspname = 'private' and p.proname in ('account_email', 'account_is_client_admin', 'account_placed',
                                                     'client_admin_required'))),
  array['private.account_email s true search_path=""', 'private.account_is_client_admin s true search_path=""',
        'private.account_placed v true search_path=""', 'private.client_admin_required v true search_path=""',
        'public.account_emails s false search_path=""', 'public.create_client v false search_path=""',
        'public.create_individual_account v false search_path=""',
        'public.create_shared_account v false search_path=""'],
  'the RPCs are SECURITY INVOKER, the private functions SECURITY DEFINER, all with an empty search_path'
);
select is_empty(
  $$ select f from unnest(array['private.account_placed()', 'private.client_admin_required()']) as f
      where has_function_privilege('authenticated', f, 'EXECUTE') $$,
  'authenticated cannot execute the two invariant trigger functions'
);
select is(
  (select array_agg(t.tgname || ' ' || t.tgrelid::regclass::text || ' ' || t.tgdeferrable::text || ' '
                    || t.tginitdeferred::text || ' ' || (t.tgconstraint <> 0)::text order by t.tgname)
     from pg_catalog.pg_trigger t
    where t.tgname in ('clients_client_admin_required', 'users_client_admin_required', 'users_account_placed')),
  array['clients_client_admin_required clients true true true', 'users_account_placed users true true true',
        'users_client_admin_required users true true true'],
  'the three invariant triggers are constraint triggers, deferrable and initially deferred'
);
select is(
  (select array_agg(c.conname::text order by c.conname)
     from pg_catalog.pg_constraint c
    where c.conname in ('clients_name_not_blank', 'sites_name_not_blank', 'sites_address_not_blank',
                        'users_display_name_not_blank') and c.contype = 'c'),
  array['clients_name_not_blank', 'sites_address_not_blank', 'sites_name_not_blank', 'users_display_name_not_blank'],
  'names, addresses and display names have a not-blank CHECK'
);
select is(pg_temp.at_commit('select 1'), 'ok', 'the test data satisfies the checks at commit');

-- Platform admin without a support session
select tests.authenticate_as(pg_temp.id('e001'));
select isnt(public.create_client('Test client C', pg_temp.id('e061'), 'Client-admin C'), null,
  'a platform admin creates a client with its first client-admin');
select tests.clear_auth();
select is(
  (select jsonb_build_object('admin', u.account_type || ' ' || u.is_client_admin::text || ' ' || u.display_name,
                             'settings', (select count(*) from public.visitor_client_settings s where s.client_id = c.id))
     from public.clients c join public.users u on u.client_id = c.id
    where c.name = 'Test client C'),
  '{"admin": "individual true Client-admin C", "settings": 1}'::jsonb,
  'the new client has its client-admin and its settings row'
);
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.at_commit($$ select public.create_client('Test client D', pg_temp.id('e062'), 'Client-admin D') $$),
  'ok', 'a client created with its first client-admin passes at commit');
select matches(pg_temp.at_commit($$ insert into public.clients (name) values ('Test client E') $$),
  '^23514 client .+ must keep at least one client-admin$', 'a client inserted without a client-admin fails at commit');
select throws_ok($$ select public.create_client('   ', pg_temp.id('e063'), 'Client-admin F') $$,
  '23514', null, 'a blank client name is rejected');
select is(pg_temp.n($$ update public.clients set name = 'Test client B renamed' where id = pg_temp.id('c00b') $$), 1,
  'a platform admin renames a client');
select is(pg_temp.at_commit($$ select public.create_individual_account(pg_temp.id('e063'), pg_temp.id('c00b'),
                                 'Recovery admin B', true) $$),
  'ok', 'a platform admin adds a client-admin to an existing client');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e064'), pg_temp.id('c00b'), 'Account B',
                                                             false) $$,
  '42501', null, 'a platform admin cannot create an account that is not a client-admin');
select throws_ok($$ select public.create_shared_account(pg_temp.id('e064'), pg_temp.id('c00b'), pg_temp.id('d0b1'),
                                                         'reception', 'Reception B1') $$,
  '42501', null, 'a platform admin cannot create a shared account');
select throws_ok($$ insert into public.sites (client_id, name, address, time_zone)
                    values (pg_temp.id('c00b'), 'Site B2', 'Address B2', 'UTC') $$,
  '42501', null, 'a platform admin cannot create a site');
select is(pg_temp.n($$ update public.users set display_name = 'x' where client_id = pg_temp.id('c00b') $$), 0,
  'a platform admin edits no account');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select public.create_individual_account(pg_temp.id('e064'), pg_temp.id('c00a'), 'Host A1 bis',
                                                             false, pg_temp.id('d0a1'), false, true, false) $$,
  '42501', null, 'a support session gives no write right on the accounts');

-- Client-admin of A without a site
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.n($$ insert into public.sites (client_id, name, address, time_zone)
                       values (pg_temp.id('c00a'), 'Site A3', 'Address A3', 'Europe/Paris') $$), 1,
  'a client-admin creates a site of the client');
select is(pg_temp.n($$ update public.sites set name = 'Site A1 renamed', address = 'New address A1',
                       time_zone = 'Europe/Amsterdam' where id = pg_temp.id('d0a1') $$), 1,
  'a client-admin edits the name, address and time zone of a site');
select is(pg_temp.n($$ update public.sites set address = 'Address set by A' $$), 3,
  'an update without a filter reaches only the three sites of the client');
select throws_ok($$ insert into public.sites (client_id, name, address, time_zone)
                    values (pg_temp.id('c00b'), 'Site B2', 'Address B2', 'UTC') $$,
  '42501', null, 'a client-admin cannot create a site of another client');
select is(pg_temp.n($$ update public.sites set name = 'x' where id = pg_temp.id('d0b1') $$), 0,
  'a client-admin cannot edit a site of another client');
select throws_ok($$ insert into public.sites (client_id, name, address, time_zone)
                    values (pg_temp.id('c00a'), 'Site A4', ' ', 'UTC') $$,
  '23514', null, 'a blank site address is rejected');
select throws_ok($$ delete from public.sites where id = pg_temp.id('d0a2') $$, '42501', null,
  'a client-admin cannot delete a site');
select is(pg_temp.n($$ update public.clients set name = 'x' where id = pg_temp.id('c00a') $$), 0,
  'a client-admin cannot rename the client');
select throws_ok($$ insert into public.clients (name) values ('Test client G') $$, '42501', null,
  'a client-admin cannot create a client');
select lives_ok($$ select public.create_individual_account(pg_temp.id('e065'), pg_temp.id('c00a'), 'Host A2 new',
                                                            false, pg_temp.id('d0a2'), false, true, false) $$,
  'a client-admin creates an individual account with its site role');
select is(pg_temp.at_commit($$ select public.create_individual_account(pg_temp.id('e066'), pg_temp.id('c00a'),
                                 'Client-admin A bis', true) $$),
  'ok', 'a client-admin creates a client-admin without a site');
select lives_ok($$ select public.create_shared_account(pg_temp.id('e067'), pg_temp.id('c00a'), pg_temp.id('d0a2'),
                                                        'reception', 'Reception A2') $$,
  'a client-admin creates the reception account of a site');
select throws_ok($$ select public.create_shared_account(pg_temp.id('e068'), pg_temp.id('c00a'), pg_temp.id('d0a2'),
                                                         'reception', 'Reception A2 bis') $$,
  '23505', null, 'a site has at most one reception account');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e068'), pg_temp.id('c00b'), 'Host B1 bis',
                                                             false, pg_temp.id('d0b1'), false, true, false) $$,
  '42501', null, 'a client-admin cannot create an account of another client');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e068'), pg_temp.id('c00a'), 'Host',
                                                             false, null, false, true, false) $$,
  '22023', 'site roles need a site', 'site roles without a site are rejected');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e068'), pg_temp.id('c00a'), 'No role',
                                                             false, pg_temp.id('d0a1'), false, false, false) $$,
  '23514', null, 'a site member has at least one role');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e068'), pg_temp.id('c00a'), '  ',
                                                             false, pg_temp.id('d0a1'), false, true, false) $$,
  '23514', null, 'a blank display name is rejected');
select is(pg_temp.n($$ update public.users set display_name = 'Host A1 renamed' where id = pg_temp.id('e022') $$), 1,
  'a client-admin edits a display name');
select is(pg_temp.n($$ update public.site_members set is_hse = true where user_id = pg_temp.id('e022') $$), 1,
  'a client-admin edits the site roles of an account');
select is(pg_temp.at_commit($$ update public.users set is_client_admin = true where id = pg_temp.id('e032') $$),
  'ok', 'a client-admin makes a site member client-admin');
select throws_ok($$ update public.users set account_type = 'shared' where id = pg_temp.id('e022') $$, '42501', null,
  'the account type cannot change');
select throws_ok($$ update public.site_members set site_id = pg_temp.id('d0a2') where user_id = pg_temp.id('e022') $$,
  '42501', null, 'a member cannot move to another site');
select throws_ok($$ delete from public.users where id = pg_temp.id('e022') $$, '42501', null,
  'a client-admin cannot delete an account');
select matches(pg_temp.at_commit($$ update public.users set is_client_admin = false where id = pg_temp.id('e011') $$),
  '^23514 account .+ must be a client-admin or belong to a site$',
  'a client-admin without a site cannot lose the flag (N2)');

-- N1 on client B, whose only client-admin is e041
select tests.authenticate_as(pg_temp.id('e041'));
select matches(pg_temp.at_commit($$ update public.users set is_client_admin = false where id = pg_temp.id('e041') $$),
  '^23514 client .+ must keep at least one client-admin$', 'the last client-admin cannot lose the flag');
select is(pg_temp.at_commit($$ update public.users set is_client_admin = true where id = pg_temp.id('e042');
                               update public.users set is_client_admin = false where id = pg_temp.id('e041') $$),
  'ok', 'two client-admins swap in one transaction');
select tests.clear_auth();
select matches(pg_temp.at_commit($$ delete from auth.users where id = pg_temp.id('e041') $$),
  '^23514 client .+ must keep at least one client-admin$', 'the auth account of the last client-admin cannot be deleted');

-- Site-responsible of A1
select tests.authenticate_as(pg_temp.id('e021'));
select lives_ok($$ select public.create_individual_account(pg_temp.id('e070'), pg_temp.id('c00a'), 'Host A1 new',
                                                            false, pg_temp.id('d0a1'), false, true, false) $$,
  'a site-responsible creates a host of the own site');
select is(pg_temp.at_commit($$ select public.create_individual_account(pg_temp.id('e071'), pg_temp.id('c00a'),
                                 'HSE A1 new', false, pg_temp.id('d0a1'), false, false, true) $$),
  'ok', 'an account created by a site-responsible passes at commit');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e072'), pg_temp.id('c00a'), 'Responsible',
                                                             false, pg_temp.id('d0a1'), true, false, false) $$,
  '42501', null, 'a site-responsible cannot create a responsible');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e072'), pg_temp.id('c00a'), 'Admin', true) $$,
  '42501', null, 'a site-responsible cannot create a client-admin');
select throws_ok($$ select public.create_individual_account(pg_temp.id('e072'), pg_temp.id('c00a'), 'Host A2',
                                                             false, pg_temp.id('d0a2'), false, true, false) $$,
  '42501', null, 'a site-responsible cannot create an account on another site');
select matches(pg_temp.at_commit($$ insert into public.users (id, client_id, account_type, display_name)
                                    values (pg_temp.id('e072'), pg_temp.id('c00a'), 'individual', 'No site') $$),
  '^23514 account .+ must be a client-admin or belong to a site$', 'an account without a site fails at commit (N2)');
select throws_ok($$ select public.create_shared_account(pg_temp.id('e072'), pg_temp.id('c00a'), pg_temp.id('d0a2'),
                                                         'security', 'Security A2') $$,
  '42501', null, 'a site-responsible cannot create a shared account on another site');
select throws_ok($$ insert into public.site_members (user_id, site_id, client_id, is_host)
                    values (pg_temp.id('e011'), pg_temp.id('d0a1'), pg_temp.id('c00a'), true) $$,
  '42501', null, 'a site-responsible cannot place a client-admin on the site');
select throws_ok($$ insert into public.sites (client_id, name, address, time_zone)
                    values (pg_temp.id('c00a'), 'Site A5', 'Address A5', 'UTC') $$,
  '42501', null, 'a site-responsible cannot create a site');
select is(pg_temp.n($$ update public.users set display_name = 'Host A1 by responsible' where id = pg_temp.id('e022') $$),
  1, 'a site-responsible edits the display name of an account of the site');
select is(pg_temp.n($$ update public.users set display_name = 'Reception A1 by responsible'
                       where id = pg_temp.id('e024') $$),
  1, 'a site-responsible edits the display name of a shared account of the site');
select is(pg_temp.n($$ update public.users set display_name = 'x' where id = pg_temp.id('e012') $$), 0,
  'a site-responsible cannot edit a client-admin of the site');
select is(pg_temp.n($$ update public.users set display_name = 'x' where id = pg_temp.id('e065') $$), 0,
  'a site-responsible cannot edit an account of another site');
select throws_ok($$ update public.users set is_client_admin = true where id = pg_temp.id('e022') $$, '42501', null,
  'a site-responsible cannot make an account client-admin');
select is(pg_temp.n($$ update public.site_members set is_hse = false where user_id = pg_temp.id('e022') $$), 1,
  'a site-responsible edits the roles of a member of the site');
select throws_ok($$ update public.site_members set is_responsible = true where user_id = pg_temp.id('e022') $$,
  '42501', null, 'a site-responsible cannot make a member responsible');
select is(pg_temp.n($$ update public.site_members set is_host = false where user_id = pg_temp.id('e027') $$), 0,
  'a site-responsible cannot edit another responsible');
select is(pg_temp.n($$ update public.site_members set is_hse = true where user_id = pg_temp.id('e012') $$), 0,
  'a site-responsible cannot edit the roles of a client-admin');
select is(pg_temp.n($$ update public.site_members set is_host = true where user_id = pg_temp.id('e021') $$), 0,
  'a site-responsible cannot edit the own membership');

-- Site-responsible of A2: completes the site with its security account
select tests.authenticate_as(pg_temp.id('e031'));
select lives_ok($$ select public.create_shared_account(pg_temp.id('e073'), pg_temp.id('c00a'), pg_temp.id('d0a2'),
                                                        'security', 'Security A2') $$,
  'a site-responsible creates the security account of the own site');

-- Other site accounts and anon
select tests.authenticate_as(pg_temp.id('e022'));
select throws_ok($$ select public.create_individual_account(pg_temp.id('e074'), pg_temp.id('c00a'), 'Host',
                                                             false, pg_temp.id('d0a1'), false, true, false) $$,
  '42501', null, 'a host cannot create an account');
select tests.authenticate_as(pg_temp.id('e023'));
select is(pg_temp.n($$ update public.users set display_name = 'x' where id = pg_temp.id('e022') $$), 0,
  'an hse account cannot edit an account');
select tests.authenticate_as(pg_temp.id('e024'));
select throws_ok($$ select public.create_shared_account(pg_temp.id('e074'), pg_temp.id('c00a'), pg_temp.id('d0a1'),
                                                         'security', 'Security') $$,
  '42501', null, 'a reception account cannot create an account');
select tests.authenticate_as(pg_temp.id('e025'));
select throws_ok($$ insert into public.sites (client_id, name, address, time_zone)
                    values (pg_temp.id('c00a'), 'Site A6', 'Address A6', 'UTC') $$,
  '42501', null, 'a security account cannot create a site');
select tests.clear_auth();
set local role anon;
select throws_ok($$ select public.create_client('x', pg_temp.id('e074'), 'x') $$, '42501', null,
  'anon cannot create a client');
select throws_ok($$ select * from public.account_emails(array[pg_temp.id('e011')]) $$, '42501', null,
  'anon cannot read emails');
reset role;

-- Emails (E9, N4): only for the accounts the caller can read; e011 has accepted the invitation
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.emails(array['e011', 'e022', 'e024', 'e041']), 't80-e011:false t80-e022:true t80-e024:true',
  'a client-admin gets the emails of the client''s accounts');
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.emails(array['e011', 'e022', 'e032']), 't80-e022:true',
  'a site-responsible gets the emails of the site''s accounts only');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.emails(array['e021', 'e024', 'e032']), 't80-e021:true t80-e024:true',
  'a host gets the emails of the accounts of the own site');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.emails(array['e011', 'e041']), '', 'a platform admin without a support session gets no email');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.emails(array['e011', 'e041']), 't80-e011:false',
  'a platform admin with a support session gets the emails of that client only');

-- Audit: the RPCs write as the caller
select tests.clear_auth();
select is(
  (select string_agg(entity_table || ' ' || actor_kind || ' ' || (actor_user_id = pg_temp.id('e001'))::text, ', '
                     order by entity_table)
     from public.audit_log
    where action = 'insert' and entity_table in ('clients', 'users')
      and client_id = (select id from public.clients where name = 'Test client C')),
  'clients platform_admin true, users platform_admin true',
  'create_client is audited with the platform admin as actor'
);
select is(
  (select actor_kind from public.audit_log
    where action = 'insert' and entity_table = 'visitor_client_settings'
      and client_id = (select id from public.clients where name = 'Test client C')),
  'system', 'the settings row of the new client is audited as system'
);
select is(
  (select string_agg(entity_table || ' ' || actor_kind || ' ' || (actor_user_id = pg_temp.id('e011'))::text, ', '
                     order by entity_table)
     from public.audit_log
    where action = 'insert' and entity_id in (pg_temp.id('e065')::text, pg_temp.id('e067')::text,
                                              pg_temp.id('d0a2')::text || '/reception')),
  'site_members client_user true, site_shared_accounts client_user true, users client_user true, users client_user true',
  'accounts created by a client-admin are audited with the client-admin as actor'
);
select is(
  (select string_agg(entity_table || ' ' || actor_kind || ' ' || (actor_user_id = pg_temp.id('e021'))::text, ', '
                     order by entity_table)
     from public.audit_log
    where action = 'insert' and entity_id = pg_temp.id('e070')::text),
  'site_members client_user true, users client_user true',
  'an account created by a site-responsible is audited with the site-responsible as actor'
);
select is(
  (select changes -> 'masked' from public.audit_log
    where action = 'insert' and entity_table = 'users' and entity_id = pg_temp.id('e070')::text),
  '["display_name"]'::jsonb, 'the display name of a new account is masked in the audit log'
);

select * from finish();
rollback;
