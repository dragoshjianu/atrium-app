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
-- retention of the Bucharest plant.
insert into public.visitor_site_settings (site_id, client_id, working_hours_start, working_hours_end, host_wait_minutes)
values ('5eed0000-0000-0000-0000-00000000d0a1', '5eed0000-0000-0000-0000-00000000c00a', '07:30', '16:30', 15);
insert into public.visitor_site_settings (site_id, client_id, retention_months)
values ('5eed0000-0000-0000-0000-00000000d0a2', '5eed0000-0000-0000-0000-00000000c00a', 6);

-- Unit 5 visitors_people: dev catalogs (a new client gets no default types), visitors with contacts, one anonymized
-- visitor and one identity document per client. The number_hmac values are fixed fake bytes, not the hash of any
-- document.
insert into public.visit_types (id, client_id, code, label, zone, requires_email, requires_company,
                                requires_vehicle_plate, requires_identity_document) values
  ('5eed0000-0000-0000-0000-000000001a01', '5eed0000-0000-0000-0000-00000000c00a', 'visitor', 'Visitor', 'office', false, true, false, false),
  ('5eed0000-0000-0000-0000-000000001a02', '5eed0000-0000-0000-0000-00000000c00a', 'interview', 'Interview candidate', 'office', true, false, false, false),
  ('5eed0000-0000-0000-0000-000000001a03', '5eed0000-0000-0000-0000-00000000c00a', 'delivery', 'Delivery', 'gate', false, true, true, true),
  ('5eed0000-0000-0000-0000-000000001b01', '5eed0000-0000-0000-0000-00000000c00b', 'visitor', 'Visitor', 'office', false, true, false, false);

insert into public.host_refusal_reasons (id, client_id, code, label) values
  ('5eed0000-0000-0000-0000-000000002a01', '5eed0000-0000-0000-0000-00000000c00a', 'not_expected', 'Not expected'),
  ('5eed0000-0000-0000-0000-000000002a02', '5eed0000-0000-0000-0000-00000000c00a', 'wrong_day', 'Wrong day'),
  ('5eed0000-0000-0000-0000-000000002b01', '5eed0000-0000-0000-0000-00000000c00b', 'not_expected', 'Not expected');

insert into public.visitors (id, client_id, first_name, last_name, company_name, preferred_language,
                             gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via) values
  ('5eed0000-0000-0000-0000-00000000aa01', '5eed0000-0000-0000-0000-00000000c00a', 'Ana', 'Example', 'Example Ltd', 'en', 'v1', now(), 'visitor'),
  ('5eed0000-0000-0000-0000-00000000aa02', '5eed0000-0000-0000-0000-00000000c00a', 'Bogdan', 'Sample', 'Sample Transport', 'ro', 'v1', now(), 'agent'),
  ('5eed0000-0000-0000-0000-00000000ab01', '5eed0000-0000-0000-0000-00000000c00b', 'Carla', 'Example', null, null, null, null, null);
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
