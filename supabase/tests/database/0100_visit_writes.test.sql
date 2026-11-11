-- Unit 10 visit_writes: create_visit, add_visit_participant and visitor_autofill (Y5 to Y7, Z1 to Z3), the names of a
-- visitor (Z4), the requires_* flags of a visit type (Y8, Z5), the start date (Y9) and inactive visit types (Z6).
-- Test accounts use the prefix a0000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(79);

-- Short ids: c = clients, d = sites, e = accounts, 1 = visit types, aa = visitors. Accounts: e001 host H1, e002 host
-- H2, e003 reception, e004 security, e005 site-responsible, e007 HSE only (all at d001), e006 client-admin, e008
-- client-admin of c002, e009 host at d002. Visits made by the RPCs have random ids, kept by name in pg_temp.k.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('a0000000-0000-0000-0000-00000000' || p)::uuid $$;
create function pg_temp.today() returns date language sql stable
as $$ select (now() at time zone 'Europe/Brussels')::date $$;
create temp table k (name text primary key, id uuid not null);
grant select, insert on k to authenticated;
create function pg_temp.keep(p_name text, p_id uuid) returns uuid language sql
as $$ insert into k (name, id) values (p_name, p_id) returning id $$;
create function pg_temp.k(p_name text) returns uuid language sql stable
as $$ select id from k where name = p_name $$;
-- As the current account: create_visit with the visit purpose as its name, days relative to today, no times.
create function pg_temp.cv(p_name text, p_type text, p_host text, p_start int, p_end int, p_people jsonb,
                           p_site text default 'd001') returns uuid language sql
as $$ select public.create_visit(pg_temp.id(p_site), pg_temp.id(p_type), pg_temp.id(p_host), p_name,
                                 pg_temp.today() + p_start, pg_temp.today() + p_end, p_people) $$;
create function pg_temp.add(p_visit text, p_person jsonb) returns uuid language sql
as $$ select public.add_visit_participant(pg_temp.k(p_visit), p_person) $$;
-- As postgres: the participants of a visit, sorted: names / participant company / visitor company / email / phone.
create function pg_temp.people(p_visit text) returns text language sql
as $$ select string_agg(vi.first_name || ' ' || vi.last_name || ' / ' || coalesce(p.company_name, '-') || ' / '
                        || coalesce(vi.company_name, '-') || ' / ' || coalesce(c.email, '-') || ' / '
                        || coalesce(c.phone, '-') || ' / ' || p.status, '; ' order by vi.first_name collate "C")
        from public.visit_participants p
        join public.visitors vi on vi.id = p.visitor_id
        left join public.visitor_contacts c on c.visitor_id = vi.id
       where p.visit_id = pg_temp.k(p_visit) $$;
create function pg_temp.part_of(p_visit text, p_first text) returns uuid language sql
as $$ select p.id from public.visit_participants p join public.visitors vi on vi.id = p.visitor_id
       where p.visit_id = pg_temp.k(p_visit) and vi.first_name = p_first $$;
create function pg_temp.cnt(p_sql text) returns int language plpgsql
as $$ declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $$;

-- Fixtures, as postgres
insert into public.clients (id, name) values (pg_temp.id('c001'), 'Client 100a'), (pg_temp.id('c002'), 'Client 100b');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d001'), pg_temp.id('c001'), 'Site 100a', 'Street 1', 'Europe/Brussels'),
  (pg_temp.id('d002'), pg_temp.id('c001'), 'Site 100b', 'Street 2', 'Europe/Brussels'),
  (pg_temp.id('d003'), pg_temp.id('c002'), 'Site 100c', 'Street 3', 'Europe/Brussels');
select tests.create_user(pg_temp.id('e00' || n), 'u100-' || n || '@test.invalid') from generate_series(1, 9) n;
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e001'), pg_temp.id('c001'), 'individual', 'Host 1', false),
  (pg_temp.id('e002'), pg_temp.id('c001'), 'individual', 'Host 2', false),
  (pg_temp.id('e003'), pg_temp.id('c001'), 'shared', 'Reception', false),
  (pg_temp.id('e004'), pg_temp.id('c001'), 'shared', 'Security', false),
  (pg_temp.id('e005'), pg_temp.id('c001'), 'individual', 'Responsible', false),
  (pg_temp.id('e006'), pg_temp.id('c001'), 'individual', 'Admin', true),
  (pg_temp.id('e007'), pg_temp.id('c001'), 'individual', 'HSE', false),
  (pg_temp.id('e008'), pg_temp.id('c002'), 'individual', 'Admin C2', true),
  (pg_temp.id('e009'), pg_temp.id('c001'), 'individual', 'Host B', false);
