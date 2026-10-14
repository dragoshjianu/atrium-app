-- Unit 2 core_identity (SPRINTS.md, Sprint 3, task 5).
-- Decisions: docs/schema/core.md (Platform admins; Accounts and site membership; Client-admin scope;
-- Client ownership; Timestamps; Audit log; Platform support access; Identity tables).
-- Class 2 items decided 2026-10-14: test helpers outside migrations (supabase/tests/database/_tests_helpers.psql);
-- support sessions of at most 4 hours, opened and closed by the platform admin, never extended; read access to
-- the identity tables; no write path from the API to the identity tables in this unit; columns, CHECKs and
-- ON DELETE rules of the identity tables.
-- Class 1 choices: one SELECT policy per table, branches combined with OR; helpers called as (select ...);
-- the exclusivity trigger is SECURITY DEFINER and serializes on a transaction advisory lock per account;
-- UNIQUE (id, client_id) on users and UNIQUE (user_id, site_id) on site_members as targets of the composite
-- foreign keys of later units; indexes on the client_id, site_id and platform_admin_id columns the policies and
-- helpers filter on; no updated_at (the audit log keeps the history); errors use SQLSTATE 23514.

-- Platform constant: maximum duration of a support session.
create function private.platform_support_session_max_hours()
returns integer
language sql
stable
set search_path = ''
as $$ select 4 $$;

revoke execute on function private.platform_support_session_max_hours() from public;

-- Clients and sites
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  name text not null,
  address text not null,
  time_zone text not null,
  created_at timestamptz not null default now(),
  unique (id, client_id),
  unique (client_id, name)
);

-- A time zone must be a name known to the server (a CHECK cannot run a subquery).
create function private.site_time_zone_valid()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'unknown time zone: %', new.time_zone using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.site_time_zone_valid() from public;

create trigger sites_time_zone_valid
before insert or update of time_zone on public.sites
for each row execute function private.site_time_zone_valid();

-- Accounts
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  account_type text not null check (account_type in ('individual', 'shared')),
  display_name text not null,
  is_client_admin boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, client_id),
  unique (id, client_id, account_type),
  check (not is_client_admin or account_type = 'individual')
);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- An account is either a platform admin or a client user, never both. SECURITY DEFINER, so that RLS
-- cannot hide the other table's row; the advisory lock serializes concurrent inserts for one account.
create function private.account_kind_exclusive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (to_jsonb(new) ->> case when tg_table_name = 'users' then 'id' else 'user_id' end)::uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_kind:' || v_id::text, 0));
  if tg_table_name = 'users' then
    if exists (select 1 from public.platform_admins where user_id = v_id) then
      raise exception 'account % is a platform admin and cannot be a client user', v_id using errcode = '23514';
    end if;
  elsif exists (select 1 from public.users where id = v_id) then
    raise exception 'account % is a client user and cannot be a platform admin', v_id using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.account_kind_exclusive() from public;

create trigger users_account_kind_exclusive
before insert or update of id on public.users
for each row execute function private.account_kind_exclusive();

create trigger platform_admins_account_kind_exclusive
before insert or update of user_id on public.platform_admins
for each row execute function private.account_kind_exclusive();

-- Site membership: one row per individual account (one account, one site), one reception and one
-- security account per site.
create table public.site_members (
  user_id uuid primary key,
  site_id uuid not null,
  client_id uuid not null,
  account_type text not null default 'individual' check (account_type = 'individual'),
  is_responsible boolean not null default false,
  is_host boolean not null default false,
  is_hse boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, site_id),
  check (is_responsible or is_host or is_hse),
  foreign key (site_id, client_id) references public.sites (id, client_id) on delete restrict,
  foreign key (user_id, client_id, account_type) references public.users (id, client_id, account_type)
    on delete cascade
);

create index site_members_site_idx on public.site_members (site_id);
create index site_members_client_idx on public.site_members (client_id);

create table public.site_shared_accounts (
  site_id uuid not null,
  kind text not null check (kind in ('reception', 'security')),
  user_id uuid not null unique,
  client_id uuid not null,
  account_type text not null default 'shared' check (account_type = 'shared'),
  created_at timestamptz not null default now(),
  primary key (site_id, kind),
  foreign key (site_id, client_id) references public.sites (id, client_id) on delete restrict,
  foreign key (user_id, client_id, account_type) references public.users (id, client_id, account_type)
    on delete cascade
);

