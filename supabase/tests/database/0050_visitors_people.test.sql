-- Unit 5 visitors_people: visit_types, host_refusal_reasons, visitors, visitor_contacts and
-- visitor_identity_documents (CHECKs, immutable code and zone, updated_at, read and write policies, cascade, audit).
-- Test accounts use the prefix 50000000- (the seed uses another one) and everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
\ir _tests_helpers.psql
select plan(75);

-- Short ids: c = clients, d = sites, e = accounts, f = support sessions, 1 = visit types, 2 = refusal reasons,
-- a = visitors, 3 = identity documents.
create function pg_temp.id(p text) returns uuid language sql immutable
as $$ select ('50000000-0000-0000-0000-00000000' || p)::uuid $$;

-- What the current account sees of the test rows, as sorted labels: t visit types, r refusal reasons, v visitors,
-- c contacts (by visitor), k identity documents.
create function pg_temp.seen() returns text language sql
as $$ select coalesce(string_agg(x, ' ' order by x collate "C"), '') from (
         select 't' || right(id::text, 4) as x from public.visit_types where id::text like '50000000-%'
         union all
         select 'r' || right(id::text, 4) from public.host_refusal_reasons where id::text like '50000000-%'
         union all
         select 'v' || right(id::text, 4) from public.visitors where id::text like '50000000-%'
         union all
         select 'c' || right(visitor_id::text, 4) from public.visitor_contacts where visitor_id::text like '50000000-%'
         union all
         select 'k' || right(id::text, 4) from public.visitor_identity_documents where id::text like '50000000-%') s $$;

-- Rows changed by the current account (RLS filters silently on update and delete).
create function pg_temp.upd_type(p text) returns int language sql
as $$ with u as (update public.visit_types set label = label || '.' where id = pg_temp.id(p) returning 1)
      select count(*)::int from u $$;
create function pg_temp.del_type(p text) returns int language sql
as $$ with u as (delete from public.visit_types where id = pg_temp.id(p) returning 1) select count(*)::int from u $$;
create function pg_temp.upd_reason(p text) returns int language sql
as $$ with u as (update public.host_refusal_reasons set label = label || '.' where id = pg_temp.id(p) returning 1)
      select count(*)::int from u $$;
create function pg_temp.del_reason(p text) returns int language sql
as $$ with u as (delete from public.host_refusal_reasons where id = pg_temp.id(p) returning 1)
      select count(*)::int from u $$;
create function pg_temp.upd_type_code(p_client text, p_code text) returns int language sql
as $$ with u as (update public.visit_types set label = label || '.'
                  where client_id = pg_temp.id(p_client) and code = p_code returning 1) select count(*)::int from u $$;
create function pg_temp.del_type_code(p_client text, p_code text) returns int language sql
as $$ with u as (delete from public.visit_types where client_id = pg_temp.id(p_client) and code = p_code returning 1)
      select count(*)::int from u $$;
create function pg_temp.upd_reason_code(p_client text, p_code text) returns int language sql
as $$ with u as (update public.host_refusal_reasons set label = label || '.'
                  where client_id = pg_temp.id(p_client) and code = p_code returning 1) select count(*)::int from u $$;
create function pg_temp.del_reason_code(p_client text, p_code text) returns int language sql
as $$ with u as (delete from public.host_refusal_reasons where client_id = pg_temp.id(p_client) and code = p_code returning 1)
      select count(*)::int from u $$;
create function pg_temp.del_visitor(p text) returns int language sql
as $$ with u as (delete from public.visitors where id = pg_temp.id(p) returning 1) select count(*)::int from u $$;

