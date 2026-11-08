-- Unit 6 visitors_visits: visits, visit_participants, visit_arrivals, participant_refusals and
-- participant_access_tokens (who creates and edits, read scope, state model, waiting period, refusal, check-in and
-- check-out, badge, cancellation, dates and arrivals, token expiry, last_activity_at, audit).
-- Test accounts use the prefix 60000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(108);

-- Short ids: c = clients, d = sites, e = accounts, 1 = visit types, 2 = refusal reasons, aa = visitors, b = visits,
-- f = participants, 3 = arrivals, 4 = tokens. Accounts: e001 host H1, e002 host H2, e003 reception, e004 security,
-- e005 site-responsible (all at d001), e006 client-admin, e007 reception at d002, e008 client-admin of c002.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('60000000-0000-0000-0000-00000000' || p)::uuid $$;
create function pg_temp.today() returns date language sql stable
as $$ select (now() at time zone 'Europe/Brussels')::date $$;
create function pg_temp.day_end(p int) returns timestamptz language sql stable
as $$ select (pg_temp.today() + p + 1)::timestamp at time zone 'Europe/Brussels' $$;

-- What the current account sees of the test rows, as sorted labels: v visits, p participants, a arrivals,
-- r refusals (by participant), x visitors, c contacts (by visitor).
create function pg_temp.seen() returns text language sql
as $$ select coalesce(string_agg(x, ' ' order by x collate "C"), '') from (
         select 'v' || right(id::text, 4) as x from public.visits where id::text like '60000000-%'
         union all
         select 'p' || right(id::text, 4) from public.visit_participants where id::text like '60000000-%'
         union all
         select 'a' || right(id::text, 4) from public.visit_arrivals where id::text like '60000000-%'
         union all
         select 'r' || right(participant_id::text, 4) from public.participant_refusals
          where participant_id::text like '60000000-%'
         union all
         select 'x' || right(id::text, 4) from public.visitors where id::text like '60000000-%'
         union all
         select 'c' || right(visitor_id::text, 4) from public.visitor_contacts where visitor_id::text like '60000000-%') s $$;

-- Writes as the current account. cnt returns the rows changed (RLS filters silently on update and delete).
create function pg_temp.visit(p text, p_type text, p_host text, p_by text, p_start int, p_end int,
                              p_site text default 'd001', p_times boolean default false) returns void language sql
as $$ insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date,
                                 expected_end_date, expected_start_time, expected_end_time, created_by)
      values (pg_temp.id(p), pg_temp.id('c001'), pg_temp.id(p_site), pg_temp.id(p_type), pg_temp.id(p_host),
              'purpose ' || p, pg_temp.today() + p_start, pg_temp.today() + p_end,
              case when p_times then time '09:00' end, case when p_times then time '10:00' end, pg_temp.id(p_by)) $$;
create function pg_temp.part(p text, p_visit text, p_visitor text) returns void language sql
as $$ insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id)
      values (pg_temp.id(p), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(p_visit), pg_temp.id(p_visitor)) $$;
create function pg_temp.arrive(p text, p_part text, p_day int default 0) returns void language sql
as $$ insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date)
      values (pg_temp.id(p), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(p_part), pg_temp.today() + p_day) $$;
create function pg_temp.refuse(p_part text, p_arrival text, p_reason text) returns void language sql
as $$ insert into public.participant_refusals (participant_id, client_id, site_id, arrival_id, reason_id)
      values (pg_temp.id(p_part), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id(p_arrival), pg_temp.id(p_reason)) $$;
create function pg_temp.st(p text, p_status text, p_gate text default null, p_method text default null)
returns int language plpgsql
as $$ declare n int; begin
  update public.visit_arrivals
     set status = p_status, blocked_gate = coalesce(p_gate, blocked_gate),
         checkout_method = coalesce(p_method, checkout_method)
   where id = pg_temp.id(p);
  get diagnostics n = row_count; return n; end $$;
