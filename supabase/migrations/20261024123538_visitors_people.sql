-- Unit 5 visitors_people (SPRINTS.md, Sprint 3, task 8).
-- Decisions: docs/schema/visitors.md (visitors, visitor_contacts, visitor_identity_documents, visit_types,
-- host_refusal_reasons); docs/modules/visitors.md (Identity documents; Protection of the number; Retention and
-- anonymization); docs/schema/core.md (Visitor identity; Value lists; Function placement; Audit log).
-- Class 2 items decided 2026-10-24: read access in this unit (client-admins the whole client; platform admins
-- through a support session, read only; visit_types every account of the client; host_refusal_reasons
-- client-admins, site-responsibles and hosts; site accounts get their policies on visitors and visitor_contacts
-- in unit 6, none here; nobody but client-admins reads visitor_identity_documents); email and phone move to
-- visitor_contacts, a row that exists only while it holds a contact, so that RLS can hide contact data by row;
-- write paths (client-admins manage both catalogs and delete visitors of their client; no insert into the people
-- tables and no update of visitors from the API in this unit); code and zone cannot change after insert (trigger);
-- no default visit types for a new client; visitor_identity_documents.last_entered_at for the number retention;
-- the CHECKs on visitors (names while not anonymized, GDPR consent all or nothing); the audit allowlists.
-- Class 1 choices: private.is_host() on the pattern of private.is_site_responsible(); octet_length(number_hmac)
-- = 32 (HMAC-SHA256); number_hmac and hmac_key_version null together; the document type CHECK; client_id ON DELETE
-- RESTRICT as on sites and users; client_id in every allowlist, as in units 2 and 4; updated_at kept by a trigger
-- that leaves a no-op update unchanged, so it still writes no audit entry; column grants limit catalog updates to
-- label, is_active and the requires_* flags; indexes on the client_id and visitor_id columns that policies and
-- cascades filter on; errors use SQLSTATE 23514.

-- Catalogs (docs/schema/core.md, Value lists): a used entry is deactivated, not deleted; the RESTRICT foreign keys
-- of unit 6 keep a used entry from being deleted.
create table public.visit_types (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  code text not null,
  label text not null,
  zone text not null check (zone in ('office', 'gate')),
  requires_email boolean not null default false,
  requires_phone boolean not null default false,
  requires_company boolean not null default false,
  requires_vehicle_plate boolean not null default false,
  requires_identity_document boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (client_id, code),
  unique (id, client_id)
);

create table public.host_refusal_reasons (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  code text not null,
  label text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (client_id, code),
  unique (id, client_id)
);

-- One person, unique per client. Names are set while the row is not anonymized; an anonymized row keeps no name
-- and no company. GDPR consent is recorded whole or not at all.
create table public.visitors (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  first_name text,
  last_name text,
  company_name text,
  preferred_language text,
  gdpr_consent_version text,
  gdpr_consent_at timestamptz,
  gdpr_accepted_via text check (gdpr_accepted_via in ('visitor', 'agent')),
  anonymized_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  check (anonymized_at is not null or (first_name is not null and last_name is not null)),
  check (anonymized_at is null or num_nulls(first_name, last_name, company_name) = 3),
  check (num_nulls(gdpr_consent_version, gdpr_consent_at, gdpr_accepted_via) in (0, 3))
);

create index visitors_client_idx on public.visitors (client_id);

-- Contact data of a visitor, in its own row so that RLS can hide it (docs/schema/visitors.md). The row exists only
-- while it holds a contact; anonymizing the visitor deletes it.
create table public.visitor_contacts (
  visitor_id uuid primary key,
  client_id uuid not null,
  email text,
  email_normalized text generated always as (lower(trim(email))) stored,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null),
  foreign key (visitor_id, client_id) references public.visitors (id, client_id) on delete cascade
);

create unique index visitor_contacts_email_uidx on public.visitor_contacts (client_id, email_normalized)
  where email is not null;
create index visitor_contacts_client_idx on public.visitor_contacts (client_id);

-- Identity documents: only the keyed hash of the number, computed in server code; empty after the number's
-- retention, counted from last_entered_at.
create table public.visitor_identity_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  visitor_id uuid not null,
  type text not null check (type in ('id_card', 'drivers_license', 'passport')),
  number_hmac bytea check (octet_length(number_hmac) = 32),
  hmac_key_version smallint,
  last_entered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, type, number_hmac),
  check ((number_hmac is null) = (hmac_key_version is null)),
  foreign key (visitor_id, client_id) references public.visitors (id, client_id) on delete cascade
);

create index visitor_identity_documents_visitor_idx on public.visitor_identity_documents (visitor_id, client_id);

-- code (both catalogs) and zone (visit_types) never change after insert, so that changing a type's zone cannot
-- turn an office visit into a gate visit.
create function private.catalog_code_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(old) -> 'code') is distinct from (to_jsonb(new) -> 'code')
     or (to_jsonb(old) -> 'zone') is distinct from (to_jsonb(new) -> 'zone') then
    raise exception 'code and zone cannot change on %', tg_table_name using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.catalog_code_immutable() from public;

create trigger visit_types_code_immutable
before update on public.visit_types
for each row execute function private.catalog_code_immutable();

create trigger host_refusal_reasons_code_immutable
before update on public.host_refusal_reasons
for each row execute function private.catalog_code_immutable();

