-- Unit 3 activation (SPRINTS.md, Sprint 3, task 6).
-- Decisions: docs/schema/activation.md (Registries; Module activation per client; Feature activation; Grace period
-- and purge, the deadline only); docs/schema/core.md (Function placement; Client ownership; Value lists; Audit log).
-- Class 2 items decided 2026-10-14: no write path from the API to client_modules and feature_activations in this
-- unit (BACKLOG.md, open question 10); integrity triggers that set the activation timestamps to server time; the
-- generic audit trigger records activations, deactivations and toggles, and the registries are not audited; read
-- access to the registries and the activation tables; English module labels; feature_activations.id as primary key.
-- Class 1 choices: snake_case CHECK on registry codes and non-blank labels; foreign keys ON DELETE RESTRICT; the
-- guards replace any caller value of activated_at, deactivated_at and purged_at with now() and reject every other
-- change; a client_modules row can be deleted only by direct SQL (no grant, no guard); is_module_active is SECURITY
-- DEFINER, so that RLS on client_modules does not hide rows from its caller, and gets no grant in this unit (its
-- first RLS caller comes with unit 4); module_purge_deadline is SECURITY INVOKER with no grant (the purge job and
-- the notifications come later); indexes on the client_id columns the policies filter on; no updated_at (the audit
-- log keeps the history); errors use SQLSTATE 23514.
-- No purge function and no purge job in this unit (SPRINTS.md, Planned sprints).

-- Registries: platform-wide, changed only by migration.
create table public.modules (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  label text not null check (btrim(label) <> ''),
  is_mandatory boolean not null,
  created_at timestamptz not null default now()
);

insert into public.modules (code, label, is_mandatory) values
  ('visitors', 'Visitors', true),
  ('permanent_contractors', 'Permanent Contractors', false),
  ('workforce', 'Workforce', false),
  ('hse', 'HSE', false),
  ('security_management', 'Security Management', false),
  ('compliance', 'Compliance', false),
  ('emergency_response', 'Emergency Response', false);

-- Empty in v1: a feature enters by migration when its idea is promoted. module_code NULL means a core feature.
create table public.features (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  module_code text references public.modules (code) on delete restrict,
  label text not null check (btrim(label) <> ''),
  toggle_level text not null check (toggle_level in ('platform', 'client', 'site')),
  created_at timestamptz not null default now()
);

-- Module activation per client. Mandatory modules have no row.
create table public.client_modules (
  client_id uuid not null references public.clients (id) on delete restrict,
  module_code text not null references public.modules (code) on delete restrict,
  is_active boolean not null default true,
  activated_at timestamptz not null default now(),
  deactivated_at timestamptz,
  purged_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (client_id, module_code),
  check (is_active = (deactivated_at is null)),
  check (purged_at is null or not is_active)
);

-- Feature activation: per client, or per site for a feature with toggle_level site.
create table public.feature_activations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  site_id uuid,
  feature_code text not null references public.features (code) on delete restrict,
  is_active boolean not null default true,
  activated_at timestamptz not null default now(),
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  check (is_active = (deactivated_at is null)),
  foreign key (site_id, client_id) references public.sites (id, client_id) on delete restrict
);

create unique index feature_activations_client_feature_key
  on public.feature_activations (client_id, feature_code) where site_id is null;
create unique index feature_activations_site_feature_key
  on public.feature_activations (site_id, feature_code) where site_id is not null;
create index feature_activations_client_idx on public.feature_activations (client_id);

-- client_modules: an insert activates (never a mandatory module); afterwards only is_active and purged_at change.
-- Deactivation sets deactivated_at; reactivation sets activated_at again and clears deactivated_at and purged_at;
-- purged_at is set once, on an inactive row. The timestamps are always server time.
create function private.client_module_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.modules m where m.code = new.module_code and m.is_mandatory) then
      raise exception 'module % is mandatory and has no activation row', new.module_code using errcode = '23514';
    end if;
    if not new.is_active or new.deactivated_at is not null or new.purged_at is not null then
      raise exception 'a client module is inserted active' using errcode = '23514';
    end if;
    new.activated_at := now();
    return new;
  end if;
  if (to_jsonb(new) - array['is_active', 'activated_at', 'deactivated_at', 'purged_at'])
     is distinct from (to_jsonb(old) - array['is_active', 'activated_at', 'deactivated_at', 'purged_at']) then
    raise exception 'only is_active and purged_at can change on a client module' using errcode = '23514';
  end if;
  if old.is_active and not new.is_active then
    if new.purged_at is not null then
      raise exception 'a client module is purged only after its deactivation' using errcode = '23514';
    end if;
    new.activated_at := old.activated_at;
    new.deactivated_at := now();
  elsif not old.is_active and new.is_active then
    new.activated_at := now();
    new.deactivated_at := null;
    new.purged_at := null;
  else
    new.activated_at := old.activated_at;
    new.deactivated_at := old.deactivated_at;
    if new.purged_at is distinct from old.purged_at then
      if new.is_active or old.purged_at is not null or new.purged_at is null then
        raise exception 'purged_at is set once, on an inactive client module' using errcode = '23514';
      end if;
      new.purged_at := now();
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.client_module_guard() from public;

