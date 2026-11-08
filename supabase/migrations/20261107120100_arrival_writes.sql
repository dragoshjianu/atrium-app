-- Unit 11 arrival_writes (SPRINTS.md, Sprint 6, task 3, step 6b).
-- Decisions: docs/app.md J1 to J14; docs/schema/visitors.md (visitor_privacy_notices; visitors; visit_arrivals,
-- State model); docs/modules/visitors.md (Check-in order; Host approval); docs/schema/core.md (Function placement).
-- Class 2 items decided 2026-11-01 (session 65, owner: "aprob tot"): J1 the client's privacy notice lives in
-- visitor_privacy_notices, insert only, by client-admins, numbered per client by the database, read by every account
-- of the client; J2 visitors.gdpr_consent_version is the integer version, with a foreign key to the notice of the
-- visitor's client, and the history of acceptances is the audit log; J3 every new text is a new version; J4 a client
-- without a notice sends no arrival to the host; J5 every entry into awaiting_host needs the visitor's acceptance of
-- the current version; J6 accept_privacy_notice, for reception and the site-responsibles of the site, records the
-- acceptance of the version shown (accepted_via agent); J7 notify_host starts or renews the arrivals of 1 to 20
-- participants of one visit and sends them to the host, all or nothing; J11 a visit type that requires an identity
-- document needs one entered on the day of the arrival at check-in.
-- Class 1 choices: a transaction advisory lock per client numbers the versions, so two publications at once get 1
-- and 2, not a 23505; a text equal to the current version is refused (23514); the text has 1 to 20000 characters and
-- is not blank; created_by is given and checked by the policy, as on visits; the audit trigger masks the text, which
-- stays in the table (no update, no delete); the two gates are their own triggers, named to fire after the unit 6
-- guard, so the pushed guard is unchanged and its 42501 come first; notify_host reads the site's today from sites
-- under RLS, returns the arrival, the participant and wait_expires_at in the order given, and is 22023 for a bad list
-- or participants of several visits, 42501 for participants or arrivals the caller cannot reach, 23514 for an arrival
-- that cannot go to the host now (waiting with time left, approved, on site or ended).

-- J1, J3: the privacy notice of a client, one row per version; nothing is updated or deleted.
create table public.visitor_privacy_notices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  version integer not null check (version > 0),
  body text not null check (btrim(body) <> '' and char_length(body) <= 20000),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (client_id, version),
  foreign key (created_by, client_id) references public.users (id, client_id) on delete restrict
);

-- J2: the version a visitor accepted is a version of the notice of the visitor's client.
alter table public.visitors alter column gdpr_consent_version type integer using gdpr_consent_version::integer;
alter table public.visitors add constraint visitors_gdpr_notice_fkey
  foreign key (client_id, gdpr_consent_version) references public.visitor_privacy_notices (client_id, version)
  on delete restrict;

-- J1: the current version of a client's notice, or null when it has none.
create function private.privacy_notice_version(p_client_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select max(n.version) from public.visitor_privacy_notices n where n.client_id = p_client_id
$$;

-- J1, J3: a new version is the next number of its client; a text equal to the current version is refused.
create function private.privacy_notice_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last record;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('privacy_notice:' || new.client_id::text, 0));
  select n.version, n.body into v_last
    from public.visitor_privacy_notices n
   where n.client_id = new.client_id
   order by n.version desc
   limit 1;
  if v_last.body is not distinct from new.body then
    raise exception 'the notice is the same as the current version' using errcode = '23514';
  end if;
  new.version := coalesce(v_last.version, 0) + 1;
  new.created_at := now();
  return new;
end;
$$;

-- J4, J5: an arrival goes to the host only when its visitor accepted the current notice of the client.
create function private.arrival_privacy_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current integer := private.privacy_notice_version(new.client_id);
begin
  if v_current is null then
    raise exception 'the client has no privacy notice' using errcode = '23514';
  end if;
  if not exists (select 1
                   from public.visit_participants p
                   join public.visitors vi on vi.id = p.visitor_id
                  where p.id = new.participant_id and vi.gdpr_consent_version = v_current) then
    raise exception 'the visitor has not accepted the current privacy notice' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- J11: a visit type that requires an identity document needs one entered on the day of the arrival, in the site's
