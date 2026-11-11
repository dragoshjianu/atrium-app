-- Unit 12 walk_in_writes: the setting office_walk_ins_allowed (AA3), the walk-in trigger (AA2), create_visit and
-- add_visit_participant for reception (AA4) and its autofill without the phone (AA5). Test accounts use the prefix
-- c0000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(49);

-- Short ids: c = clients, d = sites, e = accounts, 1 = visit types, aa = visitors, b = visits. Accounts: e001 host H1,
-- e002 reception, e003 security, e004 site-responsible (all at d001), e005 client-admin, e006 reception of d002, e008
-- host of d002, e009 client-admin of c002. Visits made by the RPCs have random ids, kept by name in pg_temp.k.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('c0000000-0000-0000-0000-00000000' || p)::uuid $$;
create function pg_temp.today() returns date language sql stable
as $$ select (now() at time zone 'Europe/Brussels')::date $$;
create temp table k (name text primary key, id uuid not null);
grant select, insert on k to authenticated;
create function pg_temp.keep(p_name text, p_id uuid) returns uuid language sql
as $$ insert into k (name, id) values (p_name, p_id) returning id $$;
create function pg_temp.k(p_name text) returns uuid language sql stable
as $$ select id from k where name = p_name $$;
-- As the current account: create_visit with the visit purpose as its name, days relative to today, no times.
create function pg_temp.cv(p_name text, p_type text, p_host text, p_start int, p_people jsonb,
                           p_site text default 'd001') returns uuid language sql
as $$ select pg_temp.keep(p_name, public.create_visit(pg_temp.id(p_site), pg_temp.id(p_type), pg_temp.id(p_host),
                                                      p_name, pg_temp.today() + p_start, pg_temp.today() + p_start,
                                                      p_people)) $$;
create function pg_temp.add(p_visit text, p_person jsonb) returns uuid language sql
as $$ select public.add_visit_participant(pg_temp.k(p_visit), p_person) $$;
-- As the current account: a direct insert of a visit for today, created by the account.
create function pg_temp.ins(p_visit text, p_type text, p_host text, p_by text, p_site text default 'd001')
returns void language sql
as $$ insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date,
                                 expected_end_date, created_by)
      values (pg_temp.id(p_visit), pg_temp.id('c001'), pg_temp.id(p_site), pg_temp.id(p_type), pg_temp.id(p_host),
              'Direct', pg_temp.today(), pg_temp.today(), pg_temp.id(p_by)) $$;
-- The effective value of the sites the current account can read, as sorted labels (site:value).
create function pg_temp.eff() returns text language sql
as $$ select coalesce(string_agg(right(e.site_id::text, 4) || ':' || e.office_walk_ins_allowed::text, ' '
                                 order by e.site_id), '')
        from unnest(array[pg_temp.id('d001'), pg_temp.id('d002')]) as t (id)
       cross join lateral public.visitor_site_effective_settings(t.id) as e $$;
create function pg_temp.cnt(p_sql text) returns int language plpgsql
as $$ declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $$;

-- Fixtures, as postgres
insert into public.clients (id, name) values (pg_temp.id('c001'), 'Client 120a'), (pg_temp.id('c002'), 'Client 120b');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d001'), pg_temp.id('c001'), 'Site 120a', 'Street 1', 'Europe/Brussels'),
  (pg_temp.id('d002'), pg_temp.id('c001'), 'Site 120b', 'Street 2', 'Europe/Brussels');
select tests.create_user(pg_temp.id('e00' || n), 'u120-' || n || '@test.invalid') from generate_series(1, 9) n;
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e001'), pg_temp.id('c001'), 'individual', 'Host 1', false),
  (pg_temp.id('e002'), pg_temp.id('c001'), 'shared', 'Reception', false),
  (pg_temp.id('e003'), pg_temp.id('c001'), 'shared', 'Security', false),
  (pg_temp.id('e004'), pg_temp.id('c001'), 'individual', 'Responsible', false),
  (pg_temp.id('e005'), pg_temp.id('c001'), 'individual', 'Admin', true),
  (pg_temp.id('e006'), pg_temp.id('c001'), 'shared', 'Reception B', false),
  (pg_temp.id('e008'), pg_temp.id('c001'), 'individual', 'Host B', false),
  (pg_temp.id('e009'), pg_temp.id('c002'), 'individual', 'Admin C2', true);