insert into public.site_members (user_id, site_id, client_id, is_host, is_responsible, is_hse) values
  (pg_temp.id('e001'), pg_temp.id('d001'), pg_temp.id('c001'), true, false, false),
  (pg_temp.id('e002'), pg_temp.id('d001'), pg_temp.id('c001'), true, false, false),
  (pg_temp.id('e005'), pg_temp.id('d001'), pg_temp.id('c001'), false, true, false),
  (pg_temp.id('e007'), pg_temp.id('d001'), pg_temp.id('c001'), false, false, true),
  (pg_temp.id('e009'), pg_temp.id('d002'), pg_temp.id('c001'), true, false, false);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d001'), 'reception', pg_temp.id('e003'), pg_temp.id('c001')),
  (pg_temp.id('d001'), 'security', pg_temp.id('e004'), pg_temp.id('c001'));
insert into public.visit_types (id, client_id, code, label, zone, requires_email, requires_phone, requires_company,
                                requires_vehicle_plate, is_active) values
  (pg_temp.id('1a01'), pg_temp.id('c001'), 'meet', 'Meeting', 'office', false, false, false, false, true),
  (pg_temp.id('1a02'), pg_temp.id('c001'), 'strict', 'Strict', 'office', true, true, true, true, true),
  (pg_temp.id('1a03'), pg_temp.id('c001'), 'old', 'Old', 'office', false, false, false, false, false),
  (pg_temp.id('1a04'), pg_temp.id('c001'), 'mail', 'Mail', 'office', true, false, false, false, true),
  (pg_temp.id('1b01'), pg_temp.id('c001'), 'deliv', 'Delivery', 'gate', false, false, false, false, true);
insert into public.visitors (id, client_id, first_name, last_name, company_name, preferred_language) values
  (pg_temp.id('aa01'), pg_temp.id('c001'), 'Ana', 'Example', 'Old Co', 'en'),
  (pg_temp.id('aa03'), pg_temp.id('c002'), 'Ana', 'Other', 'B Co', null),
  (pg_temp.id('aa04'), pg_temp.id('c001'), 'Bob', 'Sample', 'Bob Co', 'ro'),
  (pg_temp.id('aa05'), pg_temp.id('c001'), 'Cid', 'Nomail', null, null);
insert into public.visitor_contacts (visitor_id, client_id, email, phone) values
  (pg_temp.id('aa01'), pg_temp.id('c001'), 'ana@test.invalid', null),
  (pg_temp.id('aa03'), pg_temp.id('c002'), 'ana@test.invalid', null),
  (pg_temp.id('aa04'), pg_temp.id('c001'), 'bob@test.invalid', '+40 1');

