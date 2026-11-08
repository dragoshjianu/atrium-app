-- Unit 11 arrival_writes: the client's privacy notice (J1 to J3), the version a visitor accepted (J2), the acceptance
-- at reception (J6), the privacy gate of the arrivals (J4, J5), notify_host (J7) and the identity document at
-- check-in (J11). Test accounts use the prefix b0000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(81);

-- Short ids: c = clients, d = sites, e = accounts, 1 = visit types, aa = visitors, b = visits, f = participants,
-- 3 = identity documents. Accounts: e001 host H1, e002 reception, e003 security, e004 site-responsible (all at d001),
-- e005 client-admin, e006 reception of d002, e007 client-admin of c002.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('b0000000-0000-0000-0000-00000000' || p)::uuid $$;
create function pg_temp.today() returns date language sql stable
as $$ select (now() at time zone 'Europe/Brussels')::date $$;
-- Writes as the current account.
create function pg_temp.pub(p_client text, p_body text, p_by text) returns int language sql
as $$ insert into public.visitor_privacy_notices (client_id, body, created_by)
      values (pg_temp.id(p_client), p_body, pg_temp.id(p_by)) returning version $$;
create function pg_temp.acc(p_part text, p_version int) returns void language sql
as $$ select public.accept_privacy_notice(pg_temp.id(p_part), p_version) $$;
create function pg_temp.nh(p_parts text[]) returns int language sql
as $$ select count(*)::int from public.notify_host(array(select pg_temp.id(x) from unnest(p_parts) as x)) $$;
create function pg_temp.arrive(p_part text) returns void language sql
as $$ insert into public.visit_arrivals (client_id, site_id, participant_id, arrival_date)
      values (pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(p_part), pg_temp.today()) $$;
create function pg_temp.st(p_part text, p_status text) returns int language plpgsql
as $$ declare n int; begin
  update public.visit_arrivals set status = p_status
   where participant_id = pg_temp.id(p_part) and arrival_date = pg_temp.today();
  get diagnostics n = row_count; return n; end $$;
create function pg_temp.cancel(p_part text) returns int language plpgsql
as $$ declare n int; begin
  update public.visit_participants set status = 'cancelled' where id = pg_temp.id(p_part);
  get diagnostics n = row_count; return n; end $$;
-- As postgres: the status of today's arrival of a participant, the version and channel a visitor accepted, and the
-- waiting period of an arrival moved into the past (now() is fixed inside the transaction).
create function pg_temp.arr(p_part text) returns text language sql stable
as $$ select coalesce((select a.status from public.visit_arrivals a
                        where a.participant_id = pg_temp.id(p_part) and a.arrival_date = pg_temp.today()), 'none') $$;
create function pg_temp.consent(p_visitor text) returns text language sql stable
as $$ select coalesce(gdpr_consent_version::text, '-') || ' ' || coalesce(gdpr_accepted_via, '-')
       from public.visitors where id = pg_temp.id(p_visitor) $$;
create function pg_temp.backdate(p_part text) returns void language plpgsql
as $$ begin
  alter table public.visit_arrivals disable trigger visit_arrivals_update_guard;
  update public.visit_arrivals set wait_expires_at = now() - interval '1 minute'
   where participant_id = pg_temp.id(p_part) and arrival_date = pg_temp.today();
  alter table public.visit_arrivals enable trigger visit_arrivals_update_guard; end $$;
-- What the current account reads of the notices of the two test clients.
create function pg_temp.notices() returns text language sql stable
as $$ select coalesce(string_agg(right(client_id::text, 4) || ':' || version, ' ' order by client_id, version), '')
        from public.visitor_privacy_notices where client_id in (pg_temp.id('c001'), pg_temp.id('c002')) $$;

-- Fixtures, as postgres
insert into public.clients (id, name) values (pg_temp.id('c001'), 'Client 110a'), (pg_temp.id('c002'), 'Client 110b');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d001'), pg_temp.id('c001'), 'Site 110a', 'Street 1', 'Europe/Brussels'),
  (pg_temp.id('d002'), pg_temp.id('c001'), 'Site 110b', 'Street 2', 'Europe/Brussels'),
  (pg_temp.id('d003'), pg_temp.id('c002'), 'Site 110c', 'Street 3', 'Europe/Brussels');
