-- Dev seed, local only (SPRINTS.md, Sprint 3, build rules): loaded by supabase db reset, never pushed
-- (no --include-seed), and no test depends on it. Fictional data only. It disables no trigger.
-- Every seed account signs in locally with the password: atrium-local-only
-- Seed ids use the prefix 5eed0000-; the tests use other ids.

-- Unit 2 core_identity: auth accounts, clients A (two sites) and B (one site), accounts per test actor,
-- platform admins and support sessions.
with a (id, email) as (
  values
    ('5eed0000-0000-0000-0000-00000000e001'::uuid, 'platform-admin@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e002'::uuid, 'platform-admin-active-session@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e003'::uuid, 'platform-admin-closed-session@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e011'::uuid, 'admin-a@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e012'::uuid, 'admin-host-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e021'::uuid, 'responsible-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e022'::uuid, 'host-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e023'::uuid, 'hse-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e024'::uuid, 'reception-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e025'::uuid, 'security-a1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e031'::uuid, 'host-a2@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e032'::uuid, 'reception-a2@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e033'::uuid, 'security-a2@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e041'::uuid, 'admin-b@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e042'::uuid, 'host-b1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e043'::uuid, 'reception-b1@atrium.test'),
    ('5eed0000-0000-0000-0000-00000000e044'::uuid, 'security-b1@atrium.test')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select
  '00000000-0000-0000-0000-000000000000', a.id, 'authenticated', 'authenticated', a.email,
  extensions.crypt('atrium-local-only', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', '', '', '', '', ''
from a;

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
  from auth.users u
 where u.id::text like '5eed0000-%';

insert into public.platform_admins (user_id) values
  ('5eed0000-0000-0000-0000-00000000e001'),
  ('5eed0000-0000-0000-0000-00000000e002'),
  ('5eed0000-0000-0000-0000-00000000e003');

-- Unit 8 (N1, N2): clients, sites and accounts in one transaction, checked at its commit.
begin;
insert into public.clients (id, name) values
  ('5eed0000-0000-0000-0000-00000000c00a', 'Client A'),
  ('5eed0000-0000-0000-0000-00000000c00b', 'Client B');

insert into public.sites (id, client_id, name, address, time_zone) values
  ('5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a',
   'Brussels office', 'Example street 1, Brussels', 'Europe/Brussels'),
  ('5eed0000-0000-0000-0000-00000000d0a2', '5eed0000-0000-0000-0000-00000000c00a',
   'Bucharest plant', 'Example street 2, Bucharest', 'Europe/Bucharest'),
  ('5eed0000-0000-0000-0000-00000000d0b1', '5eed0000-0000-0000-0000-00000000c00b',
   'Bucharest office', 'Example street 3, Bucharest', 'Europe/Bucharest');

insert into public.users (id, client_id, account_type, display_name, is_client_admin) values
  ('5eed0000-0000-0000-0000-00000000e011', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'Admin A', true),
  ('5eed0000-0000-0000-0000-00000000e012', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'Admin and host A1', true),
  ('5eed0000-0000-0000-0000-00000000e021', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'Responsible A1', false),
  ('5eed0000-0000-0000-0000-00000000e022', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'Host A1', false),
  ('5eed0000-0000-0000-0000-00000000e023', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'HSE A1', false),
  ('5eed0000-0000-0000-0000-00000000e024', '5eed0000-0000-0000-0000-00000000c00a', 'shared', 'Reception A1', false),
  ('5eed0000-0000-0000-0000-00000000e025', '5eed0000-0000-0000-0000-00000000c00a', 'shared', 'Security A1', false),
  ('5eed0000-0000-0000-0000-00000000e031', '5eed0000-0000-0000-0000-00000000c00a', 'individual', 'Host A2', false),
  ('5eed0000-0000-0000-0000-00000000e032', '5eed0000-0000-0000-0000-00000000c00a', 'shared', 'Reception A2', false),
  ('5eed0000-0000-0000-0000-00000000e033', '5eed0000-0000-0000-0000-00000000c00a', 'shared', 'Security A2', false),
  ('5eed0000-0000-0000-0000-00000000e041', '5eed0000-0000-0000-0000-00000000c00b', 'individual', 'Admin B', true),
  ('5eed0000-0000-0000-0000-00000000e042', '5eed0000-0000-0000-0000-00000000c00b', 'individual', 'Host B1', false),
  ('5eed0000-0000-0000-0000-00000000e043', '5eed0000-0000-0000-0000-00000000c00b', 'shared', 'Reception B1', false),
  ('5eed0000-0000-0000-0000-00000000e044', '5eed0000-0000-0000-0000-00000000c00b', 'shared', 'Security B1', false);

insert into public.site_members (user_id, site_id, client_id, is_responsible, is_host, is_hse) values
  ('5eed0000-0000-0000-0000-00000000e012', '5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', false, true, false),
  ('5eed0000-0000-0000-0000-00000000e021', '5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', true, false, false),
  ('5eed0000-0000-0000-0000-00000000e022', '5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', false, true, false),
  ('5eed0000-0000-0000-0000-00000000e023', '5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', false, false, true),
  ('5eed0000-0000-0000-0000-00000000e031', '5eed0000-0000-0000-0000-00000000d0a2', '5eed0000-0000-0000-0000-00000000c00a', false, true, false),
  ('5eed0000-0000-0000-0000-00000000e042', '5eed0000-0000-0000-0000-00000000d0b1', '5eed0000-0000-0000-0000-00000000c00b', false, true, false);

insert into public.site_shared_accounts (site_id, kind, user_id, client_id) values
  ('5eed0000-0000-0000-0000-00000000d0a1', 'reception', '5eed0000-0000-0000-0000-00000000e024', '5eed0000-0000-0000-0000-00000000c00a'),
  ('5eed0000-0000-0000-0000-00000000d0a1', 'security', '5eed0000-0000-0000-0000-00000000e025', '5eed0000-0000-0000-0000-00000000c00a'),
  ('5eed0000-0000-0000-0000-00000000d0a2', 'reception', '5eed0000-0000-0000-0000-00000000e032', '5eed0000-0000-0000-0000-00000000c00a'),
  ('5eed0000-0000-0000-0000-00000000d0a2', 'security', '5eed0000-0000-0000-0000-00000000e033', '5eed0000-0000-0000-0000-00000000c00a'),
  ('5eed0000-0000-0000-0000-00000000d0b1', 'reception', '5eed0000-0000-0000-0000-00000000e043', '5eed0000-0000-0000-0000-00000000c00b'),
  ('5eed0000-0000-0000-0000-00000000d0b1', 'security', '5eed0000-0000-0000-0000-00000000e044', '5eed0000-0000-0000-0000-00000000c00b');
commit;

-- Support sessions: e002 has one open on client A until 4 hours after the reset; e003 has a closed one.
-- An expired session cannot be seeded without disabling the guard; the tests cover it.
insert into public.support_access_sessions (id, client_id, platform_admin_id, reason) values
  ('5eed0000-0000-0000-0000-00000000f001', '5eed0000-0000-0000-0000-00000000c00a',
   '5eed0000-0000-0000-0000-00000000e002', 'Seed: open support session'),
  ('5eed0000-0000-0000-0000-00000000f002', '5eed0000-0000-0000-0000-00000000c00a',
   '5eed0000-0000-0000-0000-00000000e003', 'Seed: closed support session');
update public.support_access_sessions set closed_at = now() where id = '5eed0000-0000-0000-0000-00000000f002';

-- Unit 3 activation: client A has HSE active and Compliance deactivated, in its grace period; client B has
-- Emergency Response active. Visitors is mandatory and has no row. The feature registry is empty in v1.
insert into public.client_modules (client_id, module_code) values
  ('5eed0000-0000-0000-0000-00000000c00a', 'hse'),
  ('5eed0000-0000-0000-0000-00000000c00a', 'compliance'),
  ('5eed0000-0000-0000-0000-00000000c00b', 'emergency_response');
update public.client_modules set is_active = false
 where client_id = '5eed0000-0000-0000-0000-00000000c00a' and module_code = 'compliance';

-- Unit 4 visitor_settings: every client has its settings row from the clients trigger, with the platform
-- defaults. Client A overrides the working hours and the waiting period of the Brussels office and shortens the
-- retention of the Bucharest plant, where office walk-ins are not allowed (unit 12, docs/app.md AA12).
insert into public.visitor_site_settings (site_id, client_id, working_hours_start, working_hours_end, host_wait_minutes)
values ('5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', '07:30', '16:30', 15);
insert into public.visitor_site_settings (site_id, client_id, retention_months, office_walk_ins_allowed)
values ('5eed0000-0000-0000-0000-00000000d0a2', '5eed0000-0000-0000-0000-00000000c00a', 6, false);

-- Unit 5 visitors_people: dev catalogs (a new client gets no default types), visitors with contacts, one anonymized
-- visitor and one identity document per client. The number_hmac values are fixed fake bytes, not the hash of any
-- document.
insert into public.visit_types (id, client_id, code, label, zone, requires_email, requires_company,
                                requires_vehicle_plate, requires_identity_document) values
  ('5eed0000-0000-0000-0000-000000001a01', '5eed0000-0000-0000-0000-00000000c00a', 'visitor', 'Visitor', 'office', false, false, false, false),
  ('5eed0000-0000-0000-0000-000000001a02', '5eed0000-0000-0000-0000-00000000c00a', 'interview', 'Interview candidate', 'office', true, false, false, false),
  ('5eed0000-0000-0000-0000-000000001a03', '5eed0000-0000-0000-0000-00000000c00a', 'delivery', 'Delivery', 'gate', false, true, true, true),
  ('5eed0000-0000-0000-0000-000000001b01', '5eed0000-0000-0000-0000-00000000c00b', 'visitor', 'Visitor', 'office', false, false, false, false);

insert into public.host_refusal_reasons (id, client_id, code, label) values
  ('5eed0000-0000-0000-0000-000000002a01', '5eed0000-0000-0000-0000-00000000c00a', 'not_expected', 'Not expected'),
  ('5eed0000-0000-0000-0000-000000002a02', '5eed0000-0000-0000-0000-00000000c00a', 'wrong_day', 'Wrong day'),
  ('5eed0000-0000-0000-0000-000000002b01', '5eed0000-0000-0000-0000-00000000c00b', 'not_expected', 'Not expected');

-- Unit 11 arrival_writes: the privacy notice of each client, version 1 (fictional text), before the visitors who
-- accepted it (J2: gdpr_consent_version is a version of the notice of the visitor's client).
insert into public.visitor_privacy_notices (client_id, body, created_by) values
  ('5eed0000-0000-0000-0000-00000000c00a', 'Seed: the privacy notice of Client A, version 1 (fictional text).', '5eed0000-0000-0000-0000-00000000e011'),
  ('5eed0000-0000-0000-0000-00000000c00b', 'Seed: the privacy notice of Client B, version 1 (fictional text).', '5eed0000-0000-0000-0000-00000000e041');

insert into public.visitors (id, client_id, first_name, last_name, company_name, preferred_language,
                             gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via) values
  ('5eed0000-0000-0000-0000-00000000aa01', '5eed0000-0000-0000-0000-00000000c00a', 'Ana', 'Example', 'Example Ltd', 'en', 1, now(), 'visitor'),
  ('5eed0000-0000-0000-0000-00000000aa02', '5eed0000-0000-0000-0000-00000000c00a', 'Bogdan', 'Sample', 'Sample Transport', 'ro', 1, now(), 'agent'),
  ('5eed0000-0000-0000-0000-00000000ab01', '5eed0000-0000-0000-0000-00000000c00b', 'Carla', 'Example', null, null, 1, now(), 'agent');
insert into public.visitors (id, client_id, anonymized_at)
values ('5eed0000-0000-0000-0000-00000000aa03', '5eed0000-0000-0000-0000-00000000c00a', now());

insert into public.visitor_contacts (visitor_id, client_id, email, phone) values
  ('5eed0000-0000-0000-0000-00000000aa01', '5eed0000-0000-0000-0000-00000000c00a', 'ana.example@example.test', '+00 000 000 001'),
  ('5eed0000-0000-0000-0000-00000000aa02', '5eed0000-0000-0000-0000-00000000c00a', null, '+00 000 000 002'),
  ('5eed0000-0000-0000-0000-00000000ab01', '5eed0000-0000-0000-0000-00000000c00b', 'carla.example@example.test', null);

insert into public.visitor_identity_documents (id, client_id, visitor_id, type, number_hmac, hmac_key_version) values
  ('5eed0000-0000-0000-0000-000000003a01', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000aa02',
   'drivers_license', decode(repeat('00', 31) || '01', 'hex'), 1),
  ('5eed0000-0000-0000-0000-000000003b01', '5eed0000-0000-0000-0000-00000000c00b', '5eed0000-0000-0000-0000-00000000ab01',
   'passport', decode(repeat('00', 31) || '02', 'hex'), 1);

-- Unit 6 visitors_visits. Client A, Brussels office: a future visit, a three-day visit that starts today, a cancelled
-- visit and a gate walk-in; client B: a visitor awaiting the host. Dates are relative to the reset day, site-local.
-- Each step runs as the account that makes it in the app (request.jwt.claims), so the triggers walk the real
-- transitions; link tokens are written as server code (no JWT), with fixed fake hashes. Expired and no_show need
-- time to pass and are left to the tests.
insert into public.visitors (id, client_id, first_name, last_name, preferred_language,
                             gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via) values
  ('5eed0000-0000-0000-0000-00000000aa04', '5eed0000-0000-0000-0000-00000000c00a', 'Dana', 'Sample', 'fr', 1, now(), 'visitor');
insert into public.visitor_contacts (visitor_id, client_id, email, phone) values
  ('5eed0000-0000-0000-0000-00000000aa04', '5eed0000-0000-0000-0000-00000000c00a', 'dana.sample@example.test', null);

-- Host A1 invites Ana for the day after tomorrow.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e022", "role": "authenticated"}', false);
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           expected_start_time, expected_end_time, created_by)
select '5eed0000-0000-0000-0000-000000004a01', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
       '5eed0000-0000-0000-0000-000000001a01', '5eed0000-0000-0000-0000-00000000e022', 'Seed: project meeting',
       d + 2, d + 2, '10:00', '12:00', '5eed0000-0000-0000-0000-00000000e022'
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id) values
  ('5eed0000-0000-0000-0000-000000005a01', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000004a01', '5eed0000-0000-0000-0000-00000000aa01');

-- Responsible A1 plans a three-day visit from today with host A1, for Ana and Dana.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e021", "role": "authenticated"}', false);
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           created_by)
select '5eed0000-0000-0000-0000-000000004a02', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
       '5eed0000-0000-0000-0000-000000001a01', '5eed0000-0000-0000-0000-00000000e022', 'Seed: audit week',
       d, d + 2, '5eed0000-0000-0000-0000-00000000e021'
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id) values
  ('5eed0000-0000-0000-0000-000000005a02', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000004a02', '5eed0000-0000-0000-0000-00000000aa01'),
  ('5eed0000-0000-0000-0000-000000005a03', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000004a02', '5eed0000-0000-0000-0000-00000000aa04');

-- Admin A creates an office visit in five days with admin-and-host A1, for Dana; it is cancelled below.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e011", "role": "authenticated"}', false);
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           expected_start_time, expected_end_time, created_by)
select '5eed0000-0000-0000-0000-000000004a03', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
       '5eed0000-0000-0000-0000-000000001a01', '5eed0000-0000-0000-0000-00000000e012', 'Seed: supplier review',
       d + 5, d + 5, '14:00', '15:00', '5eed0000-0000-0000-0000-00000000e011'
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id) values
  ('5eed0000-0000-0000-0000-000000005a04', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000004a03', '5eed0000-0000-0000-0000-00000000aa04');

-- Server code issues the pre-registration links of the two future visits; the database sets expires_at.
select set_config('request.jwt.claims', '', false);
insert into public.participant_access_tokens (id, client_id, participant_id, purpose, token_hash) values
  ('5eed0000-0000-0000-0000-000000007a01', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-000000005a01',
   'pre_registration', decode(repeat('00', 31) || 'a1', 'hex')),
  ('5eed0000-0000-0000-0000-000000007a02', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-000000005a04',
   'pre_registration', decode(repeat('00', 31) || 'a2', 'hex'));

-- Admin A cancels its visit: Dana becomes cancelled and her link is revoked.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e011", "role": "authenticated"}', false);
update public.visits set cancelled_at = now() where id = '5eed0000-0000-0000-0000-000000004a03';

-- Reception A1 starts the arrivals of the three-day visit and notifies the host.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e024", "role": "authenticated"}', false);
insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date)
select x.id, '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1', x.participant_id, d
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d,
       (values ('5eed0000-0000-0000-0000-000000006a01'::uuid, '5eed0000-0000-0000-0000-000000005a02'::uuid),
               ('5eed0000-0000-0000-0000-000000006a02'::uuid, '5eed0000-0000-0000-0000-000000005a03'::uuid)) x (id, participant_id);