-- The objects of the unit
select is(
  (select array_agg(n.nspname || '.' || p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text || ' '
                    || coalesce(array_to_string(p.proconfig, ','), '') order by n.nspname, p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('create_visit', 'add_visit_participant', 'visitor_autofill'))
       or (n.nspname = 'private' and p.proname in ('visitor_for_visit', 'visitor_autofill_match', 'required_missing',
                                                   'participant_required', 'visit_type_required',
                                                   'visit_start_and_type'))),
  array['private.participant_required v true search_path=""', 'private.required_missing s true search_path=""',
        'private.visit_start_and_type v true search_path=""', 'private.visit_type_required v true search_path=""',
        'private.visitor_autofill_match s true search_path=""', 'private.visitor_for_visit v true search_path=""',
        'public.add_visit_participant v false search_path=""', 'public.create_visit v false search_path=""',
        'public.visitor_autofill s false search_path=""'],
  'the RPCs are SECURITY INVOKER and the private functions SECURITY DEFINER, all with an empty search_path'
);
select is(
  (select jsonb_object_agg(f, (select coalesce(jsonb_agg(r order by r), '[]'::jsonb)
                                 from unnest(array['anon', 'authenticated', 'service_role']) as r
                                where has_function_privilege(r, f, 'EXECUTE')))
     from unnest(array['public.create_visit(uuid, uuid, uuid, text, date, date, jsonb, time, time)',
                       'public.add_visit_participant(uuid, jsonb)', 'public.visitor_autofill(text)',
                       'private.visitor_for_visit(uuid, jsonb)', 'private.visitor_autofill_match(text)',
                       'private.required_missing(uuid, uuid, text, text)', 'private.participant_required()',
                       'private.visit_type_required()', 'private.visit_start_and_type()']) as f),
  '{"public.create_visit(uuid, uuid, uuid, text, date, date, jsonb, time, time)": ["authenticated"],
    "public.add_visit_participant(uuid, jsonb)": ["authenticated"],
    "public.visitor_autofill(text)": ["authenticated"],
    "private.visitor_for_visit(uuid, jsonb)": ["authenticated"],
    "private.visitor_autofill_match(text)": ["authenticated"],
    "private.required_missing(uuid, uuid, text, text)": [],
    "private.participant_required()": [],
    "private.visit_type_required()": [],
    "private.visit_start_and_type()": []}'::jsonb,
  'only authenticated executes the three RPCs and the two functions they call; no API role executes the others'
);
select is(
  (select array_agg(t.tgname || ' ' || t.tgrelid::regclass::text order by t.tgname)
     from pg_catalog.pg_trigger t
    where t.tgname in ('visit_participants_required', 'visits_type_required', 'visits_start_and_type')),
  array['visit_participants_required visit_participants', 'visits_start_and_type visits',
        'visits_type_required visits'],
  'the three triggers of the unit are on their tables'
);
select is(
  (select c.contype::text || ' ' || (select string_agg(a.attname::text, ' ' order by a.attname) from pg_catalog.pg_attribute a
                                where a.attrelid = c.conrelid and a.attnum = any (c.conkey))
     from pg_catalog.pg_constraint c
    where c.conname = 'visitors_names_not_blank' and c.conrelid = 'public.visitors'::regclass),
  'c first_name last_name',
  'visitors_names_not_blank is a CHECK on both names (Z4)'
);

-- create_visit: the lookup-or-create (Y5, Y6, Z3)
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok(
  $$ select pg_temp.keep('v1', pg_temp.cv('v1', '1a01', 'e001', 1, 2,
       '[{"email": " ANA@Test.invalid ", "first_name": "Wrong", "last_name": "Name", "company_name": " New Co ",
          "phone": " +32 1 "},
         {"first_name": "Cara", "last_name": "New"}]')) $$,
  'a host creates a visit with two participants'
);
select tests.clear_auth();
select is(pg_temp.people('v1'),
  'Ana Example / New Co / New Co / ana@test.invalid / +32 1 / expected; Cara New / - / - / - / - / expected',
  'Ana is found by her trimmed, lower-cased email: names and email kept, company taken, phone filled; Cara is new');
select is(
  (select count(*) || ' ' || (select company_name from public.visitors where id = pg_temp.id('aa03'))
     from public.visitor_contacts where client_id = pg_temp.id('c001') and email_normalized = 'ana@test.invalid'),
  '1 B Co', 'the match stays within the client: one Ana in c001, and the Ana of c002 is untouched');
select is(
  (select (created_by, host_user_id, site_id, start_date, expected_end_date)::text from public.visits
    where id = pg_temp.k('v1')),
  (pg_temp.id('e001'), pg_temp.id('e001'), pg_temp.id('d001'), pg_temp.today() + 1, pg_temp.today() + 2)::text,
  'create_visit returns the id of the visit it made, created by the caller');
select is(
  (select actor_user_id::text || ' ' || actor_kind from public.audit_log
    where entity_table = 'visitors' and action = 'insert'
      and entity_id = (select vi.id::text from public.visitors vi where vi.first_name = 'Cara')),
  pg_temp.id('e001')::text || ' client_user', 'the audit log records the new visitor with the caller as actor');
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok(
  $$ select pg_temp.keep('v2', pg_temp.cv('v2', '1a01', 'e001', 1, 1,
       '[{"email": "ana@test.invalid", "company_name": "", "phone": "+99"}]')) $$,
  'a second visit for Ana, with an empty company and another phone');
select lives_ok($$ select pg_temp.add('v2', '{"email": "bob@test.invalid", "first_name": "Robert"}') $$,
  'Bob, a visitor of the client who has never been to this site, is added by his email');