select tests.create_user(pg_temp.id('e00' || n), 'u110-' || n || '@test.invalid') from generate_series(1, 7) n;
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e001'), pg_temp.id('c001'), 'individual', 'Host 1', false),
  (pg_temp.id('e002'), pg_temp.id('c001'), 'shared', 'Reception', false),
  (pg_temp.id('e003'), pg_temp.id('c001'), 'shared', 'Security', false),
  (pg_temp.id('e004'), pg_temp.id('c001'), 'individual', 'Responsible', false),
  (pg_temp.id('e005'), pg_temp.id('c001'), 'individual', 'Admin', true),
  (pg_temp.id('e006'), pg_temp.id('c001'), 'shared', 'Reception B', false),
  (pg_temp.id('e007'), pg_temp.id('c002'), 'individual', 'Admin C2', true);
insert into public.site_members (user_id, site_id, client_id, is_host, is_responsible) values
  (pg_temp.id('e001'), pg_temp.id('d001'), pg_temp.id('c001'), true, false),
  (pg_temp.id('e004'), pg_temp.id('d001'), pg_temp.id('c001'), false, true);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d001'), 'reception', pg_temp.id('e002'), pg_temp.id('c001')),
  (pg_temp.id('d001'), 'security', pg_temp.id('e003'), pg_temp.id('c001')),
  (pg_temp.id('d002'), 'reception', pg_temp.id('e006'), pg_temp.id('c001'));
insert into public.visit_types (id, client_id, code, label, zone, requires_identity_document) values
  (pg_temp.id('1a01'), pg_temp.id('c001'), 'meet', 'Meeting', 'office', false),
  (pg_temp.id('1a02'), pg_temp.id('c001'), 'idoc', 'With a document', 'office', true);
insert into public.visitors (id, client_id, first_name, last_name)
select pg_temp.id('aa0' || n), pg_temp.id('c001'), 'First ' || n, 'Last ' || n from generate_series(1, 8) n;
insert into public.visitors (id, client_id, first_name, last_name)
values (pg_temp.id('aa09'), pg_temp.id('c002'), 'Other', 'Client');
insert into public.visitor_identity_documents (id, client_id, visitor_id, type, number_hmac, hmac_key_version,
                                               last_entered_at) values
  (pg_temp.id('3001'), pg_temp.id('c001'), pg_temp.id('aa06'), 'passport', decode(repeat('b6', 32), 'hex'), 1, now()),
  (pg_temp.id('3002'), pg_temp.id('c001'), pg_temp.id('aa07'), 'passport', decode(repeat('b7', 32), 'hex'), 1,
   now() - interval '1 day'),
  (pg_temp.id('3003'), pg_temp.id('c001'), pg_temp.id('aa08'), 'passport', null, null, now());
-- Host H1 creates the visits: b001 today and tomorrow (f001 to f003), b002 today (f004), b003 today with a type that
-- requires a document (f006 to f008), b004 in three days (f005).
select tests.authenticate_as(pg_temp.id('e001'));
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           created_by)
select pg_temp.id(v), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(t), pg_temp.id('e001'), 'purpose ' || v,
       pg_temp.today() + s, pg_temp.today() + e, pg_temp.id('e001')
  from (values ('b001', '1a01', 0, 1), ('b002', '1a01', 0, 0), ('b003', '1a02', 0, 0), ('b004', '1a01', 3, 3))
       as x (v, t, s, e);
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id)
select pg_temp.id(p), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(v), pg_temp.id(a)
  from (values ('f001', 'b001', 'aa01'), ('f002', 'b001', 'aa02'), ('f003', 'b001', 'aa03'), ('f004', 'b002', 'aa04'),
               ('f005', 'b004', 'aa05'), ('f006', 'b003', 'aa06'), ('f007', 'b003', 'aa07'), ('f008', 'b003', 'aa08'))
       as x (p, v, a);
select tests.clear_auth();