-- Catalog: grants, functions, policies
select is(
  (select jsonb_object_agg(t, (select coalesce(jsonb_agg(p order by p), '[]'::jsonb)
                                 from unnest(array['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']) as p
                                where has_table_privilege('authenticated', 'public.' || t, p)))
     from unnest(array['visit_types', 'host_refusal_reasons', 'visitors', 'visitor_contacts',
                       'visitor_identity_documents']) as t),
  '{"visit_types": ["DELETE", "SELECT"], "host_refusal_reasons": ["DELETE", "SELECT"], "visitors": ["DELETE", "SELECT"],
    "visitor_contacts": ["SELECT"], "visitor_identity_documents": ["SELECT"]}'::jsonb,
  'authenticated has SELECT on the five tables and DELETE on the catalogs and visitors at table level'
);
select is(
  (select jsonb_object_agg(t || ' ' || p, (select coalesce(jsonb_agg(a.attname::text order by a.attname::text collate "C"), '[]'::jsonb)
                                             from pg_catalog.pg_attribute a
                                            where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped
                                              and has_column_privilege('authenticated', ('public.' || t)::regclass, a.attnum, p)))
     from unnest(array['visit_types', 'host_refusal_reasons', 'visitors', 'visitor_contacts',
                       'visitor_identity_documents']) as t
    cross join unnest(array['INSERT', 'UPDATE']) as p),
  '{"visit_types INSERT": ["client_id", "code", "is_active", "label", "requires_company", "requires_email", "requires_identity_document", "requires_phone", "requires_vehicle_plate", "zone"],
    "visit_types UPDATE": ["is_active", "label", "requires_company", "requires_email", "requires_identity_document", "requires_phone", "requires_vehicle_plate"],
    "host_refusal_reasons INSERT": ["client_id", "code", "is_active", "label"],
    "host_refusal_reasons UPDATE": ["is_active", "label"],
    "visitors INSERT": [], "visitors UPDATE": [],
    "visitor_contacts INSERT": [], "visitor_contacts UPDATE": [],
    "visitor_identity_documents INSERT": [], "visitor_identity_documents UPDATE": []}'::jsonb,
  'authenticated inserts and updates only the catalog columns; code and zone are not updatable; nothing on the people tables'
);
select is_empty(
  $$ select t || ' ' || r from unnest(array['visit_types', 'host_refusal_reasons', 'visitors', 'visitor_contacts',
                                            'visitor_identity_documents']) as t
      cross join unnest(array['anon', 'service_role']) as r
      where has_any_column_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege(r, 'public.' || t, 'DELETE, TRUNCATE, TRIGGER') $$,
  'anon and service_role have no privilege on the five tables'
);
select results_eq(
  $$ select r::text, has_function_privilege(r, 'private.is_host()', 'EXECUTE'),
            has_function_privilege(r, 'private.catalog_code_immutable()', 'EXECUTE'),
            has_function_privilege(r, 'private.set_updated_at()', 'EXECUTE')
       from unnest(array['anon', 'authenticated', 'service_role']) as r order by 1 $$,
  $$ values ('anon', false, false, false), ('authenticated', true, false, false), ('service_role', false, false, false) $$,
  'only authenticated executes is_host; no API role executes the trigger functions of this unit'
);
select results_eq(
  $$ select p.oid::regprocedure::text, p.prosecdef, p.provolatile::text from pg_catalog.pg_proc p
      where p.proname in ('is_host', 'catalog_code_immutable', 'set_updated_at')
      order by p.proname collate "C" $$,
  $$ values ('private.catalog_code_immutable()', false, 'v'), ('private.is_host()', true, 's'),
            ('private.set_updated_at()', false, 'v') $$,
  'is_host is STABLE SECURITY DEFINER; the trigger functions are SECURITY INVOKER'
);
select is(
  (select string_agg(tablename || ' ' || cmd || ' ' || roles::text, ', '
                     order by tablename::text collate "C", cmd::text collate "C")
     from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('visit_types', 'host_refusal_reasons', 'visitors', 'visitor_contacts', 'visitor_identity_documents')),
  'host_refusal_reasons DELETE {authenticated}, host_refusal_reasons INSERT {authenticated}, '
  || 'host_refusal_reasons SELECT {authenticated}, host_refusal_reasons UPDATE {authenticated}, '
  || 'visit_types DELETE {authenticated}, visit_types INSERT {authenticated}, visit_types SELECT {authenticated}, '
  || 'visit_types UPDATE {authenticated}, visitor_contacts SELECT {authenticated}, '
  || 'visitor_identity_documents SELECT {authenticated}, visitors DELETE {authenticated}, visitors SELECT {authenticated}',
  'one policy per command, for authenticated only; no insert or update policy on the people tables'
);

-- Test data, written by the session role with no user
select tests.create_user(pg_temp.id(x), 't50-' || x || '@atrium.test')
  from unnest(array['e001', 'e002', 'e003', 'e011', 'e012', 'e021', 'e022', 'e023', 'e024', 'e025',
                    'e031', 'e041', 'e052']) as x;