create index site_shared_accounts_client_idx on public.site_shared_accounts (client_id);

-- Platform support access
create table public.support_access_sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  platform_admin_id uuid not null references public.platform_admins (user_id) on delete restrict,
  reason text not null check (btrim(reason) <> ''),
  opened_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create index support_access_sessions_client_idx on public.support_access_sessions (client_id);
create index support_access_sessions_admin_idx on public.support_access_sessions (platform_admin_id);

-- Opening: opened_at = now(), not closed, now() < expires_at <= now() + the maximum (default: the maximum).
-- Afterwards only closed_at changes, once, to now(). SECURITY DEFINER, so that the platform constant needs
-- no grant to authenticated.
create function private.support_session_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max timestamptz := now() + make_interval(hours => private.platform_support_session_max_hours());
begin
  if tg_op = 'INSERT' then
    if new.closed_at is not null then
      raise exception 'a support session cannot be opened closed' using errcode = '23514';
    end if;
    new.opened_at := now();
    new.expires_at := coalesce(new.expires_at, v_max);
    if new.expires_at <= now() or new.expires_at > v_max then
      raise exception 'a support session must expire after now and within % hours',
        private.platform_support_session_max_hours() using errcode = '23514';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'closed_at') is distinct from (to_jsonb(old) - 'closed_at') then
    raise exception 'only closed_at can change on a support session' using errcode = '23514';
  end if;
  if old.closed_at is not null then
    raise exception 'support session % is already closed', old.id using errcode = '23514';
  end if;
  if new.closed_at is not null then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

revoke execute on function private.support_session_guard() from public;

create trigger support_access_sessions_guard
before insert or update on public.support_access_sessions
for each row execute function private.support_session_guard();

-- Ownership immutability (unit 1 function)
create trigger sites_ownership_immutable
before update on public.sites
for each row execute function private.ownership_immutable();

create trigger users_ownership_immutable
before update on public.users
for each row execute function private.ownership_immutable();

create trigger site_members_ownership_immutable
before update on public.site_members
for each row execute function private.ownership_immutable();

create trigger site_shared_accounts_ownership_immutable
before update on public.site_shared_accounts
for each row execute function private.ownership_immutable();

create trigger support_access_sessions_ownership_immutable
before update on public.support_access_sessions
for each row execute function private.ownership_immutable();

-- RLS helpers: STABLE, SECURITY DEFINER, in private. The tables are the source of truth; no JWT claim.
create function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

create function private.is_client_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.is_client_admin from public.users u where u.id = auth.uid()), false)
$$;

create function private.current_client_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.client_id from public.users u where u.id = auth.uid()
$$;

-- The one site of an individual member or of a shared account; NULL for a client-admin without a site
-- and for platform admins.
create function private.current_site_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.site_id from public.site_members m where m.user_id = auth.uid()),
    (select s.site_id from public.site_shared_accounts s where s.user_id = auth.uid()))
$$;

-- True only for the current platform admin's own session on that client: open and not expired. The
-- foreign key to platform_admins (ON DELETE RESTRICT) makes the session holder a platform admin.
create function private.has_support_access(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1
                   from public.support_access_sessions s
                  where s.client_id = p_client_id
                    and s.platform_admin_id = auth.uid()
                    and s.closed_at is null
                    and s.expires_at > now())
$$;

revoke execute on function private.is_platform_admin() from public;
revoke execute on function private.is_client_admin() from public;
revoke execute on function private.current_client_id() from public;
revoke execute on function private.current_site_id() from public;
revoke execute on function private.has_support_access(uuid) from public;

grant usage on schema private to authenticated;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.is_client_admin() to authenticated;
grant execute on function private.current_client_id() to authenticated;
grant execute on function private.current_site_id() to authenticated;
grant execute on function private.has_support_access(uuid) to authenticated;

-- Row level security and grants. authenticated reads; the only write path is the support session
-- (open and close) of a platform admin. Nothing for anon or service_role.
alter table public.clients enable row level security;
alter table public.sites enable row level security;
alter table public.users enable row level security;
alter table public.platform_admins enable row level security;
alter table public.site_members enable row level security;
alter table public.site_shared_accounts enable row level security;
alter table public.support_access_sessions enable row level security;

