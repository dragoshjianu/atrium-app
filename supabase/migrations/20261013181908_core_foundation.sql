-- Unit 1 core_foundation (SPRINTS.md, Sprint 3, task 4).
-- Decisions: docs/schema/core.md (Function placement; Audit log; Platform constants; Client ownership).
-- Class 2 items decided 2026-10-13: the schema `private` (moved from unit 2), no extension in this unit,
-- the audit_log columns and attribution, the retention exception enforced by age, the purge suppression
-- flag deferred to the purge migration (SPRINTS.md, Planned sprints).
-- Class 1 choices: AFTER ROW audit trigger; search_path = '' and qualified names in every function;
-- audit_log identity GENERATED ALWAYS; indexes on (client_id, occurred_at), (entity_table, entity_id)
-- and (occurred_at); primary-key columns are left out of `changes` (entity_id carries them); errors use
-- SQLSTATE 42501 for append-only violations and 23514 for ownership changes.
-- The generic audit trigger calls private.is_platform_admin(), created in unit 2 (core_identity);
-- no table is audited before unit 2, so the call is never reached earlier.

-- Schema for functions that are not part of the API. The Data API does not expose it.
create schema private;
revoke all on schema private from public;

-- Platform constants: STABLE, changed only by migration (CREATE OR REPLACE).
create function private.platform_audit_retention_months()
returns integer
language sql
stable
set search_path = ''
as $$ select 24 $$;

create function private.platform_module_grace_days()
returns integer
language sql
stable
set search_path = ''
as $$ select 30 $$;

revoke execute on function private.platform_audit_retention_months() from public;
revoke execute on function private.platform_module_grace_days() from public;

-- Audit log: generic, append-only.
create table public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  client_id uuid,
  site_id uuid,
  actor_user_id uuid,
  actor_kind text not null check (actor_kind in ('platform_admin', 'client_user', 'system')),
  action text not null check (action ~ '^[a-z][a-z0-9_]*$'),
  entity_table text not null,
  entity_id text,
  changes jsonb not null default '{}'::jsonb check (jsonb_typeof(changes) = 'object')
);

create index audit_log_client_occurred_idx on public.audit_log (client_id, occurred_at);
create index audit_log_entity_idx on public.audit_log (entity_table, entity_id);
create index audit_log_occurred_idx on public.audit_log (occurred_at);

alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, authenticated, service_role;
revoke all on sequence public.audit_log_id_seq from anon, authenticated, service_role;
grant select on table public.audit_log to authenticated;
-- Read policies (platform_admins all rows, client-admins their client) come with the identity helpers
-- in unit 2; until then RLS returns no row.

-- Append-only guard. UPDATE and TRUNCATE are always blocked. DELETE passes only for entries older than
-- the retention constant. An insert always gets occurred_at = now(), so no entry can be backdated.
create function private.audit_log_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.occurred_at := now();
    return new;
  elsif tg_op = 'DELETE' then
    if old.occurred_at >= now() - make_interval(months => private.platform_audit_retention_months()) then
      raise exception 'audit_log is append-only: entry % is within the retention period', old.id
        using errcode = '42501';
    end if;
    return old;
  elsif tg_op = 'UPDATE' then
    raise exception 'audit_log is append-only: UPDATE is not allowed' using errcode = '42501';
  else
    raise exception 'audit_log is append-only: TRUNCATE is not allowed' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function private.audit_log_guard() from public;

create trigger audit_log_guard_row
before insert or update or delete on public.audit_log
for each row execute function private.audit_log_guard();

create trigger audit_log_guard_truncate
before truncate on public.audit_log
for each statement execute function private.audit_log_guard();

-- Generic audit trigger. Attach AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW; the trigger arguments are
-- the allowlist: columns whose values are recorded. Any other changed column is recorded by name only.
create function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_allow text[] := coalesce(tg_argv, '{}'::text[]);
  v_pk text[];
  v_values jsonb := '{}'::jsonb;
  v_masked text[] := '{}'::text[];
  v_key text;
  v_entity_id text;
  v_client_id uuid;
  v_site_id uuid;
  v_uid uuid := auth.uid();
  v_kind text;
begin
  select array_agg(a.attname::text order by k.ord)
    into v_pk
    from pg_catalog.pg_index i
    cross join lateral unnest(i.indkey::int2[]) with ordinality as k(attnum, ord)
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
   where i.indrelid = tg_relid
     and i.indisprimary;

  for v_key in select k from jsonb_object_keys(v_row) as k order by k loop
    continue when v_key = any (coalesce(v_pk, '{}'::text[]));
    if tg_op = 'UPDATE' then
      continue when (v_old -> v_key) is not distinct from (v_new -> v_key);
    else
      continue when jsonb_typeof(v_row -> v_key) = 'null';
    end if;
    if v_key = any (v_allow) then
      v_values := v_values || jsonb_build_object(v_key,
        case tg_op
          when 'INSERT' then jsonb_build_object('new', v_new -> v_key)
          when 'DELETE' then jsonb_build_object('old', v_old -> v_key)
          else jsonb_build_object('old', v_old -> v_key, 'new', v_new -> v_key)
        end);
    else
      v_masked := v_masked || v_key;
    end if;
  end loop;

  if tg_op = 'UPDATE' and v_values = '{}'::jsonb and cardinality(v_masked) = 0 then
    return null;
  end if;

  if v_pk is not null then
    select string_agg(v_row ->> u.col, '/' order by u.ord)
      into v_entity_id
      from unnest(v_pk) with ordinality as u(col, ord);
  end if;

  if tg_table_schema = 'public' and tg_table_name = 'clients' then
    v_client_id := (v_row ->> 'id')::uuid;
  else
    v_client_id := (v_row ->> 'client_id')::uuid;
  end if;
  if tg_table_schema = 'public' and tg_table_name = 'sites' then
    v_site_id := (v_row ->> 'id')::uuid;
  else
    v_site_id := (v_row ->> 'site_id')::uuid;
  end if;

  if v_uid is null or pg_catalog.pg_trigger_depth() > 1 then
    v_kind := 'system';
  elsif private.is_platform_admin() then
    v_kind := 'platform_admin';
  else
    v_kind := 'client_user';
  end if;

  insert into public.audit_log
    (client_id, site_id, actor_user_id, actor_kind, action, entity_table, entity_id, changes)
  values
    (v_client_id, v_site_id, v_uid, v_kind, lower(tg_op), tg_table_name, v_entity_id,
     jsonb_build_object('values', v_values, 'masked', to_jsonb(v_masked)));
  return null;
end;
$$;

revoke execute on function private.audit_row_change() from public;

-- Ownership immutability. Attach BEFORE UPDATE FOR EACH ROW on `sites` and on every table holding
-- client or site data: client_id and site_id never change.
create function private.ownership_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(old) -> 'client_id') is distinct from (to_jsonb(new) -> 'client_id')
     or (to_jsonb(old) -> 'site_id') is distinct from (to_jsonb(new) -> 'site_id') then
    raise exception 'ownership columns are immutable: client_id and site_id cannot change on %', tg_table_name
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.ownership_immutable() from public;