insert into public.site_members (user_id, site_id, client_id, is_host, is_responsible, is_hse) values
  (pg_temp.id('e001'), pg_temp.id('d001'), pg_temp.id('c001'), true, false, false),
  (pg_temp.id('e004'), pg_temp.id('d001'), pg_temp.id('c001'), false, true, false),
  (pg_temp.id('e008'), pg_temp.id('d002'), pg_temp.id('c001'), true, false, false);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d001'), 'reception', pg_temp.id('e002'), pg_temp.id('c001')),
  (pg_temp.id('d001'), 'security', pg_temp.id('e003'), pg_temp.id('c001')),
  (pg_temp.id('d002'), 'reception', pg_temp.id('e006'), pg_temp.id('c001'));
insert into public.visit_types (id, client_id, code, label, zone, requires_email, requires_phone, requires_company,
                                requires_vehicle_plate, is_active) values
  (pg_temp.id('1a01'), pg_temp.id('c001'), 'meet', 'Meeting', 'office', false, false, false, false, true),
  (pg_temp.id('1b01'), pg_temp.id('c001'), 'deliv', 'Delivery', 'gate', false, false, false, false, true);
insert into public.visitors (id, client_id, first_name, last_name, company_name, preferred_language) values
  (pg_temp.id('aa01'), pg_temp.id('c001'), 'Ana', 'Example', 'A Co', 'en'),
  (pg_temp.id('aa02'), pg_temp.id('c002'), 'Ana', 'Other', 'B Co', 'ro');
insert into public.visitor_contacts (visitor_id, client_id, email, phone) values
  (pg_temp.id('aa01'), pg_temp.id('c001'), 'ana@test.invalid', '+32 1'),
  (pg_temp.id('aa02'), pg_temp.id('c002'), 'ana@test.invalid', '+40 2');