insert into public.platform_admins (user_id) values (pg_temp.id('e001')), (pg_temp.id('e002')), (pg_temp.id('e003'));
insert into public.clients (id, name) values (pg_temp.id('c00a'), 'Test client A'), (pg_temp.id('c00b'), 'Test client B');
select is_empty(
  $$ select 1 from public.visit_types where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b'))
     union all select 1 from public.host_refusal_reasons where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b')) $$,
  'a new client gets no default visit types and no refusal reasons'
);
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

insert into public.visit_types (id, client_id, code, label, zone, requires_email) values
  (pg_temp.id('1a01'), pg_temp.id('c00a'), 'visitor', 'Visitor', 'office', true),
  (pg_temp.id('1a02'), pg_temp.id('c00a'), 'delivery', 'Delivery', 'gate', false),
  (pg_temp.id('1b01'), pg_temp.id('c00b'), 'visitor', 'Visitor', 'office', false);
insert into public.host_refusal_reasons (id, client_id, code, label) values
  (pg_temp.id('2a01'), pg_temp.id('c00a'), 'not_expected', 'Not expected'),
  (pg_temp.id('2b01'), pg_temp.id('c00b'), 'not_expected', 'Not expected');
insert into public.visitor_privacy_notices (client_id, body, created_by) values (pg_temp.id('c00a'), 'Notice 50', pg_temp.id('e011'));
insert into public.visitors (id, client_id, first_name, last_name, company_name, preferred_language,
                             gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via) values
  (pg_temp.id('aa01'), pg_temp.id('c00a'), 'Test', 'Person One', 'Example Ltd', 'en', 1, now(), 'visitor'),
  (pg_temp.id('aa02'), pg_temp.id('c00a'), 'Test', 'Person Two', 'Example Ltd', null, null, null, null),
  (pg_temp.id('aa03'), pg_temp.id('c00a'), 'Test', 'Person Three', null, null, null, null, null),
  (pg_temp.id('ab01'), pg_temp.id('c00b'), 'Test', 'Person Four', null, null, null, null, null);
insert into public.visitor_contacts (visitor_id, client_id, email, phone, created_at, updated_at) values
  (pg_temp.id('aa01'), pg_temp.id('c00a'), '  Person.One@Example.TEST ', '+00 000 001',
   now() - interval '1 day', now() - interval '1 day');
insert into public.visitor_identity_documents (id, client_id, visitor_id, type, number_hmac, hmac_key_version) values
  (pg_temp.id('3a01'), pg_temp.id('c00a'), pg_temp.id('aa01'), 'id_card', decode(repeat('a1', 32), 'hex'), 1),
  (pg_temp.id('3b01'), pg_temp.id('c00b'), pg_temp.id('ab01'), 'passport', decode(repeat('b1', 32), 'hex'), 1);

