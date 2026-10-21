-- Unit 4 visitor_settings (SPRINTS.md, Sprint 3, task 7).
-- Decisions: docs/schema/core.md (Module settings; Function placement; Audit log); docs/schema/visitors.md
-- (visitor_client_settings and visitor_site_settings).
-- Class 2 items decided 2026-10-20: the policies of this unit do not call is_module_active, since Visitors is
-- mandatory (docs/schema/visitors.md), and it still gets no grant; the comment of unit 3 that announced its
-- first RLS caller here no longer holds. visitor_site_effective_settings is an RPC in public, SECURITY INVOKER,
-- executable only by authenticated. Read access: client-admins the client row and every site row of their
-- client; site accounts the client row and their own site's row; platform admins only through a support
-- session, read only. The shorten-only trigger checks a retention on insert and when it changes. The client
-- row follows its client (ON DELETE CASCADE). 0000_invariants gets an eighth invariant for functions in public.
-- Class 1 choices: a site row holds at least one override (CHECK), since it exists only while the site has one;
-- private.is_site_responsible() reads only the caller's own membership, so it reveals nothing about others;
-- the clients trigger and the shorten-only trigger are SECURITY DEFINER, so they never depend on the caller's
-- read policy; the existing clients get their row in this migration; column grants limit writes to the setting
-- columns; no updated_at (the audit log keeps the history); index on visitor_site_settings.client_id; errors
-- use SQLSTATE 23514. A retention lowered on the client concurrently with a site write can leave an override
-- above it, which is the documented ineffective override (effective value LEAST).

-- Client settings: one row per client, created by a trigger; the column DEFAULTs are the platform defaults.
create table public.visitor_client_settings (
  client_id uuid primary key references public.clients (id) on delete cascade,
  auto_checkout_time time not null default '22:00',
  working_hours_start time not null default '08:00',
  working_hours_end time not null default '18:00',
  host_wait_minutes smallint not null default 25 check (host_wait_minutes between 5 and 120),
  number_retention_months smallint not null default 12 check (number_retention_months > 0),
  retention_months smallint not null default 12 check (retention_months > 0),
  created_at timestamptz not null default now(),
  check (working_hours_end > working_hours_start)
);

-- Site overrides: NULL means no override for that setting; the working hours are set as a pair.
create table public.visitor_site_settings (
  site_id uuid primary key,
  client_id uuid not null,
  auto_checkout_time time,
  working_hours_start time,
  working_hours_end time,
  host_wait_minutes smallint check (host_wait_minutes between 5 and 120),
  number_retention_months smallint check (number_retention_months > 0),
  retention_months smallint check (retention_months > 0),
  created_at timestamptz not null default now(),
  check ((working_hours_start is null) = (working_hours_end is null)),
  check (working_hours_end > working_hours_start),
  check (num_nonnulls(auto_checkout_time, working_hours_start, host_wait_minutes, number_retention_months,
                      retention_months) > 0),
  foreign key (site_id, client_id) references public.sites (id, client_id) on delete cascade
);

create index visitor_site_settings_client_idx on public.visitor_site_settings (client_id);

-- A new client gets its row with the platform defaults.
create function private.visitor_client_settings_create()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.visitor_client_settings (client_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;

revoke execute on function private.visitor_client_settings_create() from public;

create trigger clients_visitor_settings_create
after insert on public.clients
for each row execute function private.visitor_client_settings_create();

-- A retention can only be shortened on a site: checked on insert and when the value changes, against the
-- client's current value. An override that a later client change made ineffective does not block other edits.
create function private.visitor_site_retention_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client public.visitor_client_settings%rowtype;
begin
  select * into v_client from public.visitor_client_settings c where c.client_id = new.client_id;
  if not found then
    raise exception 'client % has no visitor settings', new.client_id using errcode = '23514';
  end if;
  if new.number_retention_months is not null
     and (tg_op = 'INSERT' or new.number_retention_months is distinct from old.number_retention_months)
     and new.number_retention_months > v_client.number_retention_months then
    raise exception 'number_retention_months % exceeds the client value %', new.number_retention_months,
      v_client.number_retention_months using errcode = '23514';
  end if;
  if new.retention_months is not null
     and (tg_op = 'INSERT' or new.retention_months is distinct from old.retention_months)
     and new.retention_months > v_client.retention_months then
    raise exception 'retention_months % exceeds the client value %', new.retention_months,
      v_client.retention_months using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.visitor_site_retention_guard() from public;

create trigger visitor_site_settings_retention_guard
before insert or update on public.visitor_site_settings
for each row execute function private.visitor_site_retention_guard();

-- Ownership immutability (unit 1 function)
create trigger visitor_client_settings_ownership_immutable
before update on public.visitor_client_settings
for each row execute function private.ownership_immutable();

create trigger visitor_site_settings_ownership_immutable
before update on public.visitor_site_settings
for each row execute function private.ownership_immutable();

-- RLS helper: true when the caller is the responsible of their one site.
create function private.is_site_responsible()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select m.is_responsible from public.site_members m where m.user_id = auth.uid()), false)
$$;