create function pg_temp.cnt(p_sql text) returns int language plpgsql
as $$ declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $$;
-- As postgres: move an arrival's waiting period into the past (now() is fixed inside the transaction).
create function pg_temp.backdate(p text) returns void language plpgsql
as $$ begin
  alter table public.visit_arrivals disable trigger visit_arrivals_update_guard;
  update public.visit_arrivals set wait_expires_at = now() - interval '1 minute' where id = pg_temp.id(p);
  alter table public.visit_arrivals enable trigger visit_arrivals_update_guard; end $$;

-- Fixtures, as postgres
insert into public.clients (id, name) values (pg_temp.id('c001'), 'Client 60a'), (pg_temp.id('c002'), 'Client 60b');
insert into public.sites (id, client_id, name, address, time_zone) values
  (pg_temp.id('d001'), pg_temp.id('c001'), 'Site 60a', 'Street 1', 'Europe/Brussels'),
  (pg_temp.id('d002'), pg_temp.id('c001'), 'Site 60b', 'Street 2', 'Europe/Brussels'),
  (pg_temp.id('d003'), pg_temp.id('c002'), 'Site 60c', 'Street 3', 'Europe/Brussels');
select tests.create_user(pg_temp.id('e00' || n), 'u60-' || n || '@test.invalid') from generate_series(1, 8) n;
insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  (pg_temp.id('e001'), pg_temp.id('c001'), 'individual', 'Host 1', false),
  (pg_temp.id('e002'), pg_temp.id('c001'), 'individual', 'Host 2', false),
  (pg_temp.id('e003'), pg_temp.id('c001'), 'shared', 'Reception', false),
  (pg_temp.id('e004'), pg_temp.id('c001'), 'shared', 'Security', false),
  (pg_temp.id('e005'), pg_temp.id('c001'), 'individual', 'Responsible', false),
  (pg_temp.id('e006'), pg_temp.id('c001'), 'individual', 'Admin', true),
  (pg_temp.id('e007'), pg_temp.id('c001'), 'shared', 'Reception B', false),
  (pg_temp.id('e008'), pg_temp.id('c002'), 'individual', 'Admin C2', true);
insert into public.site_members (user_id, site_id, client_id, is_host, is_responsible) values
  (pg_temp.id('e001'), pg_temp.id('d001'), pg_temp.id('c001'), true, false),
  (pg_temp.id('e002'), pg_temp.id('d001'), pg_temp.id('c001'), true, false),
  (pg_temp.id('e005'), pg_temp.id('d001'), pg_temp.id('c001'), false, true);
insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  (pg_temp.id('d001'), 'reception', pg_temp.id('e003'), pg_temp.id('c001')),
  (pg_temp.id('d001'), 'security', pg_temp.id('e004'), pg_temp.id('c001')),
  (pg_temp.id('d002'), 'reception', pg_temp.id('e007'), pg_temp.id('c001'));
insert into public.visit_types (id, client_id, code, label, zone) values
  (pg_temp.id('1a01'), pg_temp.id('c001'), 'meet', 'Meeting', 'office'),
  (pg_temp.id('1a02'), pg_temp.id('c001'), 'train', 'Training', 'office'),
  (pg_temp.id('1b01'), pg_temp.id('c001'), 'deliv', 'Delivery', 'gate');
insert into public.host_refusal_reasons (id, client_id, code, label, is_active) values
  (pg_temp.id('2a01'), pg_temp.id('c001'), 'busy', 'Busy', true),
  (pg_temp.id('2a02'), pg_temp.id('c001'), 'old', 'Old', false);
insert into public.visitor_privacy_notices (client_id, body, created_by) values (pg_temp.id('c001'), 'Notice 60', pg_temp.id('e006'));
insert into public.visitors (id, client_id, first_name, last_name, last_activity_at, gdpr_consent_version,
                             gdpr_consent_at, gdpr_accepted_via)
select pg_temp.id('aa0' || n), pg_temp.id('c001'), 'First ' || n, 'Last ' || n, '2020-01-01', 1, now(), 'agent'
  from generate_series(1, 7) n;
