-- Unit 6 visitors_visits (SPRINTS.md, Sprint 4, task 1).
-- Decisions: docs/schema/visitors.md (visits, visit_participants, visit_arrivals, participant_refusals,
-- participant_access_tokens, State model); docs/modules/visitors.md (Visits; Host approval; Check-out; Groups and
-- permissions); docs/schema/core.md (Function placement; Audit log).
-- Class 2 items decided 2026-10-24 (sessions 37 and 38): the state model is enforced in the database (transitions
-- and the groups that make them); the database is the source of truth for the waiting period, which it computes at
-- each notification, and Inngest writes nothing; read scope of the site accounts (site-responsibles their site,
-- hosts their visits, reception the visits of their site touching today or tomorrow, security today's gate visits
-- and anyone with an arrival today, never contact data); site accounts insert no visitor (lookup-or-create comes
-- with the flows); who creates and edits which visits (hosts office visits where they are host, site-responsibles
-- both zones, reception both zones without edit or cancel, security gate visits only without edit or cancel);
-- visit_participants.visitor_id ON DELETE RESTRICT; last_activity_at monotonic; checkout_method values;
-- participant_access_tokens with RLS and no policy; every user reference ON DELETE RESTRICT; the host refuses by
-- inserting participant_refusals, also after the waiting period; an editor cancels one participant; cancelling a
-- visit is final; the audit allowlists (purpose, company, plate, badge and token hash masked); last_activity_at moves
-- on a participant change only when made with a JWT, so the jobs of unit 7 do not move it; a gate visit is a walk-in
-- for every group (created today, site-local, with no times, and neither changes); the dates of a visit keep every
-- arrival within them.
-- Class 1 choices: helpers private.is_reception() and private.is_security() on the pattern of private.is_host();
-- read and write checks of the visit tables in SECURITY DEFINER helpers called per row; without a JWT (jobs) only
-- the job transitions pass (automatic or email check-out, final check-out, no_show), and a nested update from these
-- triggers (pg_trigger_depth() > 1) is trusted; an arrival is created only for today's site-local date within the
-- visit, as started; the badge is 128 random bits in hex, issued by the trigger at the first office check-in; a
-- visit type changes only within its zone; visit_id, visitor_id, participant_id, arrival_date and created_by never
-- change; the database sets a token's expires_at (end of the visit's last day, site-local) at insert and after a
-- change of the visit's dates; structural foreign keys RESTRICT (no delete path from the API); token_hash is bytea
-- of 32 bytes; indexes on the columns that policies and foreign keys filter on; the API may set the id of a visit,
-- participant or arrival, since a row outside the caller's read scope cannot be returned; errors use SQLSTATE 23514,
-- a denied actor 42501.

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  site_id uuid not null,
  visit_type_id uuid not null,
  host_user_id uuid not null,
  purpose text not null check (btrim(purpose) <> ''),
  start_date date not null,
  expected_end_date date not null,
  expected_start_time time,
  expected_end_time time,
  created_by uuid not null,
  cancelled_at timestamptz,
  cancelled_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id),
  unique (id, site_id, client_id),
  check (expected_end_date >= start_date),
  check ((expected_start_time is null) = (expected_end_time is null)),
  check (expected_end_time > expected_start_time),
  check ((cancelled_at is null) = (cancelled_by is null)),
  foreign key (site_id, client_id) references public.sites (id, client_id) on delete restrict,
  foreign key (visit_type_id, client_id) references public.visit_types (id, client_id) on delete restrict,
  foreign key (host_user_id, client_id) references public.users (id, client_id) on delete restrict,
  foreign key (created_by, client_id) references public.users (id, client_id) on delete restrict,
  foreign key (cancelled_by, client_id) references public.users (id, client_id) on delete restrict
);

create index visits_client_idx on public.visits (client_id);
create index visits_site_dates_idx on public.visits (site_id, start_date, expected_end_date);
create index visits_type_idx on public.visits (visit_type_id);
create index visits_host_idx on public.visits (host_user_id);