-- The objects of the unit
select is(
  (select string_agg(c.table_name || ' ' || c.data_type || ' ' || c.is_nullable || ' ' || coalesce(c.column_default, '-'),
                     '; ' order by c.table_name)
     from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'office_walk_ins_allowed'),
  'visitor_client_settings boolean NO true; visitor_site_settings boolean YES -',
  'office_walk_ins_allowed: not null and true by default on the client row, nullable with no default on the site row'
);
select is(
  (select jsonb_object_agg(r || ' ' || t, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                             from unnest(array['INSERT', 'SELECT', 'UPDATE']) as p
                                            where has_column_privilege(r, 'public.' || t, 'office_walk_ins_allowed', p)))
     from unnest(array['anon', 'authenticated', 'service_role']) as r
    cross join unnest(array['visitor_client_settings', 'visitor_site_settings']) as t),
  '{"anon visitor_client_settings": [], "anon visitor_site_settings": [],
    "authenticated visitor_client_settings": ["SELECT", "UPDATE"],
    "authenticated visitor_site_settings": ["INSERT", "SELECT", "UPDATE"],
    "service_role visitor_client_settings": [], "service_role visitor_site_settings": []}'::jsonb,
  'authenticated updates the column on the client row and inserts and updates it on the site row; no other API role'
);
select is(
  (select array_agg(c.conname || ' ' || (pg_get_constraintdef(c.oid) like '%office_walk_ins_allowed%')::text
                    order by c.conname)
     from pg_catalog.pg_constraint c
    where c.conrelid = 'public.visitor_site_settings'::regclass and pg_get_constraintdef(c.oid) like '%num_nonnulls%'),
  array['visitor_site_settings_not_empty true'],
  'the CHECK that refuses an empty site row is named and counts the new column'
);
select is(
  pg_get_function_result('public.visitor_site_effective_settings(uuid)'::regprocedure),
  'TABLE(site_id uuid, client_id uuid, auto_checkout_time time without time zone, working_hours_start time without '
  'time zone, working_hours_end time without time zone, host_wait_minutes smallint, number_retention_months smallint, '
  'retention_months smallint, office_walk_ins_allowed boolean)',
  'visitor_site_effective_settings returns the new column last'
);
select is(
  (select array_agg(n.nspname || '.' || p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text || ' '
                    || coalesce(array_to_string(p.proconfig, ','), '') order by n.nspname, p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('add_visit_participant', 'visitor_site_effective_settings'))
       or (n.nspname = 'private' and p.proname in ('visit_walk_in_allowed', 'participant_visit', 'visitor_for_visit',
                                                   'visitor_autofill_match'))),
  array['private.participant_visit s true search_path=""', 'private.visit_walk_in_allowed v true search_path=""',
        'private.visitor_autofill_match s true search_path=""', 'private.visitor_for_visit v true search_path=""',
        'public.add_visit_participant v false search_path=""',
        'public.visitor_site_effective_settings s false search_path=""'],
  'the RPCs stay SECURITY INVOKER and the private functions SECURITY DEFINER, all with an empty search_path'
);
select is(
  (select jsonb_object_agg(f, (select coalesce(jsonb_agg(r order by r), '[]'::jsonb)
                                 from unnest(array['anon', 'authenticated', 'service_role']) as r
                                where has_function_privilege(r, f, 'EXECUTE')))
     from unnest(array['public.visitor_site_effective_settings(uuid)', 'public.add_visit_participant(uuid, jsonb)',
                       'private.participant_visit(uuid)', 'private.visit_walk_in_allowed()']) as f),
  '{"public.visitor_site_effective_settings(uuid)": ["authenticated"],
    "public.add_visit_participant(uuid, jsonb)": ["authenticated"],
    "private.participant_visit(uuid)": ["authenticated"],
    "private.visit_walk_in_allowed()": []}'::jsonb,
  'only authenticated executes the RPCs and the helper; no API role executes the trigger function'
);
select is(
  (select array_agg(t.tgname::text order by t.tgname)
     from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.visits'::regclass and not t.tgisinternal and t.tgtype & 2 = 2 and t.tgtype & 4 = 4),
  array['visits_guard', 'visits_host_on_site', 'visits_start_and_type', 'visits_walk_in_allowed'],
  'the walk-in trigger is a before insert trigger on visits that fires after the guards of units 6 and 10'
);
select is(
  (select array_agg(t.tgname::text order by t.tgname)
     from pg_catalog.pg_trigger t
    where t.tgname in ('visitor_client_settings_audit', 'visitor_site_settings_audit')
      and position('office_walk_ins_allowed' in encode(t.tgargs, 'escape')) > 0),
  array['visitor_client_settings_audit', 'visitor_site_settings_audit'],
  'the audit allowlists of both tables hold the new column'
);

-- The setting and the effective value (AA3)
select is((select office_walk_ins_allowed from public.visitor_client_settings where client_id = pg_temp.id('c001')),
  true, 'a new client allows office walk-ins');
select tests.authenticate_as(pg_temp.id('e005'));
select is(pg_temp.eff(), 'd001:true d002:true', 'without an override every site takes the client value');
select is(pg_temp.cnt($$ update public.visitor_client_settings set office_walk_ins_allowed = false
                          where client_id = pg_temp.id('c001') $$), 1, 'a client-admin turns office walk-ins off');
select lives_ok($$ insert into public.visitor_site_settings (site_id, client_id, office_walk_ins_allowed)
                   values (pg_temp.id('d002'), pg_temp.id('c001'), true) $$,
  'a site row whose only override is this one is valid');
select is(pg_temp.eff(), 'd001:false d002:true', 'the client value off, a site override on');
select is(pg_temp.cnt($$ update public.visitor_client_settings set office_walk_ins_allowed = true
                          where client_id = pg_temp.id('c001') $$), 1, 'a client-admin turns office walk-ins on');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ insert into public.visitor_site_settings (site_id, client_id, office_walk_ins_allowed)
                   values (pg_temp.id('d001'), pg_temp.id('c001'), false) $$,
  'a site-responsible overrides it for his site');