insert into public.visitor_contacts (visitor_id, client_id, email) values
  (pg_temp.id('aa01'), pg_temp.id('c001'), 'v1@test.invalid'), (pg_temp.id('aa04'), pg_temp.id('c001'), 'v4@test.invalid');

-- Who creates visits and adds participants
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok(
  $$ select pg_temp.visit('b001', '1a01', 'e001', 'e001', 0, 1), pg_temp.visit('b002', '1a01', 'e001', 'e001', 5, 5) $$,
  'a host creates office visits where they are host'
);
select throws_ok($$ select pg_temp.visit('b0f1', '1a01', 'e002', 'e001', 0, 0) $$, '42501', null,
  'a host cannot create a visit for another host');
select throws_ok($$ select pg_temp.visit('b0f2', '1b01', 'e001', 'e001', 0, 0) $$, '42501', null,
  'a host cannot create a gate visit');
select throws_ok(
  $$ insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date,
                                expected_end_date, created_by, cancelled_at)
     values (pg_temp.id('b0f3'), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id('1a01'), pg_temp.id('e001'), 'x',
             pg_temp.today(), pg_temp.today(), pg_temp.id('e001'), now()) $$,
  '42501', null, 'cancelled_at cannot be sent at insert (column grant)');
select lives_ok(
  $$ select pg_temp.part('f001', 'b001', 'aa01'), pg_temp.part('f002', 'b001', 'aa02'), pg_temp.part('f003', 'b002', 'aa03') $$,
  'the host adds participants to their visits');
select throws_ok(
  $$ insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id, status)
     values (pg_temp.id('f0f1'), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id('b001'), pg_temp.id('aa06'), 'checked_out') $$,
  '42501', null, 'a participant status cannot be sent at insert (column grant)');
select tests.authenticate_as(pg_temp.id('e002'));
select pg_temp.visit('b004', '1a01', 'e002', 'e002', 0, 0), pg_temp.part('f005', 'b004', 'aa05');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ select pg_temp.visit('b003', '1b01', 'e001', 'e004', 0, 0), pg_temp.part('f004', 'b003', 'aa04') $$,
  'security registers a gate walk-in with its participant');
select throws_ok($$ select pg_temp.visit('b0f4', '1a01', 'e001', 'e004', 0, 0) $$, '42501', null,
  'security cannot create an office visit');
select throws_ok($$ select pg_temp.visit('b0f5', '1b01', 'e001', 'e004', 1, 1) $$, '23514', null,
  'a gate visit is a walk-in: it cannot start tomorrow');
select throws_ok($$ select pg_temp.visit('b0f6', '1b01', 'e001', 'e004', 0, 0, 'd001', true) $$, '23514', null,
  'a gate visit has no times');
select throws_ok($$ select pg_temp.part('f0f2', 'b001', 'aa06') $$, '42501', null,
  'security cannot add a participant to an office visit');
select tests.authenticate_as(pg_temp.id('e003'));
select lives_ok($$ select pg_temp.visit('b005', '1a01', 'e001', 'e003', 10, 10) $$,
  'reception pre-registers an office visit');
select tests.authenticate_as(pg_temp.id('e007'));
select throws_ok($$ select pg_temp.visit('b0f7', '1a01', 'e001', 'e007', 0, 0) $$, '42501', null,
  'reception of another site cannot create a visit here');
select tests.authenticate_as(pg_temp.id('e006'));
select lives_ok($$ select pg_temp.visit('b006', '1a01', 'e002', 'e006', 3, 3) $$,
  'a client-admin pre-registers an office visit at a site of their client');
select throws_ok($$ select pg_temp.visit('b0f8', '1b01', 'e002', 'e006', 0, 0) $$, '42501', null,
  'a client-admin cannot create a gate visit');
select tests.authenticate_as(pg_temp.id('e005'));
select lives_ok($$ select pg_temp.visit('b007', '1b01', 'e002', 'e005', 0, 0) $$,
  'a site-responsible creates a gate visit at their site');