update public.visit_arrivals set status = 'awaiting_host'
 where id in ('5eed0000-0000-0000-0000-000000006a01', '5eed0000-0000-0000-0000-000000006a02');

-- Host A1 approves Ana and refuses Dana.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e022", "role": "authenticated"}', false);
update public.visit_arrivals set status = 'approved' where id = '5eed0000-0000-0000-0000-000000006a01';
insert into public.participant_refusals (participant_id, client_id, site_id, arrival_id, reason_id) values
  ('5eed0000-0000-0000-0000-000000005a03', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000006a02', '5eed0000-0000-0000-0000-000000002a01');

-- Reception A1 checks Ana in: she gets her badge and stays on site.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e024", "role": "authenticated"}', false);
update public.visit_arrivals set status = 'checked_in' where id = '5eed0000-0000-0000-0000-000000006a01';

-- Security A1 registers a walk-in delivery for Bogdan at the gate and notifies host A1.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e025", "role": "authenticated"}', false);
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           created_by)
select '5eed0000-0000-0000-0000-000000004a04', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
       '5eed0000-0000-0000-0000-000000001a03', '5eed0000-0000-0000-0000-00000000e022', 'Seed: pallet delivery',
       d, d, '5eed0000-0000-0000-0000-00000000e025'
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id, company_name, vehicle_plate) values
  ('5eed0000-0000-0000-0000-000000005a05', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
   '5eed0000-0000-0000-0000-000000004a04', '5eed0000-0000-0000-0000-00000000aa02', 'Sample Transport', 'SEED-001');
insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date)
select '5eed0000-0000-0000-0000-000000006a03', '5eed0000-0000-0000-0000-00000000c00a', '5eed0000-0000-0000-0000-00000000d0a1',
       '5eed0000-0000-0000-0000-000000005a05', d
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;
update public.visit_arrivals set status = 'awaiting_host' where id = '5eed0000-0000-0000-0000-000000006a03';

-- Host A1 approves the delivery; security checks Bogdan in and out, so he is checked out for good.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e022", "role": "authenticated"}', false);
update public.visit_arrivals set status = 'approved' where id = '5eed0000-0000-0000-0000-000000006a03';
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e025", "role": "authenticated"}', false);
update public.visit_arrivals set status = 'checked_in' where id = '5eed0000-0000-0000-0000-000000006a03';
update public.visit_arrivals set status = 'checked_out', checkout_method = 'staff'
 where id = '5eed0000-0000-0000-0000-000000006a03';

-- Client B: reception B1 registers Carla for host B1 today and notifies the host, who has not answered yet.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e043", "role": "authenticated"}', false);
insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
                           expected_start_time, expected_end_time, created_by)
select '5eed0000-0000-0000-0000-000000004b01', '5eed0000-0000-0000-0000-00000000c00b', '5eed0000-0000-0000-0000-00000000d0b1',
       '5eed0000-0000-0000-0000-000000001b01', '5eed0000-0000-0000-0000-00000000e042', 'Seed: contract signing',
       d, d, '09:00', '11:00', '5eed0000-0000-0000-0000-00000000e043'
  from private.site_today('5eed0000-0000-0000-0000-00000000d0b1') d;
insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id) values
  ('5eed0000-0000-0000-0000-000000005b01', '5eed0000-0000-0000-0000-00000000c00b', '5eed0000-0000-0000-0000-00000000d0b1',
   '5eed0000-0000-0000-0000-000000004b01', '5eed0000-0000-0000-0000-00000000ab01');
insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date)
select '5eed0000-0000-0000-0000-000000006b01', '5eed0000-0000-0000-0000-00000000c00b', '5eed0000-0000-0000-0000-00000000d0b1',
       '5eed0000-0000-0000-0000-000000005b01', d
  from private.site_today('5eed0000-0000-0000-0000-00000000d0b1') d;
update public.visit_arrivals set status = 'awaiting_host' where id = '5eed0000-0000-0000-0000-000000006b01';

-- Unit 10 visit_writes: admins A and B now require a company for the Visitor type; the participants above keep
-- theirs without one (not retroactive). Host A1 schedules a demo for tomorrow through create_visit: Ana is found by
-- her email and her company becomes the one given; Eva, without an email, is a new visitor. Its ids are random.
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e011", "role": "authenticated"}', false);
update public.visit_types set requires_company = true where id = '5eed0000-0000-0000-0000-000000001a01';
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e041", "role": "authenticated"}', false);
update public.visit_types set requires_company = true where id = '5eed0000-0000-0000-0000-000000001b01';
select set_config('request.jwt.claims', '{"sub": "5eed0000-0000-0000-0000-00000000e022", "role": "authenticated"}', false);
select public.create_visit('5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-000000001a01',
                           '5eed0000-0000-0000-0000-00000000e022', 'Seed: product demo', d + 1, d + 1,
                           '[{"email": " Ana.Example@example.test", "company_name": "Example Group"},
                             {"first_name": "Eva", "last_name": "Sample", "company_name": "Sample Studio",
                              "phone": "+00 000 000 005"}]', '09:30', '11:00')
  from private.site_today('5eed0000-0000-0000-0000-00000000d0a1') d;

select set_config('request.jwt.claims', '', false);