-- The objects of the unit
select is(
  (select array_agg(n.nspname || '.' || p.proname || ' ' || p.provolatile::text || ' ' || p.prosecdef::text || ' '
                    || coalesce(array_to_string(p.proconfig, ','), '') order by n.nspname, p.proname)
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('accept_privacy_notice', 'notify_host'))
       or (n.nspname = 'private' and p.proname in ('privacy_notice_version', 'privacy_notice_number',
                                                   'arrival_privacy_gate', 'arrival_identity_gate',
                                                   'record_privacy_acceptance'))),
  array['private.arrival_identity_gate v true search_path=""', 'private.arrival_privacy_gate v true search_path=""',
        'private.privacy_notice_number v true search_path=""', 'private.privacy_notice_version s true search_path=""',
        'private.record_privacy_acceptance v true search_path=""',
        'public.accept_privacy_notice v false search_path=""', 'public.notify_host v false search_path=""'],
  'the RPCs are SECURITY INVOKER and the private functions SECURITY DEFINER, all with an empty search_path'
);
select is(
  (select jsonb_object_agg(f, (select coalesce(jsonb_agg(r order by r), '[]'::jsonb)
                                 from unnest(array['anon', 'authenticated', 'service_role']) as r
                                where has_function_privilege(r, f, 'EXECUTE')))
     from unnest(array['public.accept_privacy_notice(uuid, integer)', 'public.notify_host(uuid[])',
                       'private.record_privacy_acceptance(uuid, integer)', 'private.privacy_notice_version(uuid)',
                       'private.privacy_notice_number()', 'private.arrival_privacy_gate()',
                       'private.arrival_identity_gate()']) as f),
  '{"public.accept_privacy_notice(uuid, integer)": ["authenticated"], "public.notify_host(uuid[])": ["authenticated"],
    "private.record_privacy_acceptance(uuid, integer)": ["authenticated"],
    "private.privacy_notice_version(uuid)": [], "private.privacy_notice_number()": [],
    "private.arrival_privacy_gate()": [], "private.arrival_identity_gate()": []}'::jsonb,
  'only authenticated executes the two RPCs and the function the acceptance calls; no API role executes the others'
);
select is(
  (select jsonb_object_agg(r, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                 from unnest(array['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE',
                                                   'UPDATE']) as p
                                where has_table_privilege(r, 'public.visitor_privacy_notices', p)
                                   or (p in ('INSERT', 'REFERENCES', 'SELECT', 'UPDATE')
                                       and has_any_column_privilege(r, 'public.visitor_privacy_notices', p))))
     from unnest(array['anon', 'authenticated', 'service_role']) as r),
  '{"anon": [], "authenticated": ["INSERT", "SELECT"], "service_role": []}'::jsonb,
  'authenticated reads and inserts notices, with no update and no delete; anon and service_role get nothing'
);
select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_catalog.pg_attribute a
    where a.attrelid = 'public.visitor_privacy_notices'::regclass and a.attnum > 0 and not a.attisdropped
      and has_column_privilege('authenticated', a.attrelid, a.attnum, 'INSERT')),
  array['body', 'client_id', 'created_by'],
  'a caller gives the client, the text and its author; the database numbers the version'
);
select is(
  (select array_agg(p.polname::text || ' ' || p.polcmd::text order by p.polname)
     from pg_catalog.pg_policy p where p.polrelid = 'public.visitor_privacy_notices'::regclass),
  array['visitor_privacy_notices_insert a', 'visitor_privacy_notices_select r'],
  'the notices have a read and an insert policy only'
);
select is(
  (select array_agg(t.tgname::text order by t.tgname collate "C")
     from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.visit_arrivals'::regclass and not t.tgisinternal
      and (t.tgtype & 2) = 2 and (t.tgtype & 16) = 16),
  array['visit_arrivals_ownership_immutable', 'visit_arrivals_update_guard', 'visit_arrivals_update_identity_gate',
        'visit_arrivals_update_privacy_gate', 'visit_arrivals_updated_at'],
  'the two gates are before-update triggers that fire after the unit 6 guard (name order)'
);
select is(
  (select array_agg(t.tgname::text order by t.tgname)
     from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.visitor_privacy_notices'::regclass and not t.tgisinternal),
  array['visitor_privacy_notices_audit', 'visitor_privacy_notices_number'],
  'the notices are numbered and audited by their triggers'
);
select is(
  (select format_type(a.atttypid, a.atttypmod) || ' ' || c.confrelid::regclass::text || ' '
          || (select string_agg(b.attname::text, ',' order by k.n)
                from unnest(c.conkey) with ordinality as k (attnum, n)
                join pg_catalog.pg_attribute b on b.attrelid = c.conrelid and b.attnum = k.attnum)
     from pg_catalog.pg_constraint c
     join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attname = 'gdpr_consent_version'
    where c.conname = 'visitors_gdpr_notice_fkey' and c.conrelid = 'public.visitors'::regclass),
  'integer visitor_privacy_notices client_id,gdpr_consent_version',
  'the version a visitor accepted is an integer with a foreign key to the notices of its client'
);

-- J4: before the client has a notice, no arrival goes to the host and nothing can be accepted
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '23514', 'the client has no privacy notice',
  'a client without a notice sends no arrival to the host');