-- CHECKs, defaults and the generated column
select throws_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00a'), 'yard', 'Yard', 'yard') $$,
  '23514', null, 'a visit type zone is office or gate'
);
select throws_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00a'), 'visitor', 'Again', 'office') $$,
  '23505', null, 'a visit type code is unique per client'
);
select throws_ok(
  $$ insert into public.host_refusal_reasons (client_id, code, label) values (pg_temp.id('c00a'), 'not_expected', 'Again') $$,
  '23505', null, 'a refusal reason code is unique per client'
);
select throws_ok(
  $$ insert into public.visitors (client_id, first_name) values (pg_temp.id('c00a'), 'Only') $$,
  '23514', null, 'a visitor that is not anonymized has a first and a last name'
);
select throws_ok(
  $$ insert into public.visitors (client_id, first_name, last_name, gdpr_consent_version)
     values (pg_temp.id('c00a'), 'Test', 'Partial', 1) $$,
  '23514', null, 'GDPR consent is recorded whole or not at all'
);
select throws_ok(
  $$ insert into public.visitors (client_id, first_name, last_name, gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via)
     values (pg_temp.id('c00a'), 'Test', 'Kiosk', 1, now(), 'kiosk') $$,
  '23514', null, 'gdpr_accepted_via is visitor or agent'
);
select throws_ok(
  $$ update public.visitors set anonymized_at = now(), first_name = null, last_name = null where id = pg_temp.id('aa02') $$,
  '23514', null, 'a half-done anonymization (company kept) is rejected'
);
select lives_ok(
  $$ update public.visitors set anonymized_at = now(), first_name = null, last_name = null, company_name = null
      where id = pg_temp.id('aa02') $$,
  'a complete anonymization clears the names and the company'
);
select throws_ok(
  $$ update public.visitors set first_name = 'Back' where id = pg_temp.id('aa02') $$,
  '23514', null, 'an anonymized visitor gets no name back'
);
select ok(
  (select v.last_activity_at is not null and v.updated_at is not null and d.last_entered_at is not null
     from public.visitors v join public.visitor_identity_documents d on d.visitor_id = v.id
    where v.id = pg_temp.id('aa01')),
  'last_activity_at, updated_at and last_entered_at default to the insert time'
);
select is(
  (select email_normalized from public.visitor_contacts where visitor_id = pg_temp.id('aa01')),
  'person.one@example.test',
  'email_normalized is the trimmed, lower-cased email'
);
select throws_ok(
  $$ insert into public.visitor_contacts (visitor_id, client_id) values (pg_temp.id('aa03'), pg_temp.id('c00a')) $$,
  '23514', null, 'a contacts row holds an email or a phone'
);
select throws_ok(
  $$ insert into public.visitor_contacts (visitor_id, client_id, email) values (pg_temp.id('aa03'), pg_temp.id('c00a'), 'PERSON.ONE@example.test') $$,
  '23505', null, 'an email belongs to one visitor per client, case and spaces ignored'
);
select lives_ok(
  $$ insert into public.visitor_contacts (visitor_id, client_id, email) values (pg_temp.id('ab01'), pg_temp.id('c00b'), 'person.one@example.test');
     insert into public.visitor_contacts (visitor_id, client_id, phone) values (pg_temp.id('aa03'), pg_temp.id('c00a'), '+00 000 003') $$,
  'the same email at another client is another visitor; a phone-only row needs no email'
);
select throws_ok(
  $$ insert into public.visitor_contacts (visitor_id, client_id, phone) values (pg_temp.id('aa02'), pg_temp.id('c00b'), '+00') $$,
  '23503', null, 'a contacts row belongs to the client of its visitor'
);
select throws_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type, number_hmac, hmac_key_version)
     values (pg_temp.id('c00a'), pg_temp.id('aa03'), 'id_card', decode('a1b2', 'hex'), 1) $$,
  '23514', null, 'number_hmac is 32 bytes'
);
select throws_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type, number_hmac)
     values (pg_temp.id('c00a'), pg_temp.id('aa03'), 'id_card', decode(repeat('c3', 32), 'hex')) $$,
  '23514', null, 'number_hmac and hmac_key_version are set together'
);
select throws_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type) values (pg_temp.id('c00a'), pg_temp.id('aa03'), 'visa') $$,
  '23514', null, 'the document type is id_card, drivers_license or passport'
);
select throws_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type, number_hmac, hmac_key_version)
     values (pg_temp.id('c00a'), pg_temp.id('aa03'), 'id_card', decode(repeat('a1', 32), 'hex'), 2) $$,
  '23505', null, 'a document hash is unique per client and type'
);
select lives_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type, number_hmac, hmac_key_version)
     values (pg_temp.id('c00b'), pg_temp.id('ab01'), 'id_card', decode(repeat('a1', 32), 'hex'), 1);
     insert into public.visitor_identity_documents (client_id, visitor_id, type) values
       (pg_temp.id('c00a'), pg_temp.id('aa03'), 'id_card'), (pg_temp.id('c00a'), pg_temp.id('aa03'), 'id_card') $$,
  'the same hash at another client is allowed, and emptied rows do not collide'
);

