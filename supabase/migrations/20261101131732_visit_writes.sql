-- Unit 10 visit_writes (SPRINTS.md, Sprint 6, task 2, step 6a).
-- Decisions: docs/app.md Y5 to Y9 and Z1 to Z6; docs/schema/visitors.md (visitors, Site accounts and Unit 10;
-- visit_types; visits, Start date); docs/modules/visitors.md (Visits, Required fields; Visitor data); docs/schema/core.md
-- (Visitor identity; Function placement).
-- Class 2 items decided 2026-10-31 (session 62, Y5 to Y9) and 2026-11-01 (session 63, owner: "aprob tot", Z1 to Z6):
-- create_visit and add_visit_participant (SECURITY INVOKER) with the lookup-or-create in private, which takes the
-- visit; Z1 they serve the editors of an office visit only (private.visit_writable), reception comes in step 6c and
-- security in step 6d; Z2 create_visit takes 1 to 20 participants, add_visit_participant one, and no cap per visit;
-- Y6 a match is a visitor of the client, not anonymized, with that email_normalized, and keeps its names; Z3 a given
-- company replaces the visitor's company, an empty one leaves it; a missing phone is filled, never overwritten;
-- Y7 visitor_autofill for client-admins, site-responsibles and hosts; Z4 the names of a visitor are not blank;
-- Y8 the requires_* flags enforced on a participant insert, on an update that empties a required company or vehicle
-- plate, and for the expected participants when the visit type changes; Z5 a flag switched on later is not
-- retroactive, and empty means null or only spaces; Y9 no start_date before the site's today, at insert and when
-- start_date changes; Z6 an inactive visit type is refused for a new visit and on a change of type.
-- Class 1 choices: private.visitor_for_visit returns the visitor id only to the two RPCs, which insert the
-- participant under RLS (visit_participants_insert); a transaction advisory lock per client and normalized email
-- serializes the lookup-or-create, so two calls with one new email make one visitor; the participant fields are
-- trimmed and blanks become null; a match keeps the stored email; a participant is a jsonb object with the keys
-- email, first_name, last_name, company_name, phone and vehicle_plate only, each a string or null (no language key in
-- step 6a, Y10), anything else is 22023; create_visit returns the visit id and add_visit_participant the participant
-- id, both chosen by the function, so no RETURNING depends on the read policies; the same visitor twice in one visit is
-- 23505 (unique (visit_id, visitor_id)); the times of create_visit come last and default to null, since a visit may
-- have none (Y10); a denied caller is 42501, a broken rule 23514; the email and the phone are
-- read from visitor_contacts by SECURITY DEFINER triggers, since the caller may not read them yet.

-- Z4: the names of a visitor are not blank (an anonymized visitor has none).
alter table public.visitors add constraint visitors_names_not_blank
  check (btrim(first_name) <> '' and btrim(last_name) <> '');

-- Y8, Z5: the fields a visit type requires that a participant lacks, in a fixed order; empty is null or only spaces.
create function private.required_missing(p_visit_type_id uuid, p_visitor_id uuid, p_company text, p_plate text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
           case when t.requires_email and nullif(btrim(c.email), '') is null then 'email' end,
           case when t.requires_phone and nullif(btrim(c.phone), '') is null then 'phone' end,
           case when t.requires_company and nullif(btrim(p_company), '') is null then 'company' end,
           case when t.requires_vehicle_plate and nullif(btrim(p_plate), '') is null then 'vehicle_plate' end], null)
    from public.visit_types t
    left join public.visitor_contacts c on c.visitor_id = p_visitor_id
   where t.id = p_visit_type_id
$$;

-- Y8: a participant is inserted with every field its visit type requires; an update cannot empty a required company
-- or vehicle plate (Z5: a field that was already empty may stay so).
create function private.participant_required()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type uuid := (select v.visit_type_id from public.visits v where v.id = new.visit_id);
  v_missing text[];
begin
  v_missing := private.required_missing(v_type, new.visitor_id, new.company_name, new.vehicle_plate);
  if tg_op = 'UPDATE' then
    v_missing := array(select m from unnest(v_missing) as m
                        where (m = 'company' and nullif(btrim(old.company_name), '') is not null)
                           or (m = 'vehicle_plate' and nullif(btrim(old.vehicle_plate), '') is not null));
  end if;
  if cardinality(v_missing) > 0 then
    raise exception 'the visit type requires: %', array_to_string(v_missing, ', ') using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Y8: a new visit type must suit every expected participant of the visit.
create function private.visit_type_required()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.visit_participants p
              where p.visit_id = new.id and p.status = 'expected'
                and cardinality(private.required_missing(new.visit_type_id, p.visitor_id, p.company_name,
                                                         p.vehicle_plate)) > 0) then
    raise exception 'an expected participant lacks a field the new visit type requires' using errcode = '23514';
  end if;
  return null;
end;
$$;

-- Y9: no start date before the site's today, at insert and when it changes; Z6: an inactive visit type is refused
-- for a new visit and on a change of type.
create function private.visit_start_and_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.start_date is distinct from old.start_date)
     and new.start_date < private.site_today(new.site_id) then
    raise exception 'a visit cannot start before today at its site' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.visit_type_id is distinct from old.visit_type_id)
     and not coalesce((select t.is_active from public.visit_types t where t.id = new.visit_type_id), true) then
    raise exception 'an inactive visit type cannot be used' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.required_missing(uuid, uuid, text, text) from public;
