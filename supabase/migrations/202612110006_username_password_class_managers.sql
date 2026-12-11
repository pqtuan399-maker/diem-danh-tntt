-- TNTT Attendance App - username/password accounts for class managers.
-- Only pqtuan399@gmail.com may hold the active ADMIN role.
-- Class managers use a username and a password issued by the owner; no personal Gmail is required.

alter table public.staff_permissions
    add column if not exists username text;

-- Safely remove ADMIN access from every other account before enforcing the owner-only rule.
update public.staff_permissions
set role = 'PHỤ HUYNH',
    class_name = null,
    active = false,
    updated_at = pg_catalog.now()
where role = 'ADMIN'
  and pg_catalog.lower(pg_catalog.btrim(email)) <> 'pqtuan399@gmail.com';

-- Legacy class-manager permissions previously tied to personal Gmail are disabled.
-- The owner can re-create each person with an issued username/password account.
update public.staff_permissions
set active = false,
    updated_at = pg_catalog.now()
where role = 'PHỤ TRÁCH LỚP'
  and username is null
  and pg_catalog.lower(pg_catalog.btrim(email)) <> 'pqtuan399@gmail.com';

alter table public.staff_permissions
    drop constraint if exists staff_permissions_username_format;
alter table public.staff_permissions
    add constraint staff_permissions_username_format
    check (
        username is null
        or username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'
    );

alter table public.staff_permissions
    drop constraint if exists staff_permissions_admin_owner_only;
alter table public.staff_permissions
    add constraint staff_permissions_admin_owner_only
    check (
        role <> 'ADMIN'
        or pg_catalog.lower(pg_catalog.btrim(email)) = 'pqtuan399@gmail.com'
    );

create unique index if not exists staff_permissions_unit_username_lower_uidx
    on public.staff_permissions (unit_id, pg_catalog.lower(username))
    where username is not null;

create unique index if not exists staff_permissions_one_active_admin_per_unit_uidx
    on public.staff_permissions (unit_id)
    where role = 'ADMIN' and active = true;

-- Return the issued username in the authenticated context; roles and class scope
-- continue to come from the server-controlled staff_permissions table.
create or replace function public.get_my_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_email text;
    v_username text;
    v_permissions jsonb;
begin
    v_user_id := auth.uid();
    v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', '')));
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    select coalesce(
        pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
                'unit_id', sp.unit_id,
                'unit_name', u.name,
                'unit_slug', u.slug,
                'role', sp.role,
                'class_name', sp.class_name,
                'email', sp.email,
                'username', sp.username
            )
            order by u.name
        ),
        '[]'::jsonb
    )
    into v_permissions
    from public.staff_permissions sp
    join public.units u on u.id = sp.unit_id
    where sp.user_id = v_user_id
      and sp.active;

    if v_permissions = '[]'::jsonb then
        raise exception 'This account has not been granted access to the TNTT Web App'
            using errcode = '42501';
    end if;

    v_username := coalesce(v_permissions -> 0 ->> 'username', '');

    return pg_catalog.jsonb_build_object(
        'user_id', v_user_id,
        'email', v_email,
        'username', v_username,
        'units', v_permissions
    );
end;
$$;

revoke all on function public.get_my_context() from public;
grant execute on function public.get_my_context() to authenticated;

comment on column public.staff_permissions.username is
'Owner-issued username for internal username/password accounts. No personal Gmail address is required for class managers.';