-- Immutable code and zone, ownership, updated_at
select throws_ok(
  $$ update public.visit_types set code = 'guest' where id = pg_temp.id('1a01') $$,
  '23514', null, 'a visit type code cannot change'
);
select throws_ok(
  $$ update public.visit_types set zone = 'gate' where id = pg_temp.id('1a01') $$,
  '23514', null, 'a visit type zone cannot change'
);
select throws_ok(
  $$ update public.host_refusal_reasons set code = 'other' where id = pg_temp.id('2a01') $$,
  '23514', null, 'a refusal reason code cannot change'
);
select lives_ok(
  $$ update public.visit_types set label = 'Guest', is_active = false, requires_phone = true where id = pg_temp.id('1a02');
     update public.host_refusal_reasons set label = 'Unknown visitor', is_active = false where id = pg_temp.id('2a01') $$,
  'label, is_active and the requires flags stay editable'
);
select throws_ok(
  $$ update public.visitors set client_id = pg_temp.id('c00b') where id = pg_temp.id('aa03') $$,
  '23514', null, 'a visitor never changes client'
);
update public.visitor_contacts set email = email where visitor_id = pg_temp.id('aa01');
select is(
  (select (c.updated_at < now())::text || '/' || (select count(*) from public.audit_log a
                                                    where a.entity_table = 'visitor_contacts' and a.action = 'update'
                                                      and a.entity_id = pg_temp.id('aa01')::text)
     from public.visitor_contacts c where c.visitor_id = pg_temp.id('aa01')),
  'true/0',
  'an update that changes nothing keeps updated_at and writes no audit entry'
);
update public.visitor_contacts set phone = '+00 000 009' where visitor_id = pg_temp.id('aa01');
select is(
  (select (c.updated_at = now())::text || '/' || (select count(*) from public.audit_log a
                                                    where a.entity_table = 'visitor_contacts' and a.action = 'update'
                                                      and a.entity_id = pg_temp.id('aa01')::text)
     from public.visitor_contacts c where c.visitor_id = pg_temp.id('aa01')),
  'true/1',
  'a change moves updated_at and is audited'
);
-- Back to the base data for the policy tests: one document per client, contacts of aa01 and aa03 only.
delete from public.visitor_identity_documents
 where client_id in (pg_temp.id('c00a'), pg_temp.id('c00b')) and id not in (pg_temp.id('3a01'), pg_temp.id('3b01'));
delete from public.visitor_contacts where visitor_id = pg_temp.id('ab01');

-- Read policies, per actor
select tests.authenticate_as(pg_temp.id('e001'));
select is(pg_temp.seen(), '', 'platform admin without a support session sees nothing');
select tests.authenticate_as(pg_temp.id('e002'));
select is(pg_temp.seen(), 'caa01 caa03 k3a01 r2a01 t1a01 t1a02 vaa01 vaa02 vaa03',
  'platform admin with an active session sees all of client A');
select tests.authenticate_as(pg_temp.id('e003'));
select is(pg_temp.seen(), '', 'platform admin with an expired session sees nothing');
select tests.authenticate_as(pg_temp.id('e011'));
select is(pg_temp.seen(), 'caa01 caa03 k3a01 r2a01 t1a01 t1a02 vaa01 vaa02 vaa03', 'client-admin sees all of the client');
select tests.authenticate_as(pg_temp.id('e012'));
select is(pg_temp.seen(), 'caa01 caa03 k3a01 r2a01 t1a01 t1a02 vaa01 vaa02 vaa03',
  'client-admin who is also a host of one site sees all of the client');
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.seen(), 'r2a01 t1a01 t1a02', 'site-responsible: visit types and refusal reasons, no people yet');
select tests.authenticate_as(pg_temp.id('e022'));
select is(pg_temp.seen(), 'r2a01 t1a01 t1a02', 'host: visit types and refusal reasons, no people yet');
select tests.authenticate_as(pg_temp.id('e023'));
select is(pg_temp.seen(), 't1a01 t1a02', 'hse account: visit types only');
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.seen(), 't1a01 t1a02', 'reception account: visit types only, no refusal reasons');
select tests.authenticate_as(pg_temp.id('e025'));
select is(pg_temp.seen(), 't1a01 t1a02', 'security account: visit types only, no refusal reasons');
select tests.authenticate_as(pg_temp.id('e031'));
select is(pg_temp.seen(), 'r2a01 t1a01 t1a02', 'host of another site of the client: the client catalogs');
select tests.authenticate_as(pg_temp.id('e041'));
select is(pg_temp.seen(), 'r2b01 t1b01', 'host of another client: only that client''s catalogs');
select tests.authenticate_as(pg_temp.id('e052'));
select is(pg_temp.seen(), 't1a01 t1a02', 'account of the client with no site: visit types only');
select tests.clear_auth();
set local role anon;
select throws_ok($$ select 1 from public.visit_types $$, '42501', null, 'anon cannot read visit_types');
reset role;