revoke execute on function private.participant_required() from public;
revoke execute on function private.visit_type_required() from public;
revoke execute on function private.visit_start_and_type() from public;

create trigger visit_participants_required
before insert or update of company_name, vehicle_plate on public.visit_participants
for each row execute function private.participant_required();

create trigger visits_type_required
after update of visit_type_id on public.visits
for each row when (old.visit_type_id is distinct from new.visit_type_id)
execute function private.visit_type_required();

create trigger visits_start_and_type
before insert or update of start_date, visit_type_id on public.visits
for each row execute function private.visit_start_and_type();

-- Y5, Y6, Z1, Z3: the lookup-or-create. It takes the visit and refuses (42501) a caller who is not an editor of that
-- office visit, so no visitor id is found or made for an email alone. A match keeps its names and its email, takes a
-- given company and gets a missing phone; without an email, or without a match, a new visitor is made.
create function private.visitor_for_visit(p_visit_id uuid, p_person jsonb)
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
  if v_zone is distinct from 'office' or not private.visit_writable(p_visit_id) then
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

-- Y7: the five fields of the visitor of the caller's client with that email, not anonymized, for client-admins,
-- site-responsibles and hosts; any other caller gets 42501; no match gives no row.
create function private.visitor_autofill_match(p_email text)
returns table (first_name text, last_name text, company_name text, phone text, preferred_language text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_client_admin() or private.is_site_responsible() or private.is_host()) then
    raise exception 'the caller cannot use the autofill' using errcode = '42501';
  end if;
  return query
    select vi.first_name, vi.last_name, vi.company_name, c.phone, vi.preferred_language
      from public.visitor_contacts c join public.visitors vi on vi.id = c.visitor_id
     where c.client_id = private.current_client_id() and c.email_normalized = lower(btrim(p_email))
       and vi.anonymized_at is null;
end;
$$;

revoke execute on function private.visitor_for_visit(uuid, jsonb) from public;
revoke execute on function private.visitor_autofill_match(text) from public;
grant execute on function private.visitor_for_visit(uuid, jsonb) to authenticated;
grant execute on function private.visitor_autofill_match(text) to authenticated;

-- RPCs: SECURITY INVOKER, so RLS and the audit trigger see the caller; executable only by authenticated.
-- Y5, Z1, Z2: one participant of a visit, found or made by private.visitor_for_visit, inserted under RLS.
create function public.add_visit_participant(p_visit_id uuid, p_participant jsonb)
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
  select v_id, v.client_id, v.site_id, v.id, v_visitor, nullif(btrim(p_participant ->> 'company_name'), ''),
         nullif(btrim(p_participant ->> 'vehicle_plate'), '')
    from public.visits v
   where v.id = p_visit_id;
  if not found then
    raise exception 'the caller cannot add participants to this visit' using errcode = '42501';
  end if;
  return v_id;
end;
$$;

-- Y5, Z2: a visit and its 1 to 20 participants, in one transaction.
create function public.create_visit(
  p_site_id uuid,
  p_visit_type_id uuid,
  p_host_user_id uuid,
  p_purpose text,
  p_start_date date,
  p_expected_end_date date,
  p_participants jsonb,
  p_expected_start_time time default null,
  p_expected_end_time time default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_person jsonb;
begin
  if jsonb_typeof(p_participants) is distinct from 'array' or jsonb_array_length(p_participants) not between 1 and 20 then
    raise exception 'a visit is created with 1 to 20 participants' using errcode = '22023';
  end if;
  insert into public.visits (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date,
                             expected_end_date, expected_start_time, expected_end_time, created_by)
  values (v_id, private.current_client_id(), p_site_id, p_visit_type_id, p_host_user_id, p_purpose, p_start_date,
          p_expected_end_date, p_expected_start_time, p_expected_end_time, auth.uid());
  for v_person in select e.value from jsonb_array_elements(p_participants) with ordinality as e (value, n) order by e.n
  loop
    perform public.add_visit_participant(v_id, v_person);
  end loop;
  return v_id;
end;
$$;

-- Y7: the autofill by exact email.
create function public.visitor_autofill(p_email text)
returns table (first_name text, last_name text, company_name text, phone text, preferred_language text)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.first_name, m.last_name, m.company_name, m.phone, m.preferred_language
    from private.visitor_autofill_match(p_email) as m
$$;

revoke execute on function public.add_visit_participant(uuid, jsonb) from public, anon, service_role;
revoke execute on function public.create_visit(uuid, uuid, uuid, text, date, date, jsonb, time, time)
  from public, anon, service_role;
revoke execute on function public.visitor_autofill(text) from public, anon, service_role;
grant execute on function public.add_visit_participant(uuid, jsonb) to authenticated;
grant execute on function public.create_visit(uuid, uuid, uuid, text, date, date, jsonb, time, time) to authenticated;
grant execute on function public.visitor_autofill(text) to authenticated;