select throws_ok($$ select pg_temp.visit('b0f9', '1a01', 'e005', 'e005', 0, 0) $$, '23514', null,
  'the host of a visit must be a host of its site');

-- Tokens, written by server code (here postgres); the database sets the expiry
select tests.clear_auth();
insert into public.participant_access_tokens (id, client_id, participant_id, purpose, token_hash, expires_at, used_at)
values (pg_temp.id('4001'), pg_temp.id('c001'), pg_temp.id('f001'), 'checkout', decode(repeat('01', 32), 'hex'), '2000-01-01', null),
       (pg_temp.id('4003'), pg_temp.id('c001'), pg_temp.id('f001'), 'checkout', decode(repeat('03', 32), 'hex'), '2000-01-01', now()),
       (pg_temp.id('4002'), pg_temp.id('c001'), pg_temp.id('f002'), 'checkout', decode(repeat('02', 32), 'hex'), '2000-01-01', null),
       (pg_temp.id('4004'), pg_temp.id('c001'), pg_temp.id('f003'), 'pre_registration', decode(repeat('04', 32), 'hex'), '2000-01-01', null);
select is((select expires_at from public.participant_access_tokens where id = pg_temp.id('4001')), pg_temp.day_end(1),
  'a token expires at the end of the visit''s last day, whatever the caller sends');

-- Arrivals
select tests.authenticate_as(pg_temp.id('e003'));
select lives_ok($$ select pg_temp.arrive('3001', 'f001'), pg_temp.arrive('3002', 'f002') $$,
  'reception starts arrivals for today');
select throws_ok($$ select pg_temp.arrive('30f1', 'f001', 1) $$, '23514', null, 'an arrival is for today only');
select throws_ok($$ select pg_temp.arrive('30f2', 'f003') $$, '23514', null, 'an arrival is within the visit''s dates');
select throws_ok(
  $$ insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date, status)
     values (pg_temp.id('30f3'), pg_temp.id('c001'), pg_temp.id('d001'), pg_temp.id('f005'), pg_temp.today(), 'approved') $$,
  '42501', null, 'an arrival status cannot be sent at insert (column grant)');
select tests.authenticate_as(pg_temp.id('e004'));
select lives_ok($$ select pg_temp.arrive('3004', 'f004') $$, 'security starts a gate arrival');
select throws_ok($$ select pg_temp.arrive('30f4', 'f005') $$, '42501', null,
  'security cannot start an office arrival');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.arrive('30f5', 'f005') $$, '42501', null, 'a host cannot start an arrival');

-- Read scope
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.seen(),
  'a3001 a3002 a3004 caa01 caa04 pf001 pf002 pf003 pf004 vb001 vb002 vb003 vb005 xaa01 xaa02 xaa03 xaa04',
  'a host reads their own visits, with participants, arrivals, visitors and contacts');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.seen(), 'pf005 vb004 vb006 vb007 xaa05', 'another host reads only their own visits');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.seen(),
  'a3001 a3002 a3004 caa01 caa04 pf001 pf002 pf004 pf005 vb001 vb003 vb004 vb007 xaa01 xaa02 xaa04 xaa05',
  'reception reads the visits of its site touching today or tomorrow, gate visits included, not one it registered later');
select tests.authenticate_as(pg_temp.id('e004'));
select is(pg_temp.seen(), 'a3001 a3002 a3004 pf001 pf002 pf004 vb001 vb003 vb007 xaa01 xaa02 xaa04',
  'security reads today''s gate visits and anyone with an arrival today, never contacts');
select tests.authenticate_as(pg_temp.id('e005'));
select is(pg_temp.seen(),
  'a3001 a3002 a3004 caa01 caa04 pf001 pf002 pf003 pf004 pf005 vb001 vb002 vb003 vb004 vb005 vb006 vb007 xaa01 xaa02 xaa03 xaa04 xaa05',
  'a site-responsible reads every visit of their site');