select throws_ok($$ select pg_temp.acc('f001', 1) $$, '23514', 'the notice accepted is not the current version',
  'without a notice there is nothing to accept');
select tests.clear_auth();
select is(pg_temp.arr('f001'), 'none', 'the failed call left no arrival');

-- J1, J3: client-admins publish versions, numbered per client; nothing is updated or deleted
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.pub('c001', 'By a host', 'e001') $$, '42501', null, 'a host cannot publish a notice');
select tests.authenticate_as(pg_temp.id('e005'));
select throws_ok($$ select pg_temp.pub('c001', 'For someone else', 'e001') $$, '42501', null,
  'a client-admin publishes only as himself');
select throws_ok(
  $$ insert into public.visitor_privacy_notices (client_id, version, body, created_by)
     values (pg_temp.id('c001'), 7, 'Version seven', pg_temp.id('e005')) $$,
  '42501', null, 'a caller cannot choose the version (column grant)');
select throws_ok($$ select pg_temp.pub('c001', '   ', 'e005') $$, '23514', null, 'a notice is not blank');
select throws_ok($$ select pg_temp.pub('c001', repeat('x', 20001), 'e005') $$, '23514', null,
  'a notice has at most 20000 characters');
select is(pg_temp.pub('c001', 'Notice one', 'e005'), 1, 'a client-admin publishes version 1');
select throws_ok($$ select pg_temp.pub('c001', 'Notice one', 'e005') $$, '23514',
  'the notice is the same as the current version', 'a text equal to the current version is refused');
select is(pg_temp.pub('c001', 'Notice two', 'e005'), 2, 'a new text is the next version');
select throws_ok($$ update public.visitor_privacy_notices set body = 'Changed' where client_id = pg_temp.id('c001') $$,
  '42501', null, 'a notice is never updated');
select throws_ok($$ delete from public.visitor_privacy_notices where client_id = pg_temp.id('c001') $$,
  '42501', null, 'a notice is never deleted');
select tests.authenticate_as(pg_temp.id('e007'));
select throws_ok($$ select pg_temp.pub('c001', 'Not mine', 'e007') $$, '42501', null,
  'a client-admin cannot publish for another client');
select is(pg_temp.pub('c002', 'Notice one', 'e007'), 1, 'versions are numbered per client');
select is(pg_temp.notices(), 'c002:1', 'a client-admin reads the notices of his client only');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.notices(), 'c001:1 c001:2', 'reception reads the notices of its client');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.notices(), 'c001:1 c001:2', 'every account of the client reads its notices');
select tests.clear_auth();
select is(
  (select created_by::text || ' ' || (created_at = now())::text from public.visitor_privacy_notices
    where client_id = pg_temp.id('c001') and version = 2),
  pg_temp.id('e005')::text || ' true', 'a version records its author and its time');
select results_eq(
  $$ select actor_user_id, (select jsonb_agg(k order by k) from jsonb_object_keys(changes -> 'values') as k),
            (select jsonb_agg(m order by m) from jsonb_array_elements_text(changes -> 'masked') as m)
       from public.audit_log where entity_table = 'visitor_privacy_notices' and action = 'insert'
        and client_id = pg_temp.id('c002') $$,
  $$ values (pg_temp.id('e007'), '["client_id", "created_at", "created_by", "version"]'::jsonb, '["body"]'::jsonb) $$,
  'a publication is audited, with the text masked'
);

-- J2: a visitor accepts a version of the notice of its own client
select throws_ok(
  $$ update public.visitors set gdpr_consent_version = 3, gdpr_consent_at = now(), gdpr_accepted_via = 'agent'
      where id = pg_temp.id('aa01') $$,
  '23503', null, 'a visitor cannot accept a version that does not exist');