select tests.clear_auth();
select is(pg_temp.people('v2'),
  'Ana Example / - / New Co / ana@test.invalid / +32 1 / expected; Bob Sample / - / Bob Co / bob@test.invalid / +40 1 / expected',
  'an empty company leaves the visitor company, a stored phone stays, Bob keeps his record (Z3, Y6)');

-- The participants (Z2) and their shape
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.cv('bad1', '1a01', 'e001', 1, 1, '[]') $$, '22023', null,
  'a visit is not created without participants');
select throws_ok(
  $$ select pg_temp.cv('bad2', '1a01', 'e001', 1, 1,
       (select jsonb_agg(jsonb_build_object('first_name', 'P' || n, 'last_name', 'L')) from generate_series(1, 21) n)) $$,
  '22023', null, 'a visit is not created with 21 participants');
select lives_ok(
  $$ select pg_temp.cv('v20', '1a01', 'e001', 1, 1,
       (select jsonb_agg(jsonb_build_object('first_name', 'P' || n, 'last_name', 'L')) from generate_series(1, 20) n)) $$,
  'a visit is created with 20 participants');
select throws_ok($$ select pg_temp.cv('bad3', '1a01', 'e001', 1, 1, '{"first_name": "A", "last_name": "B"}') $$,
  '22023', null, 'the participants are an array');
select throws_ok($$ select pg_temp.cv('bad4', '1a01', 'e001', 1, 1, '["ana@test.invalid"]') $$, '22023', null,
  'a participant is an object');
select throws_ok(
  $$ select pg_temp.cv('bad5', '1a01', 'e001', 1, 1, '[{"first_name": "A", "last_name": "B", "language": "en"}]') $$,
  '22023', null, 'a participant has no other key (no language in step 6a)');
select throws_ok(
  $$ select pg_temp.cv('bad6', '1a01', 'e001', 1, 1, '[{"first_name": "A", "last_name": "B", "phone": 123}]') $$,
  '22023', null, 'the values of a participant are strings or null');
select throws_ok($$ select pg_temp.cv('bad7', '1a01', 'e001', 1, 1, '[{"first_name": "Dan", "last_name": "  "}]') $$,
  '23514', null, 'a new visitor needs both names, not blank (Z4)');
select throws_ok(
  $$ select pg_temp.cv('bad8', '1a01', 'e001', 1, 1,
       '[{"email": "x1@test.invalid", "first_name": "X", "last_name": "One", "company_name": "X Co"},
         {"email": " X1@test.invalid", "first_name": "X", "last_name": "Two"}]') $$,
  '23505', null, 'the same email twice in one visit is refused');
select tests.clear_auth();
select throws_ok($$ update public.visitors set first_name = ' ' where id = pg_temp.id('aa01') $$, '23514', null,
  'the names of a visitor cannot become blank, even by direct SQL (Z4)');

-- Who calls the RPCs (Z1; reception from step 6c, AA4 and AA5, in 0120)
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select pg_temp.cv('bad9', '1b01', 'e001', 0, 0, '[{"first_name": "R", "last_name": "C"}]') $$,
  '42501', null, 'reception cannot use create_visit for a gate visit until step 6d (AA4)');
select tests.authenticate_as(pg_temp.id('e004'));
select throws_ok($$ select pg_temp.cv('bad10', '1b01', 'e001', 0, 0, '[{"first_name": "S", "last_name": "C"}]') $$,
  '42501', null, 'security cannot use create_visit in step 6a');
select tests.authenticate_as(pg_temp.id('e007'));
select throws_ok($$ select pg_temp.cv('bad11', '1a01', 'e001', 1, 1, '[{"first_name": "H", "last_name": "C"}]') $$,
  '42501', null, 'an HSE-only account cannot create a visit');
select tests.authenticate_as(pg_temp.id('e005'));
select throws_ok($$ select pg_temp.cv('bad12', '1b01', 'e001', 0, 0, '[{"first_name": "G", "last_name": "C"}]') $$,
  '42501', null, 'a site-responsible cannot use create_visit for a gate visit (Z1, office only)');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.cv('bad13', '1a01', 'e002', 1, 1, '[{"first_name": "O", "last_name": "C"}]') $$,
  '42501', null, 'a host cannot create a visit for another host');