create table public.visit_participants (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  site_id uuid not null,
  visit_id uuid not null,
  visitor_id uuid not null,
  status text not null default 'expected'
    check (status in ('expected', 'checked_out', 'refused', 'cancelled', 'no_show')),
  company_name text,
  vehicle_plate text,
  badge_code text unique check (badge_code ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (visit_id, visitor_id),
  unique (id, client_id),
  unique (id, site_id, client_id),
  foreign key (visit_id, site_id, client_id) references public.visits (id, site_id, client_id) on delete restrict,
  foreign key (visitor_id, client_id) references public.visitors (id, client_id) on delete restrict
);

create index visit_participants_visitor_idx on public.visit_participants (visitor_id);
create index visit_participants_client_idx on public.visit_participants (client_id);

create table public.visit_arrivals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  site_id uuid not null,
  participant_id uuid not null,
  arrival_date date not null,
  status text not null default 'started'
    check (status in ('started', 'awaiting_host', 'approved', 'checked_in', 'checked_out', 'expired', 'refused',
                      'blocked')),
  blocked_gate text check (blocked_gate in ('blacklist', 'nda', 'hse')),
  host_notified_at timestamptz,
  wait_expires_at timestamptz,
  host_decided_at timestamptz,
  host_decided_by uuid,
  checked_in_at timestamptz,
  checked_in_by uuid,
  checked_out_at timestamptz,
  checked_out_by uuid,
  checkout_method text check (checkout_method in ('tablet', 'email', 'staff', 'auto')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_id, arrival_date),
  unique (id, participant_id, site_id, client_id),
  check ((status = 'blocked') = (blocked_gate is not null)),
  check ((checked_out_at is null) = (checkout_method is null)),
  foreign key (participant_id, site_id, client_id) references public.visit_participants (id, site_id, client_id)
    on delete restrict,
  foreign key (host_decided_by, client_id) references public.users (id, client_id) on delete restrict,
  foreign key (checked_in_by, client_id) references public.users (id, client_id) on delete restrict,
  foreign key (checked_out_by, client_id) references public.users (id, client_id) on delete restrict
);

create index visit_arrivals_site_date_idx on public.visit_arrivals (site_id, arrival_date);
create index visit_arrivals_client_idx on public.visit_arrivals (client_id);

-- The host's refusal, with its reason; its own table so that RLS hides the reason from reception and security.
create table public.participant_refusals (
  participant_id uuid primary key,
  client_id uuid not null,
  site_id uuid not null,
  arrival_id uuid not null,
  reason_id uuid not null,
  refused_by uuid not null,
  refused_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (participant_id, site_id, client_id) references public.visit_participants (id, site_id, client_id)
    on delete restrict,
  foreign key (arrival_id, participant_id, site_id, client_id)
    references public.visit_arrivals (id, participant_id, site_id, client_id) on delete restrict,
  foreign key (reason_id, client_id) references public.host_refusal_reasons (id, client_id) on delete restrict,
  foreign key (refused_by, client_id) references public.users (id, client_id) on delete restrict
);

create index participant_refusals_arrival_idx on public.participant_refusals (arrival_id);
create index participant_refusals_reason_idx on public.participant_refusals (reason_id);
create index participant_refusals_client_idx on public.participant_refusals (client_id);

-- Hashed link tokens; read and consumed only by server code (no policy, no grant).
create table public.participant_access_tokens (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  participant_id uuid not null,
  purpose text not null check (purpose in ('pre_registration', 'checkout')),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (participant_id, client_id) references public.visit_participants (id, client_id) on delete restrict
);

create index participant_access_tokens_participant_idx on public.participant_access_tokens (participant_id);
create index participant_access_tokens_client_idx on public.participant_access_tokens (client_id);

-- RLS helpers for the shared accounts, on the pattern of private.is_host().
create function private.is_reception()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.site_shared_accounts a where a.user_id = auth.uid() and a.kind = 'reception')
$$;

create function private.is_security()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.site_shared_accounts a where a.user_id = auth.uid() and a.kind = 'security')
$$;

-- Today's date in the site's time zone.
create function private.site_today(p_site_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone s.time_zone)::date from public.sites s where s.id = p_site_id
$$;

-- Read scope of a visit for client users (support access is checked in the policies).
create function private.visit_readable(p_visit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.visits v
     where v.id = p_visit_id
       and v.client_id = private.current_client_id()
       and (private.is_client_admin()
            or (v.site_id = private.current_site_id()
                and (private.is_site_responsible()
                     or v.host_user_id = auth.uid()
                     or (private.is_reception()
                         and v.start_date <= private.site_today(v.site_id) + 1
                         and v.expected_end_date >= private.site_today(v.site_id))
                     or (private.is_security()
                         and ((v.start_date <= private.site_today(v.site_id)
                               and v.expected_end_date >= private.site_today(v.site_id)
                               and exists (select 1 from public.visit_types t
                                            where t.id = v.visit_type_id and t.zone = 'gate'))
                              or exists (select 1
                                           from public.visit_participants p
                                           join public.visit_arrivals a on a.participant_id = p.id
                                          where p.visit_id = v.id
                                            and a.arrival_date = private.site_today(v.site_id))))))))
$$;

-- Read scope of a participant: as its visit, except that security reads only the participants of today's gate
-- visits and the participants with an arrival today.
create function private.participant_readable(p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.visit_participants p
      join public.visits v on v.id = p.visit_id
     where p.id = p_participant_id
       and v.client_id = private.current_client_id()
       and (private.is_client_admin()
            or (v.site_id = private.current_site_id()
                and (private.is_site_responsible()
                     or v.host_user_id = auth.uid()
                     or (private.is_reception()
                         and v.start_date <= private.site_today(v.site_id) + 1
                         and v.expected_end_date >= private.site_today(v.site_id))
                     or (private.is_security()
                         and ((v.start_date <= private.site_today(v.site_id)
                               and v.expected_end_date >= private.site_today(v.site_id)
                               and exists (select 1 from public.visit_types t
                                            where t.id = v.visit_type_id and t.zone = 'gate'))
                              or exists (select 1 from public.visit_arrivals a
                                          where a.participant_id = p.id
                                            and a.arrival_date = private.site_today(v.site_id))))))))