select throws_ok(
  $$ update public.visitors set gdpr_consent_version = 2, gdpr_consent_at = now(), gdpr_accepted_via = 'agent'
      where id = pg_temp.id('aa09') $$,
  '23503', null, 'a visitor cannot accept a version of another client''s notice');

-- J6: reception and the site-responsibles of the site record the acceptance of the current version
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select pg_temp.acc('f001', 2) $$, '42501', null, 'security does not record it in step 6b');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.acc('f001', 2) $$, '42501', null, 'a host does not record it');
select tests.authenticate_as(pg_temp.id('e005'));
select throws_ok($$ select pg_temp.acc('f001', 2) $$, '42501', null, 'a client-admin does not record it');
select tests.authenticate_as(pg_temp.id('e006'));
select throws_ok($$ select pg_temp.acc('f001', 2) $$, '42501', null, 'reception of another site does not record it');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.acc('f001', 1) $$, '23514', 'the notice accepted is not the current version',
  'a version that is no longer current is refused');
select lives_ok($$ select pg_temp.acc('f001', 2) $$, 'reception records the acceptance of the current version');
select throws_ok($$ select pg_temp.acc('f005', 2) $$, '23514',
  'only an expected participant of an active visit accepts the notice, on a day of the visit',
  'not before the first day of the visit');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ select pg_temp.acc('f002', 2) $$, 'a site-responsible of the site records it');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cancel('f003'), 1, 'the host cancels a participant');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.acc('f003', 2) $$, '23514', null, 'a cancelled participant accepts nothing');
select tests.clear_auth();
select is(pg_temp.consent('aa01') || ' / ' || pg_temp.consent('aa02') || ' / ' || pg_temp.consent('aa03'),
  '2 agent / 2 agent / - -', 'the acceptance is the version and the channel agent');
select results_eq(
  $$ select actor_user_id, changes -> 'values' -> 'gdpr_consent_version' ->> 'new',
            changes -> 'values' -> 'gdpr_accepted_via' ->> 'new'
       from public.audit_log where entity_table = 'visitors' and entity_id = pg_temp.id('aa01')::text
        and action = 'update' and changes -> 'values' ? 'gdpr_consent_version' $$,
  $$ values (pg_temp.id('e002'), '2', 'agent') $$,
  'the acceptance is audited with reception as actor'
);

-- J7: notify_host takes 1 to 20 distinct participants of one visit that the caller can reach
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.nh('{}') $$, '22023', null, 'no empty list');
select throws_ok($$ select count(*) from public.notify_host(array(select gen_random_uuid() from generate_series(1, 21))) $$,
  '22023', null, 'at most 20 participants');
select throws_ok($$ select pg_temp.nh('{f001,f001}') $$, '22023', null, 'no participant twice');
select throws_ok($$ select count(*) from public.notify_host(array[pg_temp.id('f001'), null]) $$, '22023', null,
  'no null in the list');
select throws_ok($$ select count(*) from public.notify_host(null) $$, '22023', null, 'no null list');
select throws_ok($$ select pg_temp.nh('{f001,f004}') $$, '22023', 'the participants belong to one visit',
  'one visit per call');
select tests.authenticate_as(pg_temp.id('e006'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '42501', null, 'reception of another site cannot notify');
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select pg_temp.nh('{f004}') $$, '42501', null, 'security cannot notify for an office visit');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '42501', null, 'a host cannot notify himself');

-- J5, J7: all or nothing, and a new version needs a new acceptance
select tests.authenticate_as(pg_temp.id('e002'));
select lives_ok($$ select pg_temp.acc('f006', 2) $$, 'reception records an acceptance on the visit with a document');
select throws_ok($$ select pg_temp.nh('{f006,f007}') $$, '23514', 'the visitor has not accepted the current privacy notice',
  'a visitor without the acceptance stops the call');
select tests.clear_auth();
select is(pg_temp.arr('f006'), 'none', 'all or nothing: no arrival was left for the visitor who accepted');
select tests.authenticate_as(pg_temp.id('e005'));
select is(pg_temp.pub('c001', 'Notice three', 'e005'), 3, 'the client-admin publishes version 3');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '23514', 'the visitor has not accepted the current privacy notice',
  'an acceptance of an older version is not enough');