select is(pg_temp.eff(), 'd001:false', 'the client value on, a site override off');
select throws_ok($$ update public.visitor_site_settings set office_walk_ins_allowed = null
                    where site_id = pg_temp.id('d001') $$, '23514', null,
  'clearing the only override leaves an empty row, which the CHECK refuses');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.eff(), 'd001:false', 'reception reads the effective value of its site');
select is(pg_temp.cnt($$ update public.visitor_site_settings set office_walk_ins_allowed = true
                          where site_id = pg_temp.id('d001') $$), 0, 'reception does not change the setting');
select tests.clear_auth();
select results_eq(
  $$ select entity_table, action, actor_user_id, changes -> 'values' -> 'office_walk_ins_allowed' ->> 'old',
            changes -> 'values' -> 'office_walk_ins_allowed' ->> 'new'
       from public.audit_log
      where client_id = pg_temp.id('c001') and actor_user_id is not null
        and entity_table in ('visitor_client_settings', 'visitor_site_settings')
      order by id $$,
  $$ values ('visitor_client_settings', 'update', pg_temp.id('e005'), 'true', 'false'),
            ('visitor_site_settings', 'insert', pg_temp.id('e005'), null, 'true'),
            ('visitor_client_settings', 'update', pg_temp.id('e005'), 'false', 'true'),
            ('visitor_site_settings', 'insert', pg_temp.id('e004'), null, 'false') $$,
  'the changes of the setting are audited on both tables'
);

-- The walk-in trigger (AA2): d001 does not allow office walk-ins, d002 does
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.cv('r0', '1a01', 'e001', 0, '[{"first_name": "Rita", "last_name": "Desk"}]') $$,
  '23514', 'office walk-ins are not allowed at this site', 'reception cannot register an office walk-in where it is off');
select throws_ok($$ select pg_temp.ins('b001', '1a01', 'e001', 'e002') $$, '23514',
  'office walk-ins are not allowed at this site', 'a direct insert of reception is refused too');
select lives_ok($$ select pg_temp.cv('r1', '1a01', 'e001', 1, '[{"email": " ANA@test.invalid", "phone": "+40 9"},
                                                               {"first_name": "Rob", "last_name": "New"}]') $$,
  'reception registers an office visit for tomorrow where walk-ins are off');
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok($$ select pg_temp.cv('h0', '1a01', 'e001', 0, '[{"first_name": "Hal", "last_name": "Host"}]') $$,
  'a host registers a visit for today where walk-ins are off');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ select pg_temp.cv('s0', '1a01', 'e001', 0, '[{"first_name": "Sid", "last_name": "Resp"}]') $$,
  'a site-responsible registers a visit for today where walk-ins are off');
select tests.authenticate_as(pg_temp.id('e005'));
select lives_ok($$ select pg_temp.cv('a0', '1a01', 'e001', 0, '[{"first_name": "Abe", "last_name": "Admin"}]') $$,
  'a client-admin registers a visit for today where walk-ins are off');
select tests.authenticate_as(pg_temp.id('e006'));
select lives_ok($$ select pg_temp.cv('w2', '1a01', 'e008', 0, '[{"first_name": "Walt", "last_name": "In"}]', 'd002') $$,
  'reception registers an office walk-in where it is on');
select tests.clear_auth();
select results_eq(
  $$ select v.purpose, v.created_by, v.start_date - pg_temp.today(), count(p.id)::int
       from public.visits v join public.visit_participants p on p.visit_id = v.id
      where v.client_id = pg_temp.id('c001') group by v.id order by v.purpose $$,
  $$ values ('a0', pg_temp.id('e005'), 0, 1), ('h0', pg_temp.id('e001'), 0, 1), ('r1', pg_temp.id('e002'), 1, 2),
            ('s0', pg_temp.id('e004'), 0, 1), ('w2', pg_temp.id('e006'), 0, 1) $$,
  'the visits and their participants, none of the refused ones'
);
select is((select c.phone from public.visitor_contacts c where c.visitor_id = pg_temp.id('aa01')), '+32 1',
  'a phone reception gives does not overwrite a stored one');