select tests.authenticate_as(pg_temp.id('e006'));
select is(pg_temp.seen(),
  'a3001 a3002 a3004 caa01 caa04 pf001 pf002 pf003 pf004 pf005 vb001 vb002 vb003 vb004 vb005 vb006 vb007 xaa01 xaa02 xaa03 xaa04 xaa05 xaa06 xaa07',
  'a client-admin reads the whole client');
select tests.authenticate_as(pg_temp.id('e007'));
select is(pg_temp.seen(), '', 'reception of another site reads nothing here');
select tests.authenticate_as(pg_temp.id('e008'));
select is(pg_temp.seen(), '', 'another client reads nothing');

-- Notification, waiting period, approval
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.st('3001', 'approved') $$, '23514', null, 'a started arrival cannot be approved');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.st('3001', 'awaiting_host') + pg_temp.st('3002', 'awaiting_host'), 2, 'reception notifies the host');
select is((select (host_notified_at = now())::text || '/' || (wait_expires_at - host_notified_at)::text
             from public.visit_arrivals where id = pg_temp.id('3001')),
  'true/00:25:00', 'the database computes the waiting period at notification');
select throws_ok(
  $$ update public.visit_arrivals set wait_expires_at = now() + interval '1 day' where id = pg_temp.id('3001') $$,
  '42501', null, 'wait_expires_at cannot be written by a caller (column grant)');
select throws_ok($$ select pg_temp.st('3001', 'approved') $$, '42501', null, 'reception cannot approve');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.st('3001', 'approved'), 0, 'another host cannot approve');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.st('3001', 'approved'), 1, 'the visit''s host approves');
select is((select host_decided_by from public.visit_arrivals where id = pg_temp.id('3001')), pg_temp.id('e001'),
  'the approval records the host');

-- Expiry, renewal, refusal
select tests.clear_auth();
select pg_temp.backdate('3002');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ select pg_temp.st('3002', 'approved') $$, '23514', null, 'no approval after the waiting period');
select throws_ok($$ select pg_temp.refuse('f002', '3002', '2a02') $$, '23514', null, 'a refusal needs an active reason');
select throws_ok($$ select pg_temp.refuse('f001', '3001', '2a01') $$, '23514', null,
  'only an arrival awaiting the host is refused');
select tests.authenticate_as(pg_temp.id('e005'));
select throws_ok($$ select pg_temp.st('3002', 'expired') $$, '42501', null, 'a site-responsible does not expire an arrival');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.st('3002', 'expired'), 1, 'reception expires an arrival after the waiting period');
select is(pg_temp.st('3002', 'awaiting_host'), 1, 'reception renews it the same day');
select ok((select wait_expires_at > now() from public.visit_arrivals where id = pg_temp.id('3002')),
  'a renewal starts a new waiting period');
select throws_ok($$ select pg_temp.st('3002', 'expired') $$, '23514', null, 'no expiry before the end of the wait');
select throws_ok($$ select pg_temp.refuse('f002', '3002', '2a01') $$, '42501', null, 'reception cannot refuse');
select tests.clear_auth();
select pg_temp.backdate('3002');
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok($$ select pg_temp.refuse('f002', '3002', '2a01') $$, 'the host refuses, also after the waiting period');
select is((select a.status || '/' || p.status || '/' || (r.refused_by = pg_temp.id('e001'))::text
             from public.visit_arrivals a
             join public.visit_participants p on p.id = a.participant_id
             join public.participant_refusals r on r.arrival_id = a.id
            where a.id = pg_temp.id('3002')),
  'refused/refused/true', 'a refusal refuses the arrival and the participant and records the host');
select tests.clear_auth();
select is((select string_agg(right(id::text, 4) || ':' || (revoked_at is not null)::text, ' ' order by id)
             from public.participant_access_tokens where id in (pg_temp.id('4001'), pg_temp.id('4002'))),
  '4001:false 4002:true', 'a refusal revokes the participant''s tokens');
select tests.authenticate_as(pg_temp.id('e003'));
select is((select count(*)::text from public.participant_refusals) || '/'
          || (select status from public.visit_participants where id = pg_temp.id('f002')),
  '0/refused', 'reception sees that the participant was refused, not the refusal');