select lives_ok($$ select pg_temp.acc('f001', 3), pg_temp.acc('f002', 3) $$, 'the visitors accept version 3');
select is(
  (select array_agg(x.participant_id) from public.notify_host(array[pg_temp.id('f002'), pg_temp.id('f001')]) as x),
  array[pg_temp.id('f002'), pg_temp.id('f001')],
  'reception starts both arrivals and sends them to the host; the rows come in the order given');
select tests.clear_auth();
select is(
  (select string_agg(a.status || ' ' || (a.host_notified_at = now())::text || ' ' || (a.wait_expires_at - now())::text,
                     ', ' order by a.participant_id)
     from public.visit_arrivals a
    where a.participant_id in (pg_temp.id('f001'), pg_temp.id('f002')) and a.arrival_date = pg_temp.today()),
  'awaiting_host true 00:25:00, awaiting_host true 00:25:00',
  'both arrivals wait for the host for the waiting period of the site');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '23514', 'an arrival in this state cannot be sent to the host now',
  'no second notification while the wait runs');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ select pg_temp.acc('f004', 3) $$, 'the site-responsible records an acceptance');
select is(pg_temp.nh('{f004}'), 1, 'a site-responsible sends an arrival to the host');

-- J10, J7: renewal after the wait, by reception only
select tests.clear_auth();
select pg_temp.backdate('f001');
select tests.authenticate_as(pg_temp.id('e004'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '42501', null, 'a site-responsible does not renew a wait');
select tests.clear_auth();
select is(pg_temp.arr('f001'), 'awaiting_host', 'the failed renewal changed nothing');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.nh('{f001}'), 1, 'reception renews an arrival whose wait ended');
select tests.clear_auth();
select is(
  (select a.status || ' ' || (a.wait_expires_at - now())::text from public.visit_arrivals a
    where a.participant_id = pg_temp.id('f001') and a.arrival_date = pg_temp.today()),
  'awaiting_host 00:25:00', 'the renewal starts a new wait');
select pg_temp.backdate('f002');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.st('f002', 'expired'), 1, 'reception sends a visitor away after the wait');
select is(pg_temp.nh('{f002}'), 1, 'reception renews an expired arrival the same day');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.st('f001', 'approved'), 1, 'the host approves');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.nh('{f001}') $$, '23514', 'an arrival in this state cannot be sent to the host now',
  'an approved arrival is not sent to the host again');

-- J5: the gate holds outside the RPC too, after the unit 6 guard
select lives_ok($$ select pg_temp.arrive('f007') $$, 'reception starts an arrival directly');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.st('f007', 'awaiting_host') $$, '42501', null,
  'the unit 6 guard answers first: a host cannot notify');
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok($$ select pg_temp.st('f007', 'awaiting_host') $$, '23514',
  'the visitor has not accepted the current privacy notice', 'a direct update meets the privacy gate');

-- J11: a type that requires an identity document needs one entered on the day of the arrival
select lives_ok($$ select pg_temp.acc('f006', 3), pg_temp.acc('f007', 3), pg_temp.acc('f008', 3) $$,
  'the three visitors of the visit with a document accept version 3');
select is(pg_temp.nh('{f006,f007,f008}'), 3, 'reception sends the three to the host, the started one included');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.st('f006', 'approved') + pg_temp.st('f007', 'approved') + pg_temp.st('f008', 'approved'), 3,
  'the host approves the three');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.st('f006', 'checked_in'), 1, 'a document entered today lets the visitor in');
select throws_ok($$ select pg_temp.st('f007', 'checked_in') $$, '23514',
  'the visit type requires an identity document entered today', 'a document entered on another day does not');
select throws_ok($$ select pg_temp.st('f008', 'checked_in') $$, '23514',
  'the visit type requires an identity document entered today', 'a document whose number is gone does not');
select lives_ok($$ select pg_temp.st('f001', 'checked_in') $$, 'a type without the requirement needs no document');
select tests.clear_auth();
select is(pg_temp.arr('f006') || ' ' || pg_temp.arr('f007') || ' ' || pg_temp.arr('f001'),
  'checked_in approved checked_in', 'the refused check-in left the arrival approved');

select * from finish();
rollback;
