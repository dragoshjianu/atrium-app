-- Unit 8 identity_writes (SPRINTS.md, Sprint 4, task 3, step 2).
-- Decisions: docs/schema/core.md (Write paths; Identity tables; Function placement); docs/app.md E2, E3 and E6 to
-- E9 (session 47).
-- Class 2 items decided 2026-10-27 (session 48, owner: "aprob"): N1, every client keeps at least one client-admin,
-- checked at commit by constraint triggers on clients (insert) and users (is_client_admin cleared, delete), which
-- serialize per client on a transaction advisory lock; N2, an account that is not a client-admin belongs to a site
-- (its site_members or site_shared_accounts row), checked at commit; N3, a site-responsible writes only accounts
-- that are not client-admins and member rows that are not responsible, and leaves them so; N4, account_emails also
-- returns invitation_pending; N5, names, addresses and display names are not blank; N6, the seed writes the
-- identity rows in one transaction; N7, a caller with write rights who knows the id of an auth account without a
-- users row can attach it (such accounts exist only while an invitation is in flight): accepted. No DELETE on the
-- identity tables: removing an account goes with the disable path (BACKLOG.md, open question 10).
-- Class 1 choices: one policy per table and command, branches combined with OR; helpers called as (select ...);
-- column grants limit writes to the listed columns; the RPCs take the client id explicitly, and the composite
-- foreign keys check that a site and an account belong to it; no RETURNING on users, since a platform admin reads
-- users only with a support session; create_individual_account rejects site roles without a site (22023); one
-- function serves both N1 triggers and reads the client id through to_jsonb; invitation_pending is
-- email_confirmed_at IS NULL; invariant errors use SQLSTATE 23514.

-- N5: names, addresses and display names are not blank.
alter table public.clients add constraint clients_name_not_blank check (btrim(name) <> '');
alter table public.sites add constraint sites_name_not_blank check (btrim(name) <> '');
alter table public.sites add constraint sites_address_not_blank check (btrim(address) <> '');
alter table public.users add constraint users_display_name_not_blank check (btrim(display_name) <> '');

-- N1 (E7): every client keeps at least one client-admin. Checked at commit, so a client is created with its first
-- client-admin and two client-admins can be swapped in one transaction. The advisory lock serializes the checks of
-- one client: a second transaction checks after the first has committed and sees its change.
create function private.client_admin_required()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_id uuid := case when tg_table_name = 'clients' then (to_jsonb(new) ->> 'id')::uuid
                           else (to_jsonb(old) ->> 'client_id')::uuid end;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_admins:' || v_client_id::text, 0));
  if exists (select 1 from public.clients where id = v_client_id)
     and not exists (select 1 from public.users where client_id = v_client_id and is_client_admin) then
    raise exception 'client % must keep at least one client-admin', v_client_id using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke execute on function private.client_admin_required() from public;

create constraint trigger clients_client_admin_required
after insert on public.clients
deferrable initially deferred
for each row execute function private.client_admin_required();

create constraint trigger users_client_admin_required
after update of is_client_admin or delete on public.users
deferrable initially deferred
for each row when (old.is_client_admin)
execute function private.client_admin_required();

-- N2: an account that is not a client-admin belongs to a site: an individual account has its site_members row, a
-- shared account its site_shared_accounts row. Checked at commit, on the account's current state.
create function private.account_placed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text;
  v_admin boolean;
begin
  select u.account_type, u.is_client_admin into v_type, v_admin from public.users u where u.id = new.id;
  if not found or v_admin then
    return null;
  end if;
  if (v_type = 'individual' and not exists (select 1 from public.site_members m where m.user_id = new.id))
     or (v_type = 'shared' and not exists (select 1 from public.site_shared_accounts s where s.user_id = new.id)) then
    raise exception 'account % must be a client-admin or belong to a site', new.id using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke execute on function private.account_placed() from public;

create constraint trigger users_account_placed
after insert or update of is_client_admin on public.users
deferrable initially deferred
for each row when (not new.is_client_admin)
execute function private.account_placed();

-- N3: RLS helper: true when the account is a client-admin. SECURITY DEFINER, so that a site-responsible's policies
-- can check accounts he cannot read.
create function private.account_is_client_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.is_client_admin from public.users u where u.id = p_user_id), false)
$$;

revoke execute on function private.account_is_client_admin(uuid) from public;
grant execute on function private.account_is_client_admin(uuid) to authenticated;