select tests.authenticate_as(pg_temp.id('e005'));
select is((select count(*)::int from public.participant_refusals where participant_id = pg_temp.id('f002')), 1,
  'a site-responsible reads the refusal');

-- Check-in, badge, cancellation and dates with someone inside
select tests.authenticate_as(pg_temp.id('e004'));
select throws_ok($$ select pg_temp.st('3001', 'checked_in') $$, '42501', null, 'security cannot check in an office visitor');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.st('3001', 'checked_in'), 1, 'reception checks in an approved arrival');
select is((select (a.checked_in_by = pg_temp.id('e003'))::text || '/' || (p.badge_code ~ '^[0-9a-f]{32}$')::text
             from public.visit_arrivals a join public.visit_participants p on p.id = a.participant_id
            where a.id = pg_temp.id('3001')),
  'true/true', 'the check-in records who and issues the office badge');
select tests.authenticate_as(pg_temp.id('e001'));
select throws_ok($$ update public.visits set cancelled_at = now() where id = pg_temp.id('b001') $$, '23514', null,
  'a visit with someone checked in cannot be cancelled');
select throws_ok($$ update public.visit_participants set status = 'cancelled' where id = pg_temp.id('f001') $$,
  '23514', null, 'a participant with an arrival in progress cannot be cancelled');
select throws_ok($$ update public.visits set start_date = pg_temp.today() + 1 where id = pg_temp.id('b001') $$,
  '23514', null, 'new dates must keep every arrival within them');
select lives_ok($$ update public.visits set expected_end_date = pg_temp.today() + 2 where id = pg_temp.id('b001') $$,
  'a visit in progress can be extended');
select tests.clear_auth();
select is((select string_agg(right(id::text, 4) || ':' || (expires_at = pg_temp.day_end(2))::text, ' ' order by id)
             from public.participant_access_tokens where participant_id = pg_temp.id('f001')),
  '4001:true 4003:false', 'an extension moves the expiry of the open tokens only');
select is((select last_activity_at from public.visitors where id = pg_temp.id('aa01')), pg_temp.day_end(2),
  'an extension moves last_activity_at to the end of the new last day');
select tests.authenticate_as(pg_temp.id('e001'));
select lives_ok($$ update public.visits set expected_end_date = pg_temp.today() + 1 where id = pg_temp.id('b001') $$,
  'a visit can be shortened down to its last arrival');
select tests.clear_auth();
select is((select last_activity_at from public.visitors where id = pg_temp.id('aa01')), pg_temp.day_end(2),
  'last_activity_at never goes down');

-- Check-out
select tests.authenticate_as(pg_temp.id('e003'));
select throws_ok($$ select pg_temp.st('3001', 'checked_out', null, 'auto') $$, '23514', null,
  'a user does not check out with auto');
select is(pg_temp.st('3001', 'checked_out', null, 'tablet'), 1, 'reception checks out on the tablet');
select is((select status from public.visit_participants where id = pg_temp.id('f001')), 'expected',
  'a check-out before the last day keeps the participant expected');
select tests.authenticate_as(pg_temp.id('e004'));
select pg_temp.st('3004', 'awaiting_host');
select tests.authenticate_as(pg_temp.id('e001'));
select pg_temp.st('3004', 'approved');
select tests.authenticate_as(pg_temp.id('e004'));
select pg_temp.st('3004', 'checked_in');
select throws_ok($$ select pg_temp.st('3004', 'checked_out', null, 'tablet') $$, '23514', null,
  'only reception checks out with tablet');
select pg_temp.st('3004', 'checked_out', null, 'staff');
select tests.clear_auth();
select is((select a.status || '/' || a.checkout_method || '/' || p.status || '/' || coalesce(p.badge_code, 'none')
             from public.visit_arrivals a join public.visit_participants p on p.id = a.participant_id
            where a.id = pg_temp.id('3004')),
  'checked_out/staff/checked_out/none', 'a gate visit gets no badge; a check-out on the last day is final');