-- Write policies
select tests.authenticate_as(pg_temp.id('e011'));
select lives_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00a'), 'audit', 'Auditor', 'office');
     insert into public.host_refusal_reasons (client_id, code, label) values (pg_temp.id('c00a'), 'other', 'Other') $$,
  'client-admin inserts a visit type and a refusal reason for the client'
);
select throws_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00b'), 'audit', 'Auditor', 'office') $$,
  '42501', null, 'client-admin cannot insert a visit type for another client'
);
select throws_ok(
  $$ insert into public.host_refusal_reasons (client_id, code, label) values (pg_temp.id('c00b'), 'other', 'Other') $$,
  '42501', null, 'client-admin cannot insert a refusal reason for another client'
);
select is(pg_temp.upd_type_code('c00a', 'audit') || '/' || pg_temp.upd_type('1b01') || '/'
          || pg_temp.upd_reason_code('c00a', 'other') || '/' || pg_temp.upd_reason('2b01'), '1/0/1/0',
  'client-admin updates the client''s catalogs only');
select throws_ok(
  $$ update public.visit_types set zone = 'gate' where client_id = pg_temp.id('c00a') and code = 'audit' $$,
  '42501', null, 'client-admin cannot update a zone (no column privilege)'
);
select is(pg_temp.del_type_code('c00a', 'audit') || '/' || pg_temp.del_type('1b01') || '/'
          || pg_temp.del_reason_code('c00a', 'other') || '/' || pg_temp.del_reason('2b01'), '1/0/1/0',
  'client-admin deletes the client''s catalog entries only');
select throws_ok(
  $$ insert into public.visitors (client_id, first_name, last_name) values (pg_temp.id('c00a'), 'Test', 'New') $$,
  '42501', null, 'client-admin cannot insert a visitor in this unit'
);
select throws_ok(
  $$ insert into public.visitor_contacts (visitor_id, client_id, phone) values (pg_temp.id('aa02'), pg_temp.id('c00a'), '+00') $$,
  '42501', null, 'client-admin cannot insert contacts'
);
select throws_ok(
  $$ insert into public.visitor_identity_documents (client_id, visitor_id, type) values (pg_temp.id('c00a'), pg_temp.id('aa02'), 'passport') $$,
  '42501', null, 'client-admin cannot insert identity documents'
);
select throws_ok(
  $$ update public.visitors set preferred_language = 'fr' where id = pg_temp.id('aa01') $$,
  '42501', null, 'client-admin cannot update a visitor in this unit'
);
select is(pg_temp.del_visitor('ab01'), 0, 'client-admin cannot delete a visitor of another client');
select is(pg_temp.del_visitor('aa01'), 1, 'client-admin deletes a visitor of the client');
select tests.clear_auth();
select is(
  (select count(*)::int from public.visitor_contacts where visitor_id = pg_temp.id('aa01'))
  + (select count(*)::int from public.visitor_identity_documents where visitor_id = pg_temp.id('aa01')),
  0,
  'the visitor''s contacts and documents go with it'
);
select tests.authenticate_as(pg_temp.id('e002'));
select throws_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00a'), 'support', 'Support', 'office') $$,
  '42501', null, 'platform admin with a support session cannot insert a visit type'
);
select is(pg_temp.upd_type('1a01') + pg_temp.del_reason('2a01') + pg_temp.del_visitor('aa03'), 0,
  'platform admin with a support session: read only');
select tests.authenticate_as(pg_temp.id('e021'));
select throws_ok(
  $$ insert into public.visit_types (client_id, code, label, zone) values (pg_temp.id('c00a'), 'site', 'Site', 'office') $$,
  '42501', null, 'site-responsible cannot insert a visit type'
);
select is(pg_temp.upd_type('1a01') + pg_temp.upd_reason('2a01') + pg_temp.del_type('1a02') + pg_temp.del_visitor('aa03'), 0,
  'site-responsible: no update or delete');