$$;

-- A visitor is readable by a site account through a readable participation.
create function private.visitor_readable(p_visitor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.visit_participants p
                  where p.visitor_id = p_visitor_id and private.participant_readable(p.id))
$$;

-- Editors of a visit: the client-admin who created it, the site-responsibles of its site, its host.
create function private.visit_writable(p_visit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.visits v
     where v.id = p_visit_id
       and v.client_id = private.current_client_id()
       and ((private.is_client_admin() and v.created_by = auth.uid())
            or (v.site_id = private.current_site_id()
                and (private.is_site_responsible() or (private.is_host() and v.host_user_id = auth.uid())))))
$$;

-- Who adds participants: the editors, and reception (both zones) or security (gate visits) of the visit's site.
create function private.participant_insertable(p_visit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.visit_writable(p_visit_id)
      or exists (
        select 1
          from public.visits v
          join public.visit_types t on t.id = v.visit_type_id
         where v.id = p_visit_id
           and v.client_id = private.current_client_id()
           and v.site_id = private.current_site_id()
           and (private.is_reception() or (private.is_security() and t.zone = 'gate')))
$$;

-- True when the caller is the host of the participant's visit.
create function private.participant_host(p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1
                   from public.visit_participants p
                   join public.visits v on v.id = p.visit_id
                  where p.id = p_participant_id and v.host_user_id = auth.uid())
$$;

revoke execute on function private.is_reception() from public;
revoke execute on function private.is_security() from public;
revoke execute on function private.site_today(uuid) from public;
revoke execute on function private.visit_readable(uuid) from public;
revoke execute on function private.participant_readable(uuid) from public;
revoke execute on function private.visitor_readable(uuid) from public;
revoke execute on function private.visit_writable(uuid) from public;
revoke execute on function private.participant_insertable(uuid) from public;
revoke execute on function private.participant_host(uuid) from public;
grant execute on function private.is_reception() to authenticated;
grant execute on function private.is_security() to authenticated;
grant execute on function private.visit_readable(uuid) to authenticated;
grant execute on function private.participant_readable(uuid) to authenticated;
grant execute on function private.visitor_readable(uuid) to authenticated;
grant execute on function private.visit_writable(uuid) to authenticated;
grant execute on function private.participant_insertable(uuid) to authenticated;
grant execute on function private.participant_host(uuid) to authenticated;

-- last_activity_at: the greatest of its value, now() and the end of each visit's last day in the site's time zone;
-- never lowered.
create function private.visitor_activity_touch(p_participant_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.visitors vi
     set last_activity_at = x.until
    from (select p.visitor_id,
                 greatest(now(), max((v.expected_end_date + 1)::timestamp at time zone s.time_zone)) as until
            from public.visit_participants p
            join public.visits v on v.id = p.visit_id
            join public.sites s on s.id = v.site_id
           where p.id = any (p_participant_ids)
           group by p.visitor_id) x
   where vi.id = x.visitor_id
     and vi.last_activity_at < x.until
$$;

revoke execute on function private.visitor_activity_touch(uuid[]) from public;

-- Host on site (docs/schema/visitors.md, visits): the host has site_members.is_host on the visit's site.
create function private.visit_host_on_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.site_members m
                  where m.user_id = new.host_user_id and m.site_id = new.site_id and m.is_host) then
    raise exception 'the host of a visit must be a host of its site' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- A visit is created active; a gate visit is a walk-in (today, site-local, no times, and neither changes); a
-- cancelled visit never changes; cancelling sets the time and the user and needs no participant checked in; the type
-- changes only within its zone; created_by never changes; new dates keep every arrival within them.
create function private.visit_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gate boolean := (select t.zone = 'gate' from public.visit_types t where t.id = new.visit_type_id);
begin
  if tg_op = 'INSERT' then
    if new.cancelled_at is not null or new.cancelled_by is not null then
      raise exception 'a visit is created not cancelled' using errcode = '23514';
    end if;
    if v_gate and (new.start_date is distinct from private.site_today(new.site_id)
                   or new.expected_start_time is not null) then
      raise exception 'a gate visit is a walk-in: it starts today, with no times' using errcode = '23514';
    end if;
    return new;
  end if;
  if old.cancelled_at is not null then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'a cancelled visit cannot change' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.created_by is distinct from old.created_by then
    raise exception 'created_by cannot change' using errcode = '23514';
  end if;
  if new.visit_type_id is distinct from old.visit_type_id
     and (select t.zone from public.visit_types t where t.id = new.visit_type_id)
         is distinct from (select t.zone from public.visit_types t where t.id = old.visit_type_id) then
    raise exception 'the visit type can change only within its zone' using errcode = '23514';
  end if;
  if v_gate and (new.start_date, new.expected_start_time, new.expected_end_time)
                is distinct from (old.start_date, old.expected_start_time, old.expected_end_time) then
    raise exception 'a gate visit keeps its start date and has no times' using errcode = '23514';
  end if;
  if (new.start_date, new.expected_end_date) is distinct from (old.start_date, old.expected_end_date)
     and exists (select 1
                   from public.visit_participants p
                   join public.visit_arrivals a on a.participant_id = p.id
                  where p.visit_id = new.id
                    and a.arrival_date not between new.start_date and new.expected_end_date) then
    raise exception 'the dates of a visit must keep every arrival within them' using errcode = '23514';
  end if;
  if new.cancelled_at is not null then
    if exists (select 1
                 from public.visit_participants p
                 join public.visit_arrivals a on a.participant_id = p.id
                where p.visit_id = new.id and a.status = 'checked_in') then
      raise exception 'a visit with a participant checked in cannot be cancelled' using errcode = '23514';
    end if;
    new.cancelled_at := now();
    new.cancelled_by := coalesce(auth.uid(), new.cancelled_by);
  end if;
  return new;
end;
$$;

-- After a cancellation the expected participants become cancelled; after a change of dates the participants'
-- visitors are touched and the open tokens expire at the end of the new last day.
create function private.visit_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.cancelled_at is null and new.cancelled_at is not null then
    update public.visit_participants set status = 'cancelled' where visit_id = new.id and status = 'expected';
  end if;
  if (new.start_date, new.expected_end_date) is distinct from (old.start_date, old.expected_end_date) then
    perform private.visitor_activity_touch(array(select p.id from public.visit_participants p
                                                   where p.visit_id = new.id));
    update public.participant_access_tokens k
       set expires_at = (new.expected_end_date + 1)::timestamp at time zone s.time_zone
      from public.visit_participants p, public.sites s
     where p.id = k.participant_id and p.visit_id = new.id and s.id = new.site_id
       and k.used_at is null and k.revoked_at is null;
  end if;
  return null;
end;
$$;

-- A token expires at the end of its visit's last day in the site's time zone, whatever the caller sends.
create function private.token_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select (v.expected_end_date + 1)::timestamp at time zone s.time_zone
    into new.expires_at
    from public.visit_participants p
    join public.visits v on v.id = p.visit_id
    join public.sites s on s.id = v.site_id
   where p.id = new.participant_id;
  return new;
end;
$$;

-- Participants: created expected without a badge on an active visit; visit and visitor never change. Nested updates
-- from these triggers pass. Without a JWT only the job transitions pass. A user only edits an expected participant
-- of an active visit, and changes its status only to cancelled while it has no arrival in progress.
create function private.participant_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cancelled timestamptz;
begin
  select v.cancelled_at into v_cancelled from public.visits v where v.id = new.visit_id;
  if tg_op = 'INSERT' then
    if new.status <> 'expected' or new.badge_code is not null then
      raise exception 'a participant starts expected, without a badge' using errcode = '23514';
    end if;
    if v_cancelled is not null then
      raise exception 'a cancelled visit takes no participant' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.visit_id is distinct from old.visit_id or new.visitor_id is distinct from old.visitor_id then
    raise exception 'visit_id and visitor_id cannot change' using errcode = '23514';
  end if;
  if pg_catalog.pg_trigger_depth() > 1
     or (to_jsonb(new) - 'updated_at') is not distinct from (to_jsonb(old) - 'updated_at') then
    return new;
  end if;
  if new.badge_code is distinct from old.badge_code then
    raise exception 'the badge is issued at check-in' using errcode = '23514';
  end if;
  if auth.uid() is null then
    if new.status is distinct from old.status
       and not (old.status = 'expected' and new.status in ('checked_out', 'no_show')) then
      raise exception 'participant transition % -> % is not a job transition', old.status, new.status
        using errcode = '23514';
    end if;
    return new;
  end if;
  if old.status <> 'expected' or v_cancelled is not null then
    raise exception 'only an expected participant of an active visit can change' using errcode = '23514';
  end if;
  if new.status is distinct from old.status then
    if new.status <> 'cancelled' then
      raise exception 'a user can only cancel a participant' using errcode = '23514';
    end if;
    if exists (select 1 from public.visit_arrivals a
                where a.participant_id = new.id
                  and a.status in ('started', 'awaiting_host', 'approved', 'checked_in')) then
      raise exception 'a participant with an arrival in progress cannot be cancelled' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- A refused or cancelled participant loses its tokens; a change made with a JWT touches the visitor.
create function private.participant_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status in ('refused', 'cancelled') and old.status is distinct from new.status then
    update public.participant_access_tokens set revoked_at = now()
     where participant_id = new.id and revoked_at is null;
  end if;
  if auth.uid() is not null then
    perform private.visitor_activity_touch(array[new.id]);
  end if;
  return null;
end;
$$;

-- Arrivals: created started, for today's site-local date within the visit, for an expected participant of an
-- active visit, by reception (both zones), security (gate visits) or a site-responsible of the site.
create function private.arrival_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_uid uuid := auth.uid();
begin
  select p.status, v.cancelled_at, v.start_date, v.expected_end_date, t.zone, private.site_today(v.site_id) as today
    into r
    from public.visit_participants p
    join public.visits v on v.id = p.visit_id
    join public.visit_types t on t.id = v.visit_type_id
   where p.id = new.participant_id;
  if new.status <> 'started' or new.blocked_gate is not null
     or num_nonnulls(new.host_notified_at, new.wait_expires_at, new.host_decided_at, new.host_decided_by,
                     new.checked_in_at, new.checked_in_by, new.checked_out_at, new.checked_out_by,
                     new.checkout_method) > 0 then
    raise exception 'an arrival starts as started, with nothing decided' using errcode = '23514';
  end if;
  if r.status is distinct from 'expected' or r.cancelled_at is not null then
    raise exception 'only an expected participant of an active visit arrives' using errcode = '23514';
  end if;
  if new.arrival_date is distinct from r.today or r.today not between r.start_date and r.expected_end_date then
    raise exception 'an arrival is for today, within the visit' using errcode = '23514';
  end if;
  if v_uid is null
     or not (exists (select 1 from public.site_shared_accounts a
                      where a.user_id = v_uid and a.site_id = new.site_id
                        and (a.kind = 'reception' or (a.kind = 'security' and r.zone = 'gate')))
             or exists (select 1 from public.site_members m
                         where m.user_id = v_uid and m.site_id = new.site_id and m.is_responsible)) then
    raise exception 'only reception, security for gate visits or a site-responsible of the site starts an arrival'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- State model of an arrival (docs/schema/visitors.md, State model). The caller sets the status and, where the
-- transition takes one, blocked_gate or checkout_method; every other column is set here. Nested updates from the
-- refusal trigger pass. Without a JWT only the automatic or email check-out passes.
create function private.arrival_update_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_uid uuid := auth.uid();
  v_gate text := new.blocked_gate;
  v_method text := new.checkout_method;
  v_staff boolean;
  v_desk boolean;
  v_reception boolean;
  v_wait smallint;
begin
  if new.participant_id is distinct from old.participant_id or new.arrival_date is distinct from old.arrival_date
     or new.created_at is distinct from old.created_at then
    raise exception 'participant_id, arrival_date and created_at cannot change' using errcode = '23514';
  end if;
  if pg_catalog.pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.status = old.status then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'an arrival changes only through its status' using errcode = '23514';
    end if;
    return new;
  end if;

  select p.status as participant_status, v.cancelled_at, v.host_user_id, t.zone,
         private.site_today(v.site_id) as today
    into r
    from public.visit_participants p
    join public.visits v on v.id = p.visit_id
    join public.visit_types t on t.id = v.visit_type_id
   where p.id = old.participant_id;
  v_reception := exists (select 1 from public.site_shared_accounts a
                          where a.user_id = v_uid and a.site_id = old.site_id and a.kind = 'reception');
  v_desk := v_reception or exists (select 1 from public.site_shared_accounts a
                                    where a.user_id = v_uid and a.site_id = old.site_id and a.kind = 'security'
                                      and r.zone = 'gate');
  v_staff := v_desk or exists (select 1 from public.site_members m
                                where m.user_id = v_uid and m.site_id = old.site_id and m.is_responsible);

  new.blocked_gate := old.blocked_gate;
  new.host_notified_at := old.host_notified_at;
  new.wait_expires_at := old.wait_expires_at;
  new.host_decided_at := old.host_decided_at;
  new.host_decided_by := old.host_decided_by;
  new.checked_in_at := old.checked_in_at;
  new.checked_in_by := old.checked_in_by;
  new.checked_out_at := old.checked_out_at;
  new.checked_out_by := old.checked_out_by;
  new.checkout_method := old.checkout_method;

  if v_uid is null and not (old.status = 'checked_in' and new.status = 'checked_out') then
    raise exception 'arrival transition % -> % is not a job transition', old.status, new.status
      using errcode = '42501';
  end if;
  if new.status in ('awaiting_host', 'approved', 'checked_in')
     and (r.participant_status <> 'expected' or r.cancelled_at is not null) then
    raise exception 'the participant is no longer expected or the visit is cancelled' using errcode = '23514';
  end if;

  case old.status || '>' || new.status
    when 'started>awaiting_host', 'expired>awaiting_host' then
      if not (case when old.status = 'started' then v_staff else v_desk end) then
        raise exception 'not allowed to notify the host for this arrival' using errcode = '42501';
      end if;
      if old.status = 'expired' and old.arrival_date <> r.today then
        raise exception 'an expired arrival is renewed only the same day' using errcode = '23514';
      end if;
      select e.host_wait_minutes into v_wait from public.visitor_site_effective_settings(old.site_id) e;
      if v_wait is null then
        raise exception 'no waiting period for site %', old.site_id using errcode = '23514';
      end if;
      new.host_notified_at := now();
      new.wait_expires_at := now() + make_interval(mins => v_wait);
    when 'started>blocked' then
      if not v_staff then
        raise exception 'not allowed to block this arrival' using errcode = '42501';
      end if;
      if v_gate is null or v_gate not in ('blacklist', 'nda') then
        raise exception 'a started arrival is blocked at the blacklist or NDA gate' using errcode = '23514';
      end if;
      new.blocked_gate := v_gate;
    when 'awaiting_host>approved' then
      if v_uid is distinct from r.host_user_id then
        raise exception 'only the visit''s host approves' using errcode = '42501';
      end if;
      if now() >= old.wait_expires_at then
        raise exception 'the waiting period has ended' using errcode = '23514';
      end if;
      new.host_decided_at := now();
      new.host_decided_by := v_uid;
    when 'awaiting_host>expired' then
      if not v_desk then
        raise exception 'only reception or security expire an arrival' using errcode = '42501';
      end if;
      if now() < old.wait_expires_at then
        raise exception 'the waiting period has not ended' using errcode = '23514';
      end if;
    when 'approved>checked_in' then
      if not v_staff then
        raise exception 'not allowed to check in this arrival' using errcode = '42501';
      end if;
      new.checked_in_at := now();
      new.checked_in_by := v_uid;
    when 'approved>blocked' then
      if not v_staff then
        raise exception 'not allowed to block this arrival' using errcode = '42501';
      end if;
      if v_gate is distinct from 'hse' then
        raise exception 'an approved arrival is blocked at the HSE gate' using errcode = '23514';
      end if;
      new.blocked_gate := 'hse';
    when 'checked_in>checked_out' then
      if v_uid is null then
        if v_method is null or v_method not in ('auto', 'email') then
          raise exception 'a job checks out with auto or email' using errcode = '23514';
        end if;
      else
        if not v_staff then
          raise exception 'not allowed to check out this arrival' using errcode = '42501';
        end if;
        if not (v_method = 'staff' or (v_method = 'tablet' and v_reception)) then
          raise exception 'staff check out with staff, the reception tablet with tablet' using errcode = '23514';
        end if;
      end if;
      new.checked_out_at := now();
      new.checked_out_by := v_uid;
      new.checkout_method := v_method;
    else
      raise exception 'arrival transition % -> % is not allowed', old.status, new.status using errcode = '23514';
  end case;
  return new;
end;
$$;

-- After check-in: the badge at the first office check-in. After check-out: the participant is checked out on or
-- after the visit's last day. Both touch the visitor.
create function private.arrival_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if new.status not in ('checked_in', 'checked_out') or (tg_op = 'UPDATE' and old.status = new.status) then
    return null;
  end if;
  select v.expected_end_date, t.zone, private.site_today(v.site_id) as today
    into r
    from public.visit_participants p
    join public.visits v on v.id = p.visit_id
    join public.visit_types t on t.id = v.visit_type_id
   where p.id = new.participant_id;
  if new.status = 'checked_in' and r.zone = 'office' then
    update public.visit_participants
       set badge_code = encode(extensions.gen_random_bytes(16), 'hex')
     where id = new.participant_id and badge_code is null;
  elsif new.status = 'checked_out' and r.today >= r.expected_end_date then
    update public.visit_participants set status = 'checked_out'
     where id = new.participant_id and status = 'expected';
  end if;
  perform private.visitor_activity_touch(array[new.participant_id]);
  return null;
end;
$$;

-- Refusal: only the visit's host, on an arrival awaiting the host (also after the waiting period), with an active
-- reason; refused_by and refused_at are set here.
create function private.refusal_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  select a.status, a.participant_id, v.host_user_id
    into r
    from public.visit_arrivals a
    join public.visit_participants p on p.id = a.participant_id
    join public.visits v on v.id = p.visit_id
   where a.id = new.arrival_id;
  if auth.uid() is null or auth.uid() is distinct from r.host_user_id then
    raise exception 'only the visit''s host refuses' using errcode = '42501';
  end if;
  if r.participant_id is distinct from new.participant_id or r.status is distinct from 'awaiting_host' then
    raise exception 'only an arrival awaiting the host is refused' using errcode = '23514';
  end if;
  if not exists (select 1 from public.host_refusal_reasons h where h.id = new.reason_id and h.is_active) then
    raise exception 'the refusal reason must be active' using errcode = '23514';
  end if;
  new.refused_by := auth.uid();
  new.refused_at := now();
  new.created_at := now();
  return new;
end;
$$;

-- After a refusal the arrival and the participant are refused (tokens follow the participant).
create function private.refusal_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.visit_arrivals
     set status = 'refused', host_decided_at = new.refused_at, host_decided_by = new.refused_by
   where id = new.arrival_id;
  update public.visit_participants set status = 'refused' where id = new.participant_id;
  return null;
end;
$$;

revoke execute on function private.visit_host_on_site() from public;
revoke execute on function private.visit_guard() from public;
revoke execute on function private.visit_after_update() from public;
revoke execute on function private.token_expiry() from public;
revoke execute on function private.participant_guard() from public;
revoke execute on function private.participant_after_change() from public;
revoke execute on function private.arrival_insert_guard() from public;
revoke execute on function private.arrival_update_guard() from public;
revoke execute on function private.arrival_after_change() from public;
revoke execute on function private.refusal_guard() from public;
revoke execute on function private.refusal_after_insert() from public;

create trigger visits_guard
before insert or update on public.visits
for each row execute function private.visit_guard();

create trigger visits_host_on_site
before insert or update of host_user_id on public.visits
for each row execute function private.visit_host_on_site();

create trigger visits_after_update
after update on public.visits
for each row execute function private.visit_after_update();

create trigger visit_participants_guard
before insert or update on public.visit_participants
for each row execute function private.participant_guard();

create trigger visit_participants_after_change
after insert or update on public.visit_participants
for each row execute function private.participant_after_change();

create trigger visit_arrivals_insert_guard
before insert on public.visit_arrivals
for each row execute function private.arrival_insert_guard();

create trigger visit_arrivals_update_guard
before update on public.visit_arrivals
for each row execute function private.arrival_update_guard();

create trigger visit_arrivals_after_change
after insert or update on public.visit_arrivals
for each row execute function private.arrival_after_change();

create trigger participant_refusals_guard
before insert on public.participant_refusals
for each row execute function private.refusal_guard();

create trigger participant_refusals_after_insert
after insert on public.participant_refusals
for each row execute function private.refusal_after_insert();

create trigger participant_access_tokens_expiry
before insert on public.participant_access_tokens
for each row execute function private.token_expiry();

-- updated_at and ownership immutability (unit 5 and unit 1 functions)
create trigger visits_updated_at
before update on public.visits
for each row execute function private.set_updated_at();

create trigger visit_participants_updated_at
before update on public.visit_participants
for each row execute function private.set_updated_at();

create trigger visit_arrivals_updated_at
before update on public.visit_arrivals
for each row execute function private.set_updated_at();

create trigger visits_ownership_immutable
before update on public.visits
for each row execute function private.ownership_immutable();

create trigger visit_participants_ownership_immutable
before update on public.visit_participants
for each row execute function private.ownership_immutable();

create trigger visit_arrivals_ownership_immutable
before update on public.visit_arrivals
for each row execute function private.ownership_immutable();

create trigger participant_refusals_ownership_immutable
before update on public.participant_refusals
for each row execute function private.ownership_immutable();

create trigger participant_access_tokens_ownership_immutable
before update on public.participant_access_tokens
for each row execute function private.ownership_immutable();

-- Row level security and grants
alter table public.visits enable row level security;
alter table public.visit_participants enable row level security;
alter table public.visit_arrivals enable row level security;
alter table public.participant_refusals enable row level security;
alter table public.participant_access_tokens enable row level security;

revoke all on table public.visits, public.visit_participants, public.visit_arrivals, public.participant_refusals,
  public.participant_access_tokens
  from anon, authenticated, service_role;
grant select on table public.visits, public.visit_participants, public.visit_arrivals, public.participant_refusals
  to authenticated;
grant insert (id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
              expected_start_time, expected_end_time, created_by),
      update (visit_type_id, host_user_id, purpose, start_date, expected_end_date, expected_start_time,
              expected_end_time, cancelled_at)
  on table public.visits to authenticated;
grant insert (id, client_id, site_id, visit_id, visitor_id, company_name, vehicle_plate),
      update (status, company_name, vehicle_plate)
  on table public.visit_participants to authenticated;
grant insert (id, client_id, site_id, participant_id, arrival_date), update (status, blocked_gate, checkout_method)
  on table public.visit_arrivals to authenticated;
grant insert (participant_id, client_id, site_id, arrival_id, reason_id) on table public.participant_refusals
  to authenticated;

-- visits: read scope in private.visit_readable; platform admins with a support session, read only. Insert: client-
-- admins office visits at any site of their client (IDEA-016); at the caller's own site, site-responsibles any zone,
-- reception any zone, hosts office visits where they are host, security gate visits. Edit and cancel: the client-
-- admin who created the visit, the site-responsibles of its site, its host.
create policy visits_select on public.visits
for select to authenticated
using ((select private.has_support_access(client_id)) or private.visit_readable(id));

create policy visits_insert on public.visits
for insert to authenticated
with check (
  client_id = (select private.current_client_id())
  and created_by = (select auth.uid())
  and (
    ((select private.is_client_admin())
     and exists (select 1 from public.visit_types t
                  where t.id = visits.visit_type_id and t.client_id = visits.client_id and t.zone = 'office'))
    or (site_id = (select private.current_site_id())
        and ((select private.is_site_responsible())
             or (select private.is_reception())
             or ((select private.is_host()) and host_user_id = (select auth.uid())
                 and exists (select 1 from public.visit_types t
                              where t.id = visits.visit_type_id and t.zone = 'office'))
             or ((select private.is_security())
                 and exists (select 1 from public.visit_types t
                              where t.id = visits.visit_type_id and t.zone = 'gate'))))
  )
);

create policy visits_update on public.visits
for update to authenticated
using (
  client_id = (select private.current_client_id())
  and (((select private.is_client_admin()) and created_by = (select auth.uid()))
       or (site_id = (select private.current_site_id())
           and ((select private.is_site_responsible())
                or ((select private.is_host()) and host_user_id = (select auth.uid())))))
)
with check (
  client_id = (select private.current_client_id())
  and (((select private.is_client_admin()) and created_by = (select auth.uid()))
       or (site_id = (select private.current_site_id())
           and ((select private.is_site_responsible())
                or ((select private.is_host()) and host_user_id = (select auth.uid())))))
);

-- visit_participants: read scope in private.participant_readable. Insert: editors of the visit, reception and
-- security (gate visits) of its site. Update: editors of the visit.
create policy visit_participants_select on public.visit_participants
for select to authenticated
using ((select private.has_support_access(client_id)) or private.participant_readable(id));

create policy visit_participants_insert on public.visit_participants
for insert to authenticated
with check (client_id = (select private.current_client_id()) and private.participant_insertable(visit_id));

create policy visit_participants_update on public.visit_participants
for update to authenticated
using (client_id = (select private.current_client_id()) and private.visit_writable(visit_id))
with check (client_id = (select private.current_client_id()) and private.visit_writable(visit_id));

-- visit_arrivals: read as the participant. Insert and update: reception, security and site-responsibles of the
-- site; update also the visit's host. The triggers decide which transition each one makes.
create policy visit_arrivals_select on public.visit_arrivals
for select to authenticated
using ((select private.has_support_access(client_id)) or private.participant_readable(participant_id));

create policy visit_arrivals_insert on public.visit_arrivals
for insert to authenticated
with check (
  client_id = (select private.current_client_id())
  and site_id = (select private.current_site_id())
  and ((select private.is_reception()) or (select private.is_security()) or (select private.is_site_responsible()))
);

create policy visit_arrivals_update on public.visit_arrivals
for update to authenticated
using (
  client_id = (select private.current_client_id())
  and ((site_id = (select private.current_site_id())
        and ((select private.is_reception()) or (select private.is_security())
             or (select private.is_site_responsible())))
       or private.participant_host(participant_id))
)
with check (
  client_id = (select private.current_client_id())
  and ((site_id = (select private.current_site_id())
        and ((select private.is_reception()) or (select private.is_security())
             or (select private.is_site_responsible())))
       or private.participant_host(participant_id))
);

-- participant_refusals: the host who refused, the site-responsibles of the site, client-admins; platform admins with
-- a support session, read only; never reception or security. Insert: the visit's host.
create policy participant_refusals_select on public.participant_refusals
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin())
           or (site_id = (select private.current_site_id()) and (select private.is_site_responsible()))
           or refused_by = (select auth.uid())))
);

