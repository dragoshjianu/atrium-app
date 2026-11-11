-- Unit 12 walk_in_writes (SPRINTS.md, Sprint 7, task 1, step 6c, commit 1).
-- Decisions: docs/app.md F4 and AA2 to AA5; docs/schema/visitors.md (Unit 12; office_walk_ins_allowed; visitors, Site
-- accounts); docs/schema/core.md (Module settings; Function placement; Audit log).
-- Class 2 items decided 2026-11-11 (session 67, owner: "aprob recomandarile tale"): AA2 a walk-in is an office visit
-- that the reception account of the site inserts for the site-local today, and a trigger before insert on visits
-- refuses it (23514) where the effective office_walk_ins_allowed of the site is false, on insert only and never for the
-- editors; AA3 the column on visitor_client_settings (not null, default true) and on visitor_site_settings (nullable,
-- overridden freely), counted by the CHECK of a site row, returned by visitor_site_effective_settings, in the column
-- grants and the audit allowlists; AA4 create_visit and add_visit_participant serve reception for the office visits of
-- its site (private.visitor_for_visit checks private.participant_insertable and the office zone), and
-- add_visit_participant reads the client and the site of the visit through a SECURITY DEFINER helper, so a visit beyond
-- tomorrow gets its participants; AA5 visitor_autofill serves reception with the phone as null.
-- Class 1 choices: the trigger tells a walk-in by created_by, a reception account of the visit's site, which the
-- insert policy ties to the caller; it reads the settings itself (SECURITY DEFINER), not through the RPC; its name sorts
-- after the unit 6 and unit 10 guards, so their errors come first; the CHECK of unit 4, unnamed
-- (visitor_site_settings_check2), is replaced by visitor_site_settings_not_empty; visitor_site_effective_settings is
-- dropped and created again (its result type changes) with the same grants, and the new column comes last;
-- private.participant_visit returns the client and the site of a visit only to a caller who may add participants to it,
-- so it reveals nothing beyond private.visitor_for_visit; create_visit is unchanged.

-- AA3: the setting, true by default on the client row, an override on the site row.
alter table public.visitor_client_settings add column office_walk_ins_allowed boolean not null default true;
alter table public.visitor_site_settings add column office_walk_ins_allowed boolean;

alter table public.visitor_site_settings drop constraint visitor_site_settings_check2;
alter table public.visitor_site_settings add constraint visitor_site_settings_not_empty
  check (num_nonnulls(auto_checkout_time, working_hours_start, host_wait_minutes, number_retention_months,
                      retention_months, office_walk_ins_allowed) > 0);

grant update (office_walk_ins_allowed) on table public.visitor_client_settings to authenticated;
grant insert (office_walk_ins_allowed), update (office_walk_ins_allowed) on table public.visitor_site_settings
  to authenticated;

drop trigger visitor_client_settings_audit on public.visitor_client_settings;
create trigger visitor_client_settings_audit
after insert or update or delete on public.visitor_client_settings
for each row execute function private.audit_row_change(
  'auto_checkout_time', 'working_hours_start', 'working_hours_end', 'host_wait_minutes',
  'number_retention_months', 'retention_months', 'office_walk_ins_allowed', 'created_at');

drop trigger visitor_site_settings_audit on public.visitor_site_settings;
create trigger visitor_site_settings_audit
after insert or update or delete on public.visitor_site_settings
for each row execute function private.audit_row_change(
  'client_id', 'auto_checkout_time', 'working_hours_start', 'working_hours_end', 'host_wait_minutes',
  'number_retention_months', 'retention_months', 'office_walk_ins_allowed', 'created_at');

-- AA3: the effective values of a site, with the new setting (the site value, or else the client value).
drop function public.visitor_site_effective_settings(uuid);
create function public.visitor_site_effective_settings(p_site_id uuid)
returns table (
  site_id uuid,
  client_id uuid,
  auto_checkout_time time,
  working_hours_start time,
  working_hours_end time,
  host_wait_minutes smallint,
  number_retention_months smallint,
  retention_months smallint,
  office_walk_ins_allowed boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id,
         s.client_id,
         coalesce(ss.auto_checkout_time, cs.auto_checkout_time),
         coalesce(ss.working_hours_start, cs.working_hours_start),
         coalesce(ss.working_hours_end, cs.working_hours_end),
         coalesce(ss.host_wait_minutes, cs.host_wait_minutes),
         least(cs.number_retention_months, ss.number_retention_months),
         least(cs.retention_months, ss.retention_months),
         coalesce(ss.office_walk_ins_allowed, cs.office_walk_ins_allowed)
    from public.sites s
    join public.visitor_client_settings cs on cs.client_id = s.client_id
    left join public.visitor_site_settings ss on ss.site_id = s.id
   where s.id = p_site_id
$$;

revoke execute on function public.visitor_site_effective_settings(uuid) from public, anon, service_role;
grant execute on function public.visitor_site_effective_settings(uuid) to authenticated;

-- AA2: an office visit that the reception account of the site inserts for the site-local today is refused where the
-- effective value of the site is false. Insert only: a later change of the setting leaves existing visits alone.
create function private.visit_walk_in_allowed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.site_shared_accounts a
              where a.user_id = new.created_by and a.site_id = new.site_id and a.kind = 'reception')
     and exists (select 1 from public.visit_types t where t.id = new.visit_type_id and t.zone = 'office')
     and new.start_date = private.site_today(new.site_id)
     and not coalesce((select coalesce(ss.office_walk_ins_allowed, cs.office_walk_ins_allowed)
                         from public.visitor_client_settings cs
                         left join public.visitor_site_settings ss on ss.site_id = new.site_id
                        where cs.client_id = new.client_id), true) then
    raise exception 'office walk-ins are not allowed at this site' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.visit_walk_in_allowed() from public;