-- Unit 6 will let site accounts read visitors through their visits; the delete policy must still refuse them.
select tests.clear_auth();
create policy tmp_unit6_read on public.visitors for select to authenticated using (true);
select tests.authenticate_as(pg_temp.id('e021'));
select is(pg_temp.del_visitor('aa03'), 0, 'site-responsible cannot delete a visitor, even once it can read it');
select tests.clear_auth();
drop policy tmp_unit6_read on public.visitors;
select tests.authenticate_as(pg_temp.id('e022'));
select throws_ok(
  $$ insert into public.host_refusal_reasons (client_id, code, label) values (pg_temp.id('c00a'), 'host', 'Host') $$,
  '42501', null, 'host cannot insert a refusal reason'
);
select is(pg_temp.upd_reason('2a01') + pg_temp.del_reason('2a01'), 0, 'host: no update or delete of refusal reasons');
select tests.authenticate_as(pg_temp.id('e024'));
select is(pg_temp.upd_type('1a01') + pg_temp.del_type('1a01') + pg_temp.del_visitor('aa03'), 0,
  'reception account: no update or delete');
select tests.clear_auth();

-- Audit
select results_eq(
  $$ select actor_kind, changes -> 'values' -> 'code' ->> 'new', changes -> 'values' -> 'zone' ->> 'new',
            changes -> 'values' -> 'requires_email' ->> 'new'
       from public.audit_log where entity_table = 'visit_types' and entity_id = pg_temp.id('1a01')::text and action = 'insert' $$,
  $$ values ('system', 'visitor', 'office', 'true') $$,
  'a visit type insert is audited with its values'
);
select results_eq(
  $$ select actor_kind, actor_user_id, changes -> 'values' -> 'zone' ->> 'old'
       from public.audit_log where entity_table = 'visit_types' and action = 'delete'
        and client_id = pg_temp.id('c00a') and changes -> 'values' -> 'code' ->> 'old' = 'audit' $$,
  $$ values ('client_user', pg_temp.id('e011'), 'office') $$,
  'a client-admin delete of a visit type is audited with the old values'
);
select results_eq(
  $$ select (select jsonb_agg(k order by k) from jsonb_object_keys(changes -> 'values') as k),
            (select jsonb_agg(m order by m) from jsonb_array_elements_text(changes -> 'masked') as m)
       from public.audit_log where entity_table = 'visitors' and entity_id = pg_temp.id('aa01')::text and action = 'insert' $$,
  $$ values ('["client_id", "created_at", "gdpr_accepted_via", "gdpr_consent_at", "gdpr_consent_version", "last_activity_at", "updated_at"]'::jsonb,
             '["company_name", "first_name", "last_name", "preferred_language"]'::jsonb) $$,
  'a visitor insert records consent and dates; names, company and language are masked'
);
select results_eq(
  $$ select (select jsonb_agg(k order by k) from jsonb_object_keys(changes -> 'values') as k),
            (select jsonb_agg(m order by m) from jsonb_array_elements_text(changes -> 'masked') as m)
       from public.audit_log where entity_table = 'visitor_contacts' and entity_id = pg_temp.id('aa01')::text and action = 'insert' $$,
  $$ values ('["client_id", "created_at", "updated_at"]'::jsonb, '["email", "email_normalized", "phone"]'::jsonb) $$,
  'a contacts insert records no contact value'
);
select results_eq(
  $$ select (select jsonb_agg(k order by k) from jsonb_object_keys(changes -> 'values') as k),
            (select jsonb_agg(m order by m) from jsonb_array_elements_text(changes -> 'masked') as m)
       from public.audit_log where entity_table = 'visitor_identity_documents' and entity_id = pg_temp.id('3a01')::text
        and action = 'insert' $$,
  $$ values ('["client_id", "created_at", "hmac_key_version", "last_entered_at", "type", "updated_at", "visitor_id"]'::jsonb,
             '["number_hmac"]'::jsonb) $$,
  'a document insert records the type and the key version; number_hmac is masked'
);
select is(
  (select string_agg(entity_table || ' ' || actor_kind || ' ' || (actor_user_id = pg_temp.id('e011'))::text, ', '
                     order by entity_table collate "C") from public.audit_log
    where action = 'delete' and entity_id in (pg_temp.id('aa01')::text, pg_temp.id('3a01')::text)),
  'visitor_contacts client_user true, visitor_identity_documents client_user true, visitors client_user true',
  'deleting a visitor and its cascade are audited for the client-admin who deleted it'
);

select * from finish();
rollback;