create trigger client_modules_guard
before insert or update on public.client_modules
for each row execute function private.client_module_guard();

-- feature_activations: site_id is set exactly when the feature's toggle_level is site; an insert activates;
-- afterwards only is_active changes, with server time.
create function private.feature_activation_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_level text;
begin
  if tg_op = 'INSERT' then
    select f.toggle_level into v_level from public.features f where f.code = new.feature_code;
    if v_level is not null and (new.site_id is not null) <> (v_level = 'site') then
      raise exception 'feature % has toggle_level %: site_id must be %', new.feature_code, v_level,
        case when v_level = 'site' then 'set' else 'null' end using errcode = '23514';
    end if;
    if not new.is_active or new.deactivated_at is not null then
      raise exception 'a feature activation is inserted active' using errcode = '23514';
    end if;
    new.activated_at := now();
    return new;
  end if;
  if (to_jsonb(new) - array['is_active', 'activated_at', 'deactivated_at'])
     is distinct from (to_jsonb(old) - array['is_active', 'activated_at', 'deactivated_at']) then
    raise exception 'only is_active can change on a feature activation' using errcode = '23514';
  end if;
  if old.is_active and not new.is_active then
    new.activated_at := old.activated_at;
    new.deactivated_at := now();
  elsif not old.is_active and new.is_active then
    new.activated_at := now();
    new.deactivated_at := null;
  else
    new.activated_at := old.activated_at;
    new.deactivated_at := old.deactivated_at;
  end if;
  return new;
end;
$$;

revoke execute on function private.feature_activation_guard() from public;

create trigger feature_activations_guard
before insert or update on public.feature_activations
for each row execute function private.feature_activation_guard();

-- Ownership immutability (unit 1 function)
create trigger client_modules_ownership_immutable
before update on public.client_modules
for each row execute function private.ownership_immutable();

create trigger feature_activations_ownership_immutable
before update on public.feature_activations
for each row execute function private.ownership_immutable();

-- True when the module is mandatory or the client's row exists and is active. No row means inactive.
create function private.is_module_active(p_client_id uuid, p_module_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.modules m where m.code = p_module_code and m.is_mandatory)
      or exists (select 1
                   from public.client_modules cm
                  where cm.client_id = p_client_id
                    and cm.module_code = p_module_code
                    and cm.is_active)
$$;

-- Purge deadline of a deactivated module: deactivated_at plus the grace period; NULL when the module is active,
-- mandatory or has no row. No stored column (docs/schema/activation.md, Grace period and purge).
create function private.module_purge_deadline(p_client_id uuid, p_module_code text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select cm.deactivated_at + make_interval(days => private.platform_module_grace_days())
    from public.client_modules cm
   where cm.client_id = p_client_id
     and cm.module_code = p_module_code
     and not cm.is_active
$$;

revoke execute on function private.is_module_active(uuid, text) from public;
revoke execute on function private.module_purge_deadline(uuid, text) from public;

-- Row level security and grants: authenticated reads; no write path from the API in this unit.
alter table public.modules enable row level security;
alter table public.features enable row level security;
alter table public.client_modules enable row level security;
alter table public.feature_activations enable row level security;

revoke all on table public.modules, public.features, public.client_modules, public.feature_activations
  from anon, authenticated, service_role;
grant select on table public.modules, public.features, public.client_modules, public.feature_activations
  to authenticated;

-- Registries: every signed-in account (no client data).
create policy modules_select on public.modules
for select to authenticated
using (true);

create policy features_select on public.features
for select to authenticated
using (true);

-- client_modules: platform admins all rows (account configuration, no session); client-admins every row of their
-- client; the other accounts of the client only the active rows.
create policy client_modules_select on public.client_modules
for select to authenticated
using (
  (select private.is_platform_admin())
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin()) or is_active))
);

-- feature_activations: platform admins all rows; client-admins every row of their client; the other accounts of
-- the client the active rows at client level and those of their own site.
create policy feature_activations_select on public.feature_activations
for select to authenticated
using (
  (select private.is_platform_admin())
  or (client_id = (select private.current_client_id())
      and ((select private.is_client_admin())
           or (is_active and (site_id is null or site_id = (select private.current_site_id())))))
);

-- Audit: generic trigger on the activation tables, every column in the allowlist (no personal data). The
-- registries change only by migration and are not audited.
create trigger client_modules_audit
after insert or update or delete on public.client_modules
for each row execute function private.audit_row_change(
  'is_active', 'activated_at', 'deactivated_at', 'purged_at', 'created_at');

create trigger feature_activations_audit
after insert or update or delete on public.feature_activations
for each row execute function private.audit_row_change(
  'client_id', 'site_id', 'feature_code', 'is_active', 'activated_at', 'deactivated_at', 'created_at');