revoke all on table public.clients, public.sites, public.users, public.platform_admins,
  public.site_members, public.site_shared_accounts, public.support_access_sessions
  from anon, authenticated, service_role;
grant select on table public.clients, public.sites, public.users, public.platform_admins,
  public.site_members, public.site_shared_accounts, public.support_access_sessions
  to authenticated;
grant insert (client_id, platform_admin_id, reason, expires_at) on table public.support_access_sessions
  to authenticated;
grant update (closed_at) on table public.support_access_sessions to authenticated;

-- clients: platform admins all (account configuration, no session); client users their own client.
create policy clients_select on public.clients
for select to authenticated
using (
  (select private.is_platform_admin())
  or id = (select private.current_client_id())
);

-- sites: platform admins all; client-admins every site of their client; site accounts their own site.
create policy sites_select on public.sites
for select to authenticated
using (
  (select private.is_platform_admin())
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or id = (select private.current_site_id())
);

-- users: the own row; client-admins every user of their client; site accounts the accounts of their own
-- site; platform admins only with a support session on the client.
create policy users_select on public.users
for select to authenticated
using (
  id = (select auth.uid())
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or exists (select 1 from public.site_members m
              where m.user_id = users.id and m.site_id = (select private.current_site_id()))
  or exists (select 1 from public.site_shared_accounts s
              where s.user_id = users.id and s.site_id = (select private.current_site_id()))
  or private.has_support_access(client_id)
);

create policy site_members_select on public.site_members
for select to authenticated
using (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or site_id = (select private.current_site_id())
  or private.has_support_access(client_id)
);

create policy site_shared_accounts_select on public.site_shared_accounts
for select to authenticated
using (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or site_id = (select private.current_site_id())
  or private.has_support_access(client_id)
);

-- platform_admins: each platform admin reads only his own row.
create policy platform_admins_select on public.platform_admins
for select to authenticated
using (user_id = (select auth.uid()));

-- support_access_sessions: platform admins all; client-admins those of their client, read only.
create policy support_access_sessions_select on public.support_access_sessions
for select to authenticated
using (
  (select private.is_platform_admin())
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
);

create policy support_access_sessions_insert on public.support_access_sessions
for insert to authenticated
with check (platform_admin_id = (select auth.uid()) and (select private.is_platform_admin()));

create policy support_access_sessions_update on public.support_access_sessions
for update to authenticated
using (platform_admin_id = (select auth.uid()) and (select private.is_platform_admin()))
with check (platform_admin_id = (select auth.uid()) and (select private.is_platform_admin()));

-- audit_log (unit 1): platform admins all rows, client-admins the rows of their client.
create policy audit_log_select on public.audit_log
for select to authenticated
using (
  (select private.is_platform_admin())
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
);

-- Audit: generic trigger on every identity table. The arguments are the allowlist (states, dates, codes,
-- foreign keys); names, addresses, display names and the support reason stay masked.
create trigger clients_audit
after insert or update or delete on public.clients
for each row execute function private.audit_row_change('created_at');

create trigger sites_audit
after insert or update or delete on public.sites
for each row execute function private.audit_row_change('client_id', 'time_zone', 'created_at');

create trigger users_audit
after insert or update or delete on public.users
for each row execute function private.audit_row_change('client_id', 'account_type', 'is_client_admin', 'created_at');

create trigger platform_admins_audit
after insert or update or delete on public.platform_admins
for each row execute function private.audit_row_change('created_at');

create trigger site_members_audit
after insert or update or delete on public.site_members
for each row execute function private.audit_row_change(
  'site_id', 'client_id', 'account_type', 'is_responsible', 'is_host', 'is_hse', 'created_at');

create trigger site_shared_accounts_audit
after insert or update or delete on public.site_shared_accounts
for each row execute function private.audit_row_change('user_id', 'client_id', 'account_type', 'created_at');

create trigger support_access_sessions_audit
after insert or update or delete on public.support_access_sessions
for each row execute function private.audit_row_change(
  'client_id', 'platform_admin_id', 'opened_at', 'expires_at', 'closed_at', 'created_at');