create policy participant_refusals_insert on public.participant_refusals
for insert to authenticated
with check (client_id = (select private.current_client_id()) and private.participant_host(participant_id));

-- visitors and visitor_contacts (unit 5 policies, one per command): site accounts now read through a readable
-- participation; security never reads contacts.
alter policy visitors_select on public.visitors
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin()) or private.visitor_readable(id)))
);

alter policy visitor_contacts_select on public.visitor_contacts
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin())
           or (not (select private.is_security()) and private.visitor_readable(visitor_id))))
);

-- Audit: generic trigger on the five tables; purpose, company, plate, badge and token hash stay masked.
create trigger visits_audit
after insert or update or delete on public.visits
for each row execute function private.audit_row_change(
  'client_id', 'site_id', 'visit_type_id', 'host_user_id', 'start_date', 'expected_end_date', 'expected_start_time',
  'expected_end_time', 'created_by', 'cancelled_at', 'cancelled_by', 'created_at', 'updated_at');

create trigger visit_participants_audit
after insert or update or delete on public.visit_participants
for each row execute function private.audit_row_change(
  'client_id', 'site_id', 'visit_id', 'visitor_id', 'status', 'created_at', 'updated_at');

create trigger visit_arrivals_audit
after insert or update or delete on public.visit_arrivals
for each row execute function private.audit_row_change(
  'client_id', 'site_id', 'participant_id', 'arrival_date', 'status', 'blocked_gate', 'host_notified_at',
  'wait_expires_at', 'host_decided_at', 'host_decided_by', 'checked_in_at', 'checked_in_by', 'checked_out_at',
  'checked_out_by', 'checkout_method', 'created_at', 'updated_at');

create trigger participant_refusals_audit
after insert or update or delete on public.participant_refusals
for each row execute function private.audit_row_change(
  'client_id', 'site_id', 'arrival_id', 'reason_id', 'refused_by', 'refused_at', 'created_at');

create trigger participant_access_tokens_audit
after insert or update or delete on public.participant_access_tokens
for each row execute function private.audit_row_change(
  'client_id', 'participant_id', 'purpose', 'expires_at', 'used_at', 'revoked_at', 'created_at');