create trigger visits_walk_in_allowed
before insert on public.visits
for each row execute function private.visit_walk_in_allowed();

-- AA4: the client and the site of a visit, for a caller who may add participants to it (the editors, and reception of
-- the visit's site), whether or not the caller can read the visit.
create function private.participant_visit(p_visit_id uuid)
returns table (client_id uuid, site_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select v.client_id, v.site_id from public.visits v where v.id = p_visit_id and private.participant_insertable(v.id)
$$;

revoke execute on function private.participant_visit(uuid) from public;
grant execute on function private.participant_visit(uuid) to authenticated;

-- AA4: the lookup-or-create of unit 10, for the callers of private.participant_insertable on an office visit (the
-- editors and reception of the site); security still gets 42501 until step 6d.
create or replace function private.visitor_for_visit(p_visit_id uuid, p_person jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
  v_zone text;
  v_email text;
  v_company text;
  v_phone text;
  v_id uuid;
begin
  select v.client_id, t.zone into v_client, v_zone
    from public.visits v join public.visit_types t on t.id = v.visit_type_id
   where v.id = p_visit_id;
  if v_zone is distinct from 'office' or not private.participant_insertable(p_visit_id) then
    raise exception 'the caller cannot add participants to this visit' using errcode = '42501';
  end if;
  if jsonb_typeof(p_person) is distinct from 'object' then
    raise exception 'a participant is a json object' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(p_person) as e
              where e.key not in ('email', 'first_name', 'last_name', 'company_name', 'phone', 'vehicle_plate')
                 or jsonb_typeof(e.value) not in ('string', 'null')) then
    raise exception 'a participant has only the keys of a person, each a string or null' using errcode = '22023';
  end if;
  v_email := nullif(btrim(p_person ->> 'email'), '');
  v_company := nullif(btrim(p_person ->> 'company_name'), '');
  v_phone := nullif(btrim(p_person ->> 'phone'), '');
  if v_email is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('visitor_email:' || v_client::text || ':' || lower(v_email), 0));
    select c.visitor_id into v_id
      from public.visitor_contacts c join public.visitors vi on vi.id = c.visitor_id
     where c.client_id = v_client and c.email_normalized = lower(v_email) and vi.anonymized_at is null;
    if v_id is not null then
      update public.visitors set company_name = v_company
       where id = v_id and v_company is not null and company_name is distinct from v_company;
      update public.visitor_contacts set phone = v_phone
       where visitor_id = v_id and v_phone is not null and phone is null;
      return v_id;
    end if;
  end if;
  insert into public.visitors (client_id, first_name, last_name, company_name)
  values (v_client, nullif(btrim(p_person ->> 'first_name'), ''), nullif(btrim(p_person ->> 'last_name'), ''), v_company)
  returning id into v_id;
  if v_email is not null or v_phone is not null then
    insert into public.visitor_contacts (visitor_id, client_id, email, phone) values (v_id, v_client, v_email, v_phone);
  end if;
  return v_id;
end;
$$;

-- AA4: one participant of a visit; the client and the site of the visit come from private.participant_visit, so a
-- visit that reception registers beyond tomorrow, which it cannot read, still gets its participants.
create or replace function public.add_visit_participant(p_visit_id uuid, p_participant jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_visitor uuid := private.visitor_for_visit(p_visit_id, p_participant);
  v_id uuid := gen_random_uuid();
begin
  insert into public.visit_participants (id, client_id, site_id, visit_id, visitor_id, company_name, vehicle_plate)
  select v_id, v.client_id, v.site_id, p_visit_id, v_visitor, nullif(btrim(p_participant ->> 'company_name'), ''),
         nullif(btrim(p_participant ->> 'vehicle_plate'), '')
    from private.participant_visit(p_visit_id) as v;
  if not found then
    raise exception 'the caller cannot add participants to this visit' using errcode = '42501';
  end if;
  return v_id;
end;
$$;

-- AA5: the autofill of unit 10, also for reception, which gets the phone as null.
create or replace function private.visitor_autofill_match(p_email text)
returns table (first_name text, last_name text, company_name text, phone text, preferred_language text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_reception boolean := private.is_reception();
begin
  if not (private.is_client_admin() or private.is_site_responsible() or private.is_host() or v_reception) then
    raise exception 'the caller cannot use the autofill' using errcode = '42501';
  end if;
  return query
    select vi.first_name, vi.last_name, vi.company_name, case when v_reception then null else c.phone end,
           vi.preferred_language
      from public.visitor_contacts c join public.visitors vi on vi.id = c.visitor_id
     where c.client_id = private.current_client_id() and c.email_normalized = lower(btrim(p_email))
       and vi.anonymized_at is null;
end;
$$;