select tests.clear_auth();
select is(
  (select count(*)::int from public.visits where purpose like 'bad%')
  + (select count(*)::int from public.visitor_contacts where email_normalized = 'x1@test.invalid')
  + (select count(*)::int from public.visitors where first_name in ('Dan', 'R', 'S', 'H', 'G', 'O', 'P21')),
  0, 'a refused call leaves no visit and no visitor behind');
select tests.authenticate_as(pg_temp.id('e006'));
select lives_ok(
  $$ select pg_temp.keep('v3', pg_temp.cv('v3', '1a01', 'e002', 3, 3, '[{"first_name": "Ida", "last_name": "Admin"}]')) $$,
  'a client-admin creates a visit for a host of a site');
select tests.authenticate_as(pg_temp.id('e005'));
select lives_ok(
  $$ select pg_temp.keep('v4', pg_temp.cv('v4', '1a01', 'e001', 3, 4, '[{"first_name": "Jon", "last_name": "Resp"}]')) $$,
  'a site-responsible creates a visit for a host of the site');
select tests.clear_auth();
select is(
  (select string_agg(right(created_by::text, 4) || '>' || right(host_user_id::text, 4), ' ' order by purpose)
     from public.visits where id in (pg_temp.k('v3'), pg_temp.k('v4'))),
  'e006>e002 e005>e001', 'the creator and the host of both visits');

-- The times are optional, both or neither (Y10)
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok(
  $$ select pg_temp.keep('v7', public.create_visit(pg_temp.id('d001'), pg_temp.id('1a01'), pg_temp.id('e001'), 'v7',
       pg_temp.today() + 1, pg_temp.today() + 1, '[{"first_name": "Tim", "last_name": "Slot"}]', '09:00', '10:30')) $$,
  'create_visit takes the two times');
select is((select expected_start_time || '-' || expected_end_time from public.visits where id = pg_temp.k('v7')),
  '09:00:00-10:30:00', 'the two times are saved');
select throws_ok(
  $$ select public.create_visit(pg_temp.id('d001'), pg_temp.id('1a01'), pg_temp.id('e001'), 'bad19', pg_temp.today() + 1,
       pg_temp.today() + 1, '[{"first_name": "Una", "last_name": "Time"}]', '09:00') $$,
  '23514', null, 'one time without the other is refused');

-- add_visit_participant (Y5, Z1)
select lives_ok(
  $$ select pg_temp.keep('p1', pg_temp.add('v1', '{"first_name": "Dora", "last_name": "Late", "company_name": "D Co",
                                                  "vehicle_plate": " B 12 XYZ "}')) $$,
  'the host adds a participant to his visit');
select tests.clear_auth();
select is(
  (select (visit_id, status, company_name, vehicle_plate)::text from public.visit_participants where id = pg_temp.k('p1')),
  (pg_temp.k('v1'), 'expected', 'D Co', 'B 12 XYZ')::text,
  'add_visit_participant returns the id of the participant it made, with trimmed fields');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.add('v1', '{"first_name": "Ed", "last_name": "X"}') $$, '42501', null,
  'another host cannot add a participant');
select tests.authenticate_as(pg_temp.id('e006'));
select throws_ok($$ select pg_temp.add('v1', '{"first_name": "Ed", "last_name": "X"}') $$, '42501', null,
  'a client-admin cannot add a participant to a visit he did not create');
select tests.authenticate_as(pg_temp.id('e008'));
select throws_ok($$ select pg_temp.add('v1', '{"first_name": "Ed", "last_name": "X"}') $$, '42501', null,
  'the client-admin of another client cannot add a participant');
select tests.authenticate_as(pg_temp.id('e004'));
select throws_ok($$ select pg_temp.add('v1', '{"first_name": "Ed", "last_name": "X"}') $$, '42501', null,
  'security cannot add a participant to an office visit (AA4)');
select tests.authenticate_as(pg_temp.id('e005'));
select lives_ok($$ select pg_temp.add('v1', '{"email": "gus@test.invalid", "first_name": "Gus", "last_name": "Resp"}') $$,
  'a site-responsible adds a participant to a visit of the site');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.add('v1', '{"email": "ana@test.invalid"}') $$, '23505', null,
  'a visitor who already takes part in the visit is refused');