-- E9, N4: email and invitation state of an account, from auth.users. Called only by public.account_emails, on the
-- users rows the caller can read.
create function private.account_email(p_user_id uuid)
returns table (email text, invitation_pending boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text, u.email_confirmed_at is null from auth.users u where u.id = p_user_id
$$;

revoke execute on function private.account_email(uuid) from public;
grant execute on function private.account_email(uuid) to authenticated;

-- RPCs: SECURITY INVOKER, so RLS and the audit trigger see the caller; executable only by authenticated.
-- E7: a client and its first client-admin.
create function public.create_client(p_name text, p_admin_user_id uuid, p_admin_display_name text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  insert into public.clients (name) values (p_name) returning id into v_client_id;
  insert into public.users (id, client_id, account_type, display_name, is_client_admin)
  values (p_admin_user_id, v_client_id, 'individual', p_admin_display_name, true);
  return v_client_id;
end;
$$;

-- E2: an individual account, with its site roles when it has a site.
create function public.create_individual_account(
  p_user_id uuid,
  p_client_id uuid,
  p_display_name text,
  p_is_client_admin boolean default false,
  p_site_id uuid default null,
  p_is_responsible boolean default false,
  p_is_host boolean default false,
  p_is_hse boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_site_id is null and (p_is_responsible or p_is_host or p_is_hse) then
    raise exception 'site roles need a site' using errcode = '22023';
  end if;
  insert into public.users (id, client_id, account_type, display_name, is_client_admin)
  values (p_user_id, p_client_id, 'individual', p_display_name, p_is_client_admin);
  if p_site_id is not null then
    insert into public.site_members (user_id, site_id, client_id, is_responsible, is_host, is_hse)
    values (p_user_id, p_site_id, p_client_id, p_is_responsible, p_is_host, p_is_hse);
  end if;
end;
$$;

-- E8: the reception or security account of a site.
create function public.create_shared_account(
  p_user_id uuid,
  p_client_id uuid,
  p_site_id uuid,
  p_kind text,
  p_display_name text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.users (id, client_id, account_type, display_name)
  values (p_user_id, p_client_id, 'shared', p_display_name);
  insert into public.site_shared_accounts (site_id, kind, user_id, client_id)
  values (p_site_id, p_kind, p_user_id, p_client_id);
end;
$$;

-- E9, N4: emails of the given accounts, only for the users rows the caller can read.
create function public.account_emails(p_user_ids uuid[])
returns table (user_id uuid, email text, invitation_pending boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select u.id, e.email, e.invitation_pending
    from public.users u
    cross join lateral private.account_email(u.id) as e
   where u.id = any (p_user_ids)
$$;

revoke execute on function public.create_client(text, uuid, text) from public, anon, service_role;
revoke execute on function public.create_individual_account(uuid, uuid, text, boolean, uuid, boolean, boolean, boolean)
  from public, anon, service_role;
revoke execute on function public.create_shared_account(uuid, uuid, uuid, text, text) from public, anon, service_role;
revoke execute on function public.account_emails(uuid[]) from public, anon, service_role;
grant execute on function public.create_client(text, uuid, text) to authenticated;
grant execute on function public.create_individual_account(uuid, uuid, text, boolean, uuid, boolean, boolean, boolean)
  to authenticated;
grant execute on function public.create_shared_account(uuid, uuid, uuid, text, text) to authenticated;
grant execute on function public.account_emails(uuid[]) to authenticated;

-- Column grants (E6): writes only on these columns; no DELETE.
grant insert (name), update (name) on table public.clients to authenticated;
grant insert (client_id, name, address, time_zone), update (name, address, time_zone) on table public.sites
  to authenticated;
grant insert (id, client_id, account_type, display_name, is_client_admin), update (display_name, is_client_admin)
  on table public.users to authenticated;
grant insert (user_id, site_id, client_id, is_responsible, is_host, is_hse), update (is_responsible, is_host, is_hse)
  on table public.site_members to authenticated;
grant insert (site_id, kind, user_id, client_id) on table public.site_shared_accounts to authenticated;

-- clients (E2): platform admins insert (with the first client-admin, N1) and rename; no support session needed.
create policy clients_insert on public.clients
for insert to authenticated
with check ((select private.is_platform_admin()));

create policy clients_update on public.clients
for update to authenticated
using ((select private.is_platform_admin()))
with check ((select private.is_platform_admin()));

-- sites (E2): client-admins insert and edit the sites of their client.
create policy sites_insert on public.sites
for insert to authenticated
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

create policy sites_update on public.sites
for update to authenticated
using (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
with check (client_id = (select private.current_client_id()) and (select private.is_client_admin()));

-- users (E2, N3): platform admins insert client-admins of any client; client-admins insert and edit the accounts
-- of their client; site-responsibles insert accounts that are not client-admins (N2 places them on their site)
-- and edit the display names of the accounts of their site that are not client-admins.
create policy users_insert on public.users
for insert to authenticated
with check (
  ((select private.is_platform_admin()) and users.is_client_admin and users.account_type = 'individual')
  or (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (client_id = (select private.current_client_id()) and (select private.is_site_responsible())
      and not users.is_client_admin)
);

create policy users_update on public.users
for update to authenticated
using (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (not users.is_client_admin and (select private.is_site_responsible())
      and (exists (select 1 from public.site_members m
                    where m.user_id = users.id and m.site_id = (select private.current_site_id()))
           or exists (select 1 from public.site_shared_accounts s
                       where s.user_id = users.id and s.site_id = (select private.current_site_id()))))
)
with check (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (not users.is_client_admin and (select private.is_site_responsible())
      and (exists (select 1 from public.site_members m
                    where m.user_id = users.id and m.site_id = (select private.current_site_id()))
           or exists (select 1 from public.site_shared_accounts s
                       where s.user_id = users.id and s.site_id = (select private.current_site_id()))))
);

-- site_members (E2, N3): client-admins every site of their client; site-responsibles their own site, only for
-- accounts that are not client-admins, and never with is_responsible.
create policy site_members_insert on public.site_members
for insert to authenticated
with check (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (client_id = (select private.current_client_id()) and site_id = (select private.current_site_id())
      and (select private.is_site_responsible()) and not is_responsible
      and not private.account_is_client_admin(user_id))
);

create policy site_members_update on public.site_members
for update to authenticated
using (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (client_id = (select private.current_client_id()) and site_id = (select private.current_site_id())
      and (select private.is_site_responsible()) and not is_responsible
      and not private.account_is_client_admin(user_id))
)
with check (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (client_id = (select private.current_client_id()) and site_id = (select private.current_site_id())
      and (select private.is_site_responsible()) and not is_responsible
      and not private.account_is_client_admin(user_id))
);

-- site_shared_accounts (E2, E8): client-admins every site of their client; site-responsibles their own site.
create policy site_shared_accounts_insert on public.site_shared_accounts
for insert to authenticated
with check (
  (client_id = (select private.current_client_id()) and (select private.is_client_admin()))
  or (client_id = (select private.current_client_id()) and site_id = (select private.current_site_id())
      and (select private.is_site_responsible()))
);