-- time zone, with its number hash still there.
create function private.arrival_identity_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1
               from public.visit_participants p
               join public.visits v on v.id = p.visit_id
               join public.visit_types t on t.id = v.visit_type_id
              where p.id = new.participant_id and t.requires_identity_document)
     and not exists (select 1
                       from public.visit_participants p
                       join public.visitor_identity_documents d on d.visitor_id = p.visitor_id
                       join public.sites s on s.id = p.site_id
                      where p.id = new.participant_id and d.number_hmac is not null
                        and (d.last_entered_at at time zone s.time_zone)::date = new.arrival_date) then
    raise exception 'the visit type requires an identity document entered today' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- J6: reception or a site-responsible of the site records that the visitor of an expected participant, on a day of
-- an active visit, accepted the version of the notice shown, which must be the current one.
create function private.record_privacy_acceptance(p_participant_id uuid, p_version integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_uid uuid := auth.uid();
  v_current integer;
begin
  select p.status, p.visitor_id, p.client_id, p.site_id, v.cancelled_at, v.start_date, v.expected_end_date,
         private.site_today(v.site_id) as today
    into r
    from public.visit_participants p
    join public.visits v on v.id = p.visit_id
   where p.id = p_participant_id;
  if v_uid is null
     or not (exists (select 1 from public.site_shared_accounts a
                      where a.user_id = v_uid and a.site_id = r.site_id and a.kind = 'reception')
             or exists (select 1 from public.site_members m
                         where m.user_id = v_uid and m.site_id = r.site_id and m.is_responsible)) then
    raise exception 'only reception or a site-responsible of the site records the acceptance' using errcode = '42501';
  end if;
  if r.status is distinct from 'expected' or r.cancelled_at is not null
     or r.today not between r.start_date and r.expected_end_date then
    raise exception 'only an expected participant of an active visit accepts the notice, on a day of the visit'
      using errcode = '23514';
  end if;
  v_current := private.privacy_notice_version(r.client_id);
  if v_current is null or p_version is distinct from v_current then
    raise exception 'the notice accepted is not the current version' using errcode = '23514';
  end if;
  update public.visitors
     set gdpr_consent_version = v_current, gdpr_consent_at = now(), gdpr_accepted_via = 'agent'
   where id = r.visitor_id;
end;
$$;

revoke execute on function private.privacy_notice_version(uuid) from public;
revoke execute on function private.privacy_notice_number() from public;
revoke execute on function private.arrival_privacy_gate() from public;
revoke execute on function private.arrival_identity_gate() from public;
revoke execute on function private.record_privacy_acceptance(uuid, integer) from public;
grant execute on function private.record_privacy_acceptance(uuid, integer) to authenticated;

create trigger visitor_privacy_notices_number
before insert on public.visitor_privacy_notices
for each row execute function private.privacy_notice_number();

-- After visit_arrivals_update_guard (triggers of one event fire in name order).
create trigger visit_arrivals_update_privacy_gate
before update of status on public.visit_arrivals
for each row when (new.status = 'awaiting_host' and old.status is distinct from 'awaiting_host')
execute function private.arrival_privacy_gate();

create trigger visit_arrivals_update_identity_gate
before update of status on public.visit_arrivals
for each row when (old.status = 'approved' and new.status = 'checked_in')
execute function private.arrival_identity_gate();

-- J1: every account of the client reads the notice; platform admins with a support session, read only; client-admins
-- insert a version. No update and no delete.
alter table public.visitor_privacy_notices enable row level security;
revoke all on table public.visitor_privacy_notices from anon, authenticated, service_role;
grant select, insert (client_id, body, created_by) on table public.visitor_privacy_notices to authenticated;

create policy visitor_privacy_notices_select on public.visitor_privacy_notices
for select to authenticated
using ((select private.has_support_access(client_id)) or client_id = (select private.current_client_id()));

create policy visitor_privacy_notices_insert on public.visitor_privacy_notices
for insert to authenticated
with check (
  client_id = (select private.current_client_id())
  and (select private.is_client_admin())
  and created_by = (select auth.uid())
);

-- Audit: the generic trigger; the text stays masked (the table keeps it).
create trigger visitor_privacy_notices_audit
after insert or update or delete on public.visitor_privacy_notices
for each row execute function private.audit_row_change('client_id', 'version', 'created_by', 'created_at');

-- RPCs: SECURITY INVOKER, so RLS, the triggers and the audit trigger see the caller; executable only by authenticated.
-- J6: the acceptance of the notice shown.
create function public.accept_privacy_notice(p_participant_id uuid, p_version integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.record_privacy_acceptance(p_participant_id, p_version);
end;
$$;

-- J7: today's arrival of each participant, started if missing, renewed if its wait ended or it expired, then sent to
-- the host; one visit, 1 to 20 distinct participants, all or nothing.
create function public.notify_host(p_participant_ids uuid[])
returns table (arrival_id uuid, participant_id uuid, wait_expires_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rows integer;
  v_visits uuid[];
  v_today date;
  v_pid uuid;
  v_arrival uuid;
  v_status text;
  v_expires timestamptz;
  v_ids uuid[] := '{}';
begin
  if p_participant_ids is null or cardinality(p_participant_ids) not between 1 and 20
     or (select count(distinct x) from unnest(p_participant_ids) as x) <> cardinality(p_participant_ids) then
    raise exception 'the host is notified for 1 to 20 distinct participants' using errcode = '22023';
  end if;
  select count(*), array_agg(distinct p.visit_id) into v_rows, v_visits
    from public.visit_participants p
   where p.id = any (p_participant_ids);
  if v_rows <> cardinality(p_participant_ids) then
    raise exception 'the caller cannot notify the host for these participants' using errcode = '42501';
  end if;
  if cardinality(v_visits) <> 1 then
    raise exception 'the participants belong to one visit' using errcode = '22023';
  end if;
  select (now() at time zone s.time_zone)::date into v_today
    from public.visits v join public.sites s on s.id = v.site_id
   where v.id = v_visits[1];
  if v_today is null then
    raise exception 'the caller cannot notify the host for these participants' using errcode = '42501';
  end if;
  foreach v_pid in array p_participant_ids loop
    v_arrival := null;
    select a.id, a.status, a.wait_expires_at into v_arrival, v_status, v_expires
      from public.visit_arrivals a
     where a.participant_id = v_pid and a.arrival_date = v_today;
    if v_arrival is null then
      v_arrival := gen_random_uuid();
      insert into public.visit_arrivals (id, client_id, site_id, participant_id, arrival_date)
      select v_arrival, p.client_id, p.site_id, p.id, v_today
        from public.visit_participants p
       where p.id = v_pid;
    elsif v_status = 'awaiting_host' and now() >= v_expires then
      update public.visit_arrivals a set status = 'expired' where a.id = v_arrival;
      if not found then
        raise exception 'the caller cannot notify the host for these participants' using errcode = '42501';
      end if;
    elsif v_status not in ('started', 'expired') then
      raise exception 'an arrival in this state cannot be sent to the host now' using errcode = '23514';
    end if;
    update public.visit_arrivals a set status = 'awaiting_host' where a.id = v_arrival;
    if not found then
      raise exception 'the caller cannot notify the host for these participants' using errcode = '42501';
    end if;
    v_ids := v_ids || v_arrival;
  end loop;
  return query
    select a.id, a.participant_id, a.wait_expires_at
      from unnest(v_ids) with ordinality as x (id, n)
      join public.visit_arrivals a on a.id = x.id
     order by x.n;
end;
$$;

revoke execute on function public.accept_privacy_notice(uuid, integer) from public, anon, service_role;
revoke execute on function public.notify_host(uuid[]) from public, anon, service_role;
grant execute on function public.accept_privacy_notice(uuid, integer) to authenticated;
grant execute on function public.notify_host(uuid[]) to authenticated;