select is(pg_temp.cnt($$ update public.visit_participants set status = 'cancelled'
                          where id = pg_temp.part_of('v2', 'Ana') $$), 1, 'the host cancels Ana in v2');
select throws_ok($$ select pg_temp.add('v2', '{"email": "ana@test.invalid"}') $$, '23505', null,
  'a cancelled participant cannot come back to the same visit (Y11)');
select is(pg_temp.cnt($$ update public.visits set cancelled_at = now() where id = pg_temp.k('v2') $$), 1,
  'the host cancels v2');
select throws_ok($$ select pg_temp.add('v2', '{"first_name": "Ed", "last_name": "X"}') $$, '23514', null,
  'a cancelled visit takes no participant');

-- visitor_autofill (Y7)
select results_eq($$ select * from public.visitor_autofill(' BOB@test.invalid') $$,
  $$ values ('Bob', 'Sample', 'Bob Co', '+40 1', 'ro') $$, 'a host gets the five fields of a visitor of the client');
select is_empty($$ select * from public.visitor_autofill('nobody@test.invalid') $$, 'no match gives no row');
select is_empty($$ select * from public.visitor_autofill(null) $$, 'no email gives no row');
select tests.authenticate_as(pg_temp.id('e005'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Example', 'New Co', '+32 1', 'en') $$, 'a site-responsible gets them');
select tests.authenticate_as(pg_temp.id('e006'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Example', 'New Co', '+32 1', 'en') $$, 'a client-admin gets them');
select tests.authenticate_as(pg_temp.id('e008'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Other', 'B Co', null::text, null::text) $$, 'the autofill stays within the caller''s client');
select tests.authenticate_as(pg_temp.id('e003'));
select results_eq($$ select * from public.visitor_autofill('ana@test.invalid') $$,
  $$ values ('Ana', 'Example', 'New Co', null::text, 'en') $$, 'reception gets them without the phone (step 6c, AA5)');
select tests.authenticate_as(pg_temp.id('e004'));
select throws_ok($$ select * from public.visitor_autofill('ana@test.invalid') $$, '42501', null,
  'security never uses the autofill');
select tests.authenticate_as(pg_temp.id('e007'));
select throws_ok($$ select * from public.visitor_autofill('ana@test.invalid') $$, '42501', null,
  'an HSE-only account cannot use the autofill');

-- The requires_* flags (Y8)
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.cv('bad14', '1a02', 'e001', 1, 1, '[{"first_name": "Eli", "last_name": "Strict"}]') $$,
  '23514', 'the visit type requires: email, phone, company, vehicle_plate', 'a participant lacks all four fields');
select throws_ok(
  $$ select pg_temp.cv('bad15', '1a02', 'e001', 1, 1,
       '[{"email": "eli@test.invalid", "first_name": "Eli", "last_name": "Strict", "company_name": "E Co",
          "vehicle_plate": "E-1"}]') $$,
  '23514', 'the visit type requires: phone', 'a participant lacks the phone');
select lives_ok(
  $$ select pg_temp.keep('v5', pg_temp.cv('v5', '1a02', 'e001', 1, 1,
       '[{"email": "eli@test.invalid", "first_name": "Eli", "last_name": "Strict", "company_name": "E Co",
          "phone": "+1", "vehicle_plate": "E-1"}]')) $$,
  'a participant with every required field');
select lives_ok($$ select pg_temp.add('v5', '{"email": "bob@test.invalid", "company_name": "Bob Co", "vehicle_plate": "B-1"}') $$,
  'a matched visitor brings his stored email and phone');
select throws_ok(
  $$ insert into public.visit_participants (client_id, site_id, visit_id, visitor_id, company_name, vehicle_plate)
     values (pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.k('v5'), pg_temp.id('aa05'), 'C Co', 'C-1') $$,
  '23514', 'the visit type requires: email, phone', 'the direct insert of a participant is checked too');
select throws_ok($$ update public.visit_participants set company_name = '  ' where id = pg_temp.part_of('v5', 'Eli') $$,
  '23514', 'the visit type requires: company', 'an update cannot empty a required company');
select throws_ok($$ update public.visit_participants set vehicle_plate = null where id = pg_temp.part_of('v5', 'Eli') $$,
  '23514', 'the visit type requires: vehicle_plate', 'an update cannot empty a required vehicle plate');
select is(pg_temp.cnt($$ update public.visit_participants set vehicle_plate = 'E-2'
                          where id = pg_temp.part_of('v5', 'Eli') $$), 1, 'a required field can change');
select throws_ok($$ update public.visits set visit_type_id = pg_temp.id('1a04') where id = pg_temp.k('v1') $$,
  '23514', 'an expected participant lacks a field the new visit type requires',
  'the type of a visit cannot change to one its expected participants do not suit');
select is(pg_temp.cnt($$ update public.visit_participants set status = 'cancelled'
                          where id in (pg_temp.part_of('v1', 'Cara'), pg_temp.part_of('v1', 'Dora')) $$), 2,
  'the host cancels the two participants without an email');
select is(pg_temp.cnt($$ update public.visits set visit_type_id = pg_temp.id('1a04') where id = pg_temp.k('v1') $$), 1,
  'then the type changes: only the expected participants are checked');

-- A flag switched on later (Z5)
select lives_ok($$ select pg_temp.keep('v6', pg_temp.cv('v6', '1a01', 'e001', 1, 1, '[{"first_name": "Fay", "last_name": "Early"}]')) $$,
  'a participant without a company on a type that does not require one');
select tests.authenticate_as(pg_temp.id('e006'));
select is(pg_temp.cnt($$ update public.visit_types set requires_company = true where id = pg_temp.id('1a01') $$), 1,
  'the client-admin switches requires_company on later');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cnt($$ update public.visit_participants set vehicle_plate = 'F-1', company_name = null
                          where id = pg_temp.part_of('v6', 'Fay') $$), 1,
  'the earlier participant stays valid and keeps its empty company');
select throws_ok($$ select pg_temp.add('v6', '{"first_name": "Gil", "last_name": "Later"}') $$,
  '23514', 'the visit type requires: company', 'a new participant needs the company');

-- The start date (Y9) and inactive visit types (Z6)
select throws_ok($$ select pg_temp.cv('bad16', '1a01', 'e001', -1, 1, '[{"first_name": "Old", "last_name": "Day", "company_name": "O"}]') $$,
  '23514', 'a visit cannot start before today at its site', 'create_visit refuses a start date before today');
select throws_ok(
  $$ insert into public.visits (client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                                created_by)
     values (pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id('1a01'), pg_temp.id('e001'), 'bad17',
             pg_temp.today() - 1, pg_temp.today(), pg_temp.id('e001')) $$,
  '23514', 'a visit cannot start before today at its site', 'a direct insert is refused too');
select throws_ok($$ update public.visits set start_date = pg_temp.today() - 1 where id = pg_temp.k('v6') $$,
  '23514', 'a visit cannot start before today at its site', 'the start date cannot move before today');
select is(pg_temp.cnt($$ update public.visits set start_date = pg_temp.today() where id = pg_temp.k('v6') $$), 1,
  'the start date can move to today');
select tests.clear_auth();
alter table public.visits disable trigger visits_start_and_type;
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           created_by)
values (pg_temp.id('b001'), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id('1a01'), pg_temp.id('e001'), 'started',
        pg_temp.today() - 1, pg_temp.today(), pg_temp.id('e001'));
alter table public.visits enable trigger visits_start_and_type;
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'started, extended', expected_end_date = pg_temp.today() + 1
                          where id = pg_temp.id('b001') $$), 1,
  'a visit that started yesterday can still be edited and extended');
select throws_ok($$ select pg_temp.cv('bad18', '1a03', 'e001', 1, 1, '[{"first_name": "In", "last_name": "Active"}]') $$,
  '23514', 'an inactive visit type cannot be used', 'create_visit refuses an inactive visit type');
select throws_ok($$ update public.visits set visit_type_id = pg_temp.id('1a03') where id = pg_temp.k('v4') $$,
  '23514', 'an inactive visit type cannot be used', 'the type of a visit cannot change to an inactive one');
select tests.authenticate_as(pg_temp.id('e006'));
select is(pg_temp.cnt($$ update public.visit_types set is_active = false where id = pg_temp.id('1a04') $$), 1,
  'the client-admin deactivates the type of v1');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'v1 again' where id = pg_temp.k('v1') $$), 1,
  'a visit keeps its type once inactive and can still be edited');

select * from finish();
rollback;