-- updated_at moves only when the row changes, so a no-op update stays a no-op for the audit log. Generated
-- columns are left out of the comparison: a BEFORE trigger sees them as NULL in NEW.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_generated text[];
begin
  select coalesce(array_agg(a.attname::text), '{}') into v_generated
    from pg_catalog.pg_attribute a
   where a.attrelid = tg_relid and a.attgenerated <> '' and not a.attisdropped;
  if (to_jsonb(new) - v_generated) is distinct from (to_jsonb(old) - v_generated) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke execute on function private.set_updated_at() from public;

create trigger visitors_updated_at
before update on public.visitors
for each row execute function private.set_updated_at();

create trigger visitor_contacts_updated_at
before update on public.visitor_contacts
for each row execute function private.set_updated_at();

create trigger visitor_identity_documents_updated_at
before update on public.visitor_identity_documents
for each row execute function private.set_updated_at();

-- Ownership immutability (unit 1 function)
create trigger visit_types_ownership_immutable
before update on public.visit_types
for each row execute function private.ownership_immutable();

create trigger host_refusal_reasons_ownership_immutable
before update on public.host_refusal_reasons
for each row execute function private.ownership_immutable();

create trigger visitors_ownership_immutable
before update on public.visitors
for each row execute function private.ownership_immutable();

create trigger visitor_contacts_ownership_immutable
before update on public.visitor_contacts
for each row execute function private.ownership_immutable();

create trigger visitor_identity_documents_ownership_immutable
before update on public.visitor_identity_documents
for each row execute function private.ownership_immutable();

-- RLS helper: true when the caller is a host of their one site.
create function private.is_host()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select m.is_host from public.site_members m where m.user_id = auth.uid()), false)
$$;

revoke execute on function private.is_host() from public;
grant execute on function private.is_host() to authenticated;

-- Row level security and grants
alter table public.visit_types enable row level security;
alter table public.host_refusal_reasons enable row level security;
alter table public.visitors enable row level security;
alter table public.visitor_contacts enable row level security;
alter table public.visitor_identity_documents enable row level security;

revoke all on table public.visit_types, public.host_refusal_reasons, public.visitors, public.visitor_contacts,
  public.visitor_identity_documents
  from anon, authenticated, service_role;
grant select on table public.visit_types, public.host_refusal_reasons, public.visitors, public.visitor_contacts,
  public.visitor_identity_documents
  to authenticated;
grant insert (client_id, code, label, zone, requires_email, requires_phone, requires_company, requires_vehicle_plate,
              requires_identity_document, is_active),
      update (label, is_active, requires_email, requires_phone, requires_company, requires_vehicle_plate,
              requires_identity_document),
      delete
  on table public.visit_types to authenticated;
grant insert (client_id, code, label, is_active), update (label, is_active), delete
  on table public.host_refusal_reasons to authenticated;
grant delete on table public.visitors to authenticated;

-- visit_types: every account of the client; platform admins with a support session. Client-admins write.
create policy visit_types_select on public.visit_types
for select to authenticated
using ((select private.has_support_access(client_id)) or client_id = (select private.current_client_id()));

create policy visit_types_insert on public.visit_types
for insert to authenticated
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy visit_types_update on public.visit_types
for update to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy visit_types_delete on public.visit_types
for delete to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

-- host_refusal_reasons: client-admins, site-responsibles and hosts of the client, not reception, security or
-- hse-only accounts; platform admins with a support session. Client-admins write.
create policy host_refusal_reasons_select on public.host_refusal_reasons
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin()) or (select private.is_site_responsible())
           or (select private.is_host())))
);

create policy host_refusal_reasons_insert on public.host_refusal_reasons
for insert to authenticated
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy host_refusal_reasons_update on public.host_refusal_reasons
for update to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy host_refusal_reasons_delete on public.host_refusal_reasons
for delete to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

-- visitors and visitor_contacts: client-admins the whole client; platform admins with a support session, read
-- only. Site accounts get their policies with the visits of unit 6. Client-admins delete visitors; contacts and
-- documents follow by cascade.
create policy visitors_select on public.visitors
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
);

create policy visitors_delete on public.visitors
for delete to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy visitor_contacts_select on public.visitor_contacts
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
);

-- visitor_identity_documents: client-admins (search by hash) and platform admins with a support session, read
-- only. No site account ever reads it.
create policy visitor_identity_documents_select on public.visitor_identity_documents
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
);

-- Audit: generic trigger on the five tables. The catalogs record every column (configuration, no personal data);
-- names, company, language, email, phone and number_hmac stay masked.
create trigger visit_types_audit
after insert or update or delete on public.visit_types
for each row execute function private.audit_row_change(
  'client_id', 'code', 'label', 'zone', 'requires_email', 'requires_phone', 'requires_company',
  'requires_vehicle_plate', 'requires_identity_document', 'is_active', 'created_at');

create trigger host_refusal_reasons_audit
after insert or update or delete on public.host_refusal_reasons
for each row execute function private.audit_row_change('client_id', 'code', 'label', 'is_active', 'created_at');

create trigger visitors_audit
after insert or update or delete on public.visitors
for each row execute function private.audit_row_change(
  'client_id', 'gdpr_consent_version', 'gdpr_consent_at', 'gdpr_accepted_via', 'anonymized_at', 'last_activity_at',
  'created_at', 'updated_at');

create trigger visitor_contacts_audit
after insert or update or delete on public.visitor_contacts
for each row execute function private.audit_row_change('client_id', 'created_at', 'updated_at');

create trigger visitor_identity_documents_audit
after insert or update or delete on public.visitor_identity_documents
for each row execute function private.audit_row_change(
  'client_id', 'visitor_id', 'type', 'hmac_key_version', 'last_entered_at', 'created_at', 'updated_at');