select tests.authenticate_as(pg_temp.id('e003'));
select pg_temp.arrive('3005', 'f005'), pg_temp.st('3005', 'awaiting_host');
select tests.authenticate_as(pg_temp.id('e002'));
select pg_temp.st('3005', 'approved');
select tests.authenticate_as(pg_temp.id('e003'));
select pg_temp.st('3005', 'checked_in');
select tests.clear_auth();
select throws_ok($$ select pg_temp.st('3002', 'awaiting_host') $$, '42501', null,
  'without a JWT only the job transitions pass');
select is(pg_temp.st('3005', 'checked_out', null, 'auto'), 1, 'the job checks out with auto');
select is((select p.status || '/' || (a.checked_out_by is null)::text
             from public.visit_arrivals a join public.visit_participants p on p.id = a.participant_id
            where a.id = pg_temp.id('3005')),
  'checked_out/true', 'the automatic check-out on the last day makes the participant final');

-- Blocked arrival
select tests.authenticate_as(pg_temp.id('e003'));
select lives_ok($$ select pg_temp.part('f006', 'b001', 'aa06') $$, 'reception adds a participant to an office visit');
select pg_temp.arrive('3006', 'f006');
select throws_ok($$ select pg_temp.st('3006', 'blocked', 'hse') $$, '23514', null,
  'a started arrival is blocked only at the blacklist or NDA gate');
select is(pg_temp.st('3006', 'blocked', 'nda'), 1, 'reception blocks at the NDA gate');
select is((select status || '/' || blocked_gate from public.visit_arrivals where id = pg_temp.id('3006')), 'blocked/nda',
  'blocked_gate records the gate');

-- Participant edits
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cnt($$ update public.visit_participants set status = 'cancelled' where id = pg_temp.id('f003') $$), 1,
  'an editor cancels an expected participant');
select throws_ok($$ update public.visit_participants set status = 'checked_out' where id = pg_temp.id('f006') $$,
  '23514', null, 'a user can only cancel a participant');
select throws_ok($$ update public.visit_participants set visitor_id = pg_temp.id('aa07') where id = pg_temp.id('f006') $$,
  '42501', null, 'visitor_id cannot be changed (column grant)');
select throws_ok($$ delete from public.visit_participants where id = pg_temp.id('f003') $$, '42501', null,
  'no participant is deleted');
select tests.clear_auth();
select ok((select revoked_at is not null from public.participant_access_tokens where id = pg_temp.id('4004')),
  'cancelling a participant revokes their tokens');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.cnt($$ update public.visit_participants set company_name = 'X' where id = pg_temp.id('f001') $$), 0,
  'reception does not edit participants');

-- Visit edits and cancellation
select is(pg_temp.cnt($$ update public.visits set purpose = 'x' where id = pg_temp.id('b001') $$), 0,
  'reception does not edit visits');
select tests.authenticate_as(pg_temp.id('e004'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'x' where id = pg_temp.id('b003') $$), 0,
  'security does not edit the gate visit it registered');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'x' where id = pg_temp.id('b001') $$), 0,
  'another host does not edit the visit');
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.cnt($$ update public.visits set purpose = 'x' where id = pg_temp.id('b001') $$), 1,
  'the host edits their visit');
select throws_ok($$ update public.visits set visit_type_id = pg_temp.id('1b01') where id = pg_temp.id('b002') $$,
  '23514', null, 'the visit type does not change zone');
select is(pg_temp.cnt($$ update public.visits set visit_type_id = pg_temp.id('1a02') where id = pg_temp.id('b002') $$),
  1, 'the visit type changes within its zone');
select throws_ok($$ update public.visits set cancelled_by = pg_temp.id('e002') where id = pg_temp.id('b002') $$,
  '42501', null, 'cancelled_by cannot be written by a caller (column grant)');
select lives_ok($$ update public.visits set cancelled_at = '2000-01-01' where id = pg_temp.id('b002') $$,
  'the host cancels a visit with nobody inside');
select is((select (cancelled_at = now())::text || '/' || (cancelled_by = pg_temp.id('e001'))::text
             from public.visits where id = pg_temp.id('b002')),
  'true/true', 'the cancellation records the time and the user');
