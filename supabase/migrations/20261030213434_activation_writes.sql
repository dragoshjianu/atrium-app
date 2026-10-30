-- Unit 9 activation_writes (SPRINTS.md, Sprint 5, task 4).
-- Decisions: docs/schema/activation.md (Switches and write paths, V1 to V5; Unit 9 build, W1 to W7; Module
-- activation per client; Feature activation; Grace period and purge); docs/schema/core.md (Function placement; Audit
-- log; Write paths, E6).
-- Class 2 items decided 2026-10-30 (session 59, owner: "Aprob toate recomandarile"): W1, SECURITY INVOKER RPCs in
-- public with column grants and RLS policies for platform admins only, no grant on the timestamps, no DELETE; W2,
-- set_client_module_active, idempotent (an update, or an insert at the first activation); W3,
-- set_client_feature_active for the features with toggle_level platform only; W4, client_module_states for the
-- interface, with the deadline of module_purge_deadline, which authenticated may now execute with
-- platform_module_grace_days (both stay SECURITY INVOKER); W5, a deactivation changes only the row: no notification,
-- no purge, no reason; W6, the generic audit trigger records the actor; W7, the tests in 0090_activation_writes.
-- Class 1 choices: the RPCs check the caller, the registry entry and the client before writing (42501, 22023,
-- 23503, 23514), so that a call with no effect still fails for a wrong caller, and RLS stays the enforcement; an
-- unchanged row is still updated, the guard keeps its timestamps and the audit trigger writes no entry; a race on the
-- first activation gives 23505 from the key; client_module_states returns no row for a client the caller cannot read,
-- lists the mandatory module first, then by label, and reports a mandatory module as active; the 0010 and 0030 tests
-- no longer list platform_module_grace_days and module_purge_deadline among the functions authenticated cannot
-- execute; no seed change.

-- W1: writes only on these columns; no DELETE, no timestamp, no purged_at.
grant insert (client_id, module_code), update (is_active) on table public.client_modules to authenticated;
grant insert (client_id, feature_code), update (is_active) on table public.feature_activations to authenticated;

-- client_modules: platform admins insert and update; account configuration, no support session needed.
create policy client_modules_insert on public.client_modules
for insert to authenticated
with check ((select private.is_platform_admin()));

create policy client_modules_update on public.client_modules
for update to authenticated
using ((select private.is_platform_admin()))
with check ((select private.is_platform_admin()));

-- feature_activations (W3): platform admins, client-level rows of the features with toggle_level platform only.
create policy feature_activations_insert on public.feature_activations
for insert to authenticated
with check (
  (select private.is_platform_admin())
  and site_id is null
  and exists (select 1 from public.features f where f.code = feature_code and f.toggle_level = 'platform')
);

create policy feature_activations_update on public.feature_activations
for update to authenticated
using (
  (select private.is_platform_admin())
  and site_id is null
  and exists (select 1 from public.features f where f.code = feature_code and f.toggle_level = 'platform')
)
with check (
  (select private.is_platform_admin())
  and site_id is null
  and exists (select 1 from public.features f where f.code = feature_code and f.toggle_level = 'platform')
);

-- W2: switches an optional module of a client on or off. Activation updates the row or inserts it; deactivation
-- updates it, and a module with no row is already inactive. The guard of unit 3 sets the timestamps.
create function public.set_client_module_active(p_client_id uuid, p_module_code text, p_is_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mandatory boolean;
begin
  if not private.is_platform_admin() then
    raise exception 'only platform admins switch modules' using errcode = '42501';
  end if;
  if p_is_active is null then
    raise exception 'p_is_active is required' using errcode = '22023';
  end if;
  select m.is_mandatory into v_mandatory from public.modules m where m.code = p_module_code;
  if not found then
    raise exception 'module % does not exist', p_module_code using errcode = '23503';
  end if;
  if v_mandatory then
    raise exception 'module % is mandatory and cannot be switched', p_module_code using errcode = '23514';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id) then
    raise exception 'client % does not exist', p_client_id using errcode = '23503';
  end if;
  update public.client_modules
     set is_active = p_is_active
   where client_id = p_client_id
     and module_code = p_module_code;
  if not found and p_is_active then
    insert into public.client_modules (client_id, module_code) values (p_client_id, p_module_code);
  end if;
end;
$$;

-- W3: switches a feature with toggle_level platform on or off for a client, in the same way.
create function public.set_client_feature_active(p_client_id uuid, p_feature_code text, p_is_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_level text;
begin
  if not private.is_platform_admin() then
    raise exception 'only platform admins switch platform features' using errcode = '42501';
  end if;
  if p_is_active is null then
    raise exception 'p_is_active is required' using errcode = '22023';
  end if;
  select f.toggle_level into v_level from public.features f where f.code = p_feature_code;
  if not found then
    raise exception 'feature % does not exist', p_feature_code using errcode = '23503';
  end if;
  if v_level <> 'platform' then
    raise exception 'feature % has toggle_level %, not platform', p_feature_code, v_level using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id) then
    raise exception 'client % does not exist', p_client_id using errcode = '23503';
  end if;
  update public.feature_activations
     set is_active = p_is_active
   where client_id = p_client_id
     and feature_code = p_feature_code
     and site_id is null;
  if not found and p_is_active then
    insert into public.feature_activations (client_id, feature_code) values (p_client_id, p_feature_code);
  end if;
end;
$$;

-- W4: the modules of a client as the caller sees them under RLS, with the purge deadline of a deactivated module. No
-- row for a client the caller cannot read.
create function public.client_module_states(p_client_id uuid)
returns table (
  module_code text,
  label text,
  is_mandatory boolean,
  is_active boolean,
  activated_at timestamptz,
  deactivated_at timestamptz,
  purged_at timestamptz,
  purge_deadline timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.code, m.label, m.is_mandatory, m.is_mandatory or coalesce(cm.is_active, false), cm.activated_at,
         cm.deactivated_at, cm.purged_at, private.module_purge_deadline(p_client_id, m.code)
    from public.modules m
    left join public.client_modules cm on cm.client_id = p_client_id and cm.module_code = m.code
   where exists (select 1 from public.clients c where c.id = p_client_id)
   order by m.is_mandatory desc, m.label, m.code
$$;

revoke execute on function public.set_client_module_active(uuid, text, boolean) from public, anon, service_role;
revoke execute on function public.set_client_feature_active(uuid, text, boolean) from public, anon, service_role;
revoke execute on function public.client_module_states(uuid) from public, anon, service_role;
grant execute on function public.set_client_module_active(uuid, text, boolean) to authenticated;
grant execute on function public.set_client_feature_active(uuid, text, boolean) to authenticated;
grant execute on function public.client_module_states(uuid) to authenticated;

-- W4: client_module_states reads the deadline as the caller; both functions stay SECURITY INVOKER.
grant execute on function private.module_purge_deadline(uuid, text) to authenticated;
grant execute on function private.platform_module_grace_days() to authenticated;