revoke execute on function private.is_site_responsible() from public;
grant execute on function private.is_site_responsible() to authenticated;

-- Effective values of a site, for the jobs and the server (RPC). SECURITY INVOKER: the caller's RLS applies,
-- so a site whose settings the caller cannot read returns no row.
create function public.visitor_site_effective_settings(p_site_id uuid)
returns table (
  site_id uuid,
  client_id uuid,
  auto_checkout_time time,
  working_hours_start time,
  working_hours_end time,
  host_wait_minutes smallint,
  number_retention_months smallint,
  retention_months smallint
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
         least(cs.retention_months, ss.retention_months)
    from public.sites s
    join public.visitor_client_settings cs on cs.client_id = s.client_id
    left join public.visitor_site_settings ss on ss.site_id = s.id
   where s.id = p_site_id
$$;

revoke execute on function public.visitor_site_effective_settings(uuid) from public, anon, service_role;
grant execute on function public.visitor_site_effective_settings(uuid) to authenticated;

-- Row level security and grants
alter table public.visitor_client_settings enable row level security;
alter table public.visitor_site_settings enable row level security;

revoke all on table public.visitor_client_settings, public.visitor_site_settings
  from anon, authenticated, service_role;
grant select on table public.visitor_client_settings, public.visitor_site_settings to authenticated;
grant update (auto_checkout_time, working_hours_start, working_hours_end, host_wait_minutes,
              number_retention_months, retention_months)
  on table public.visitor_client_settings to authenticated;
grant insert (site_id, client_id, auto_checkout_time, working_hours_start, working_hours_end, host_wait_minutes,
              number_retention_months, retention_months),
      update (auto_checkout_time, working_hours_start, working_hours_end, host_wait_minutes,
              number_retention_months, retention_months),
      delete
  on table public.visitor_site_settings to authenticated;

-- visitor_client_settings: platform admins with a support session; client-admins and site accounts of the
-- client. Client-admins update their client's row; no insert or delete from the API.
create policy visitor_client_settings_select on public.visitor_client_settings
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin()) or (select private.current_site_id()) is not null))
);

create policy visitor_client_settings_update on public.visitor_client_settings
for update to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

-- visitor_site_settings: platform admins with a support session; client-admins every site of their client;
-- site accounts their own site. Client-admins write every site of their client, site-responsibles their own.
create policy visitor_site_settings_select on public.visitor_site_settings
for select to authenticated
using (
  (select private.has_support_access(client_id))
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin()) or site_id = (select private.current_site_id())))
);

create policy visitor_site_settings_insert on public.visitor_site_settings
for insert to authenticated
with check (
  client_id = (select private.current_client_id())
  and ((select private.is_client_admin())
       or (site_id = (select private.current_site_id()) and (select private.is_site_responsible())))
);

create policy visitor_site_settings_update on public.visitor_site_settings
for update to authenticated
using (
  client_id = (select private.current_client_id())
  and ((select private.is_client_admin())
       or (site_id = (select private.current_site_id()) and (select private.is_site_responsible())))
)
with check (
  client_id = (select private.current_client_id())
  and ((select private.is_client_admin())
       or (site_id = (select private.current_site_id()) and (select private.is_site_responsible())))
);

create policy visitor_site_settings_delete on public.visitor_site_settings
for delete to authenticated
using (
  client_id = (select private.current_client_id())
  and ((select private.is_client_admin())
       or (site_id = (select private.current_site_id()) and (select private.is_site_responsible())))
);

-- Audit: generic trigger, every column in the allowlist (settings hold no personal data). A row created by the
-- clients trigger is recorded as system.
create trigger visitor_client_settings_audit
after insert or update or delete on public.visitor_client_settings
for each row execute function private.audit_row_change(
  'auto_checkout_time', 'working_hours_start', 'working_hours_end', 'host_wait_minutes',
  'number_retention_months', 'retention_months', 'created_at');

create trigger visitor_site_settings_audit
after insert or update or delete on public.visitor_site_settings
for each row execute function private.audit_row_change(
  'client_id', 'auto_checkout_time', 'working_hours_start', 'working_hours_end', 'host_wait_minutes',
  'number_retention_months', 'retention_months', 'created_at');

-- Existing clients get their row with the platform defaults.
insert into public.visitor_client_settings (client_id)
select c.id from public.clients c
on conflict do nothing;