update public.visitor_site_settings set office_walk_ins_allowed = false where site_id = pg_temp.id('d002');
select tests.authenticate_as(pg_temp.id('e006'));
select lives_ok($$ select pg_temp.add('w2', '{"first_name": "Wes", "last_name": "Later"}') $$,
  'a walk-in made before the setting went off keeps taking participants');
select throws_ok($$ select pg_temp.cv('w3', '1a01', 'e008', 0, '[{"first_name": "Wim", "last_name": "Late"}]', 'd002') $$,
  '23514', 'office walk-ins are not allowed at this site', 'the next walk-in there is refused');
select tests.authenticate_as(pg_temp.id('e008'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'w2 moved' where id = pg_temp.k('w2') $$), 1,
  'its host still edits it: the setting acts on insert only');
select tests.authenticate_as(pg_temp.id('e003'));
select lives_ok($$ select pg_temp.ins('b002', '1b01', 'e001', 'e003') $$,
  'security registers a gate walk-in where office walk-ins are off: the setting is for office visits');

-- create_visit and add_visit_participant for reception (AA4)
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.cv('g1', '1b01', 'e001', 0, '[{"first_name": "Gus", "last_name": "Gate"}]') $$,
  '42501', null, 'reception cannot use create_visit for a gate visit until step 6d');
select throws_ok($$ select public.add_visit_participant(pg_temp.id('b002'), '{"first_name": "Gil", "last_name": "Gate"}') $$,
  '42501', null, 'reception cannot add a participant to a gate visit until step 6d');
select throws_ok($$ select pg_temp.add('w2', '{"first_name": "Otto", "last_name": "Other"}') $$, '42501', null,
  'reception cannot add a participant to a visit of another site');
select lives_ok($$ select pg_temp.cv('r5', '1a01', 'e001', 5, '[{"first_name": "Fay", "last_name": "Far"}]') $$,
  'reception registers an office visit in five days');
select is((select count(*)::int from public.visits where id = pg_temp.k('r5')), 0,
  'reception cannot read a visit beyond tomorrow (unit 6)');
select lives_ok($$ select pg_temp.add('r5', '{"first_name": "Gil", "last_name": "Far"}') $$,
  'reception still adds a participant to it');
select is((select count(*)::int from public.visit_participants where visit_id = pg_temp.k('r5')), 0,
  'and still cannot read its participants');
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select pg_temp.add('r1', '{"first_name": "Sam", "last_name": "Sec"}') $$, '42501', null,
  'security cannot add a participant to an office visit');
select throws_ok($$ select pg_temp.cv('x1', '1a01', 'e001', 1, '[{"first_name": "Sam", "last_name": "Sec"}]') $$,
  '42501', null, 'security cannot create an office visit');
select tests.authenticate_as(pg_temp.id('e009'));
select throws_ok($$ select pg_temp.add('r5', '{"first_name": "Cy", "last_name": "Two"}') $$, '42501', null,
  'the client-admin of another client cannot add a participant to it');
select tests.authenticate_as(pg_temp.id('e002'));
select is((select count(*)::int from private.participant_visit(pg_temp.k('w2'))), 0,
  'the helper gives nothing for a visit the caller cannot add participants to');
select is((select count(*)::int from private.participant_visit(pg_temp.k('r5'))), 1,
  'and the client and the site of a visit the caller can add participants to');
select tests.clear_auth();
select is((select string_agg(vi.first_name, ' ' order by vi.first_name) from public.visit_participants p
             join public.visitors vi on vi.id = p.visitor_id where p.visit_id = pg_temp.k('r5')),
  'Fay Gil', 'the visit in five days has its two participants');

-- The autofill of reception (AA5)
select tests.authenticate_as(pg_temp.id('e002'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Example', 'A Co', null::text, 'en') $$,
  'reception gets the names, the company and the language of a visitor of its client, without the phone');
select tests.authenticate_as(pg_temp.id('e001'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Example', 'A Co', '+32 1', 'en') $$, 'a host still gets the phone');
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select * from public.visitor_autofill('ana@test.invalid') $$, '42501', null,
  'security still never uses the autofill');

select * from finish();
rollback;