select throws_ok($$ update public.visits set purpose = 'y' where id = pg_temp.id('b002') $$, '23514', null,
  'a cancelled visit takes no edit');
select throws_ok($$ update public.visits set cancelled_at = null where id = pg_temp.id('b002') $$, '23514', null,
  'a cancellation is final');
select throws_ok($$ select pg_temp.part('f0f3', 'b002', 'aa07') $$, '23514', null,
  'a cancelled visit takes no participant');
select tests.authenticate_as(pg_temp.id('e005'));
select throws_ok($$ update public.visits set start_date = pg_temp.today() - 1 where id = pg_temp.id('b007') $$,
  '23514', null, 'a gate visit keeps its start date');

-- last_activity_at: only changes made with a JWT move it
select tests.clear_auth();
select pg_temp.part('f007', 'b004', 'aa07');
update public.visit_participants set company_name = 'Job' where id = pg_temp.id('f007');
select is((select last_activity_at from public.visitors where id = pg_temp.id('aa07')), '2020-01-01'::timestamptz,
  'a participant change without a JWT (the jobs) does not move last_activity_at');
select tests.authenticate_as(pg_temp.id('e002'));
update public.visit_participants set company_name = 'Host' where id = pg_temp.id('f007');
select tests.clear_auth();
select is((select last_activity_at from public.visitors where id = pg_temp.id('aa07')), pg_temp.day_end(0),
  'a participant change by a user moves last_activity_at to the end of the visit');

-- Audit
select is((select changes -> 'masked' from public.audit_log
            where entity_table = 'visits' and entity_id = pg_temp.id('b001')::text and action = 'insert'),
  '["purpose"]'::jsonb, 'a visit insert is audited with the purpose masked');
select is((select string_agg(l.actor_kind || ':' || (l.changes -> 'masked')::text, ' ' order by l.id)
             from public.audit_log l
            where l.entity_table = 'visit_participants' and l.entity_id = pg_temp.id('f007')::text
              and l.action = 'update'),
  'system:["company_name"] client_user:["company_name"]', 'a participant''s company is audited masked');
select is((select count(*)::int from public.audit_log
            where entity_table = 'visit_participants' and entity_id = pg_temp.id('f001')::text
              and changes -> 'masked' ? 'badge_code' and not (changes -> 'values' ? 'badge_code')),
  1, 'the badge issue is audited with the badge masked');
select is((select string_agg(actor_kind || '/' || (actor_user_id = pg_temp.id('e001'))::text, ' ')
             from public.audit_log
            where entity_table = 'visit_arrivals' and entity_id = pg_temp.id('3001')::text
              and changes -> 'values' -> 'status' ->> 'new' = 'approved'),
  'client_user/true', 'an approval is audited with the host as actor');
select is((select string_agg(actor_kind || '/' || (actor_user_id = pg_temp.id('e001'))::text, ' ')
             from public.audit_log where entity_table = 'participant_refusals' and action = 'insert'
              and client_id = pg_temp.id('c001')),
  'client_user/true', 'a refusal is audited with the host as actor');
select is((select changes -> 'masked' from public.audit_log
            where entity_table = 'participant_access_tokens' and entity_id = pg_temp.id('4001')::text and action = 'insert'),
  '["token_hash"]'::jsonb, 'a token insert masks the hash');

-- Structure
select is((select count(*)::int from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relrowsecurity
              and c.relname in ('visits', 'visit_participants', 'visit_arrivals', 'participant_refusals',
                                'participant_access_tokens')),
  5, 'RLS is on for the five visit tables');
select is((select count(*)::int from pg_catalog.pg_policies
            where schemaname = 'public' and tablename = 'participant_access_tokens'),
  0, 'participant_access_tokens has no policy');
select tests.authenticate_as(pg_temp.id('e006'));
select throws_ok($$ select count(*) from public.participant_access_tokens $$, '42501', null,
  'no account reads tokens, not even a client-admin');

select * from finish();
rollback;
