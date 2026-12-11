-- Replace the Google/email owner rule with the immutable GitHub account identity.
-- Only GitHub provider_id 337215555 (pqtuan399-maker) can claim the owner ADMIN role.

create or replace function public.is_designated_github_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select auth.uid() is not null
       and exists (
           select 1
           from auth.identities i
           where i.user_id = auth.uid()
             and i.provider = 'github'
             and i.provider_id = '337215555'
       );
$$;

revoke all on function public.is_designated_github_owner() from public;
revoke all on function public.is_designated_github_owner() from anon;
revoke all on function public.is_designated_github_owner() from authenticated;

-- Remove automatic Gmail-based provisioning. The owner is claimed only after
-- a signed-in GitHub identity has been checked against the immutable provider ID.
drop trigger if exists on_auth_user_provision_tntt_owner on auth.users;
drop function if exists public.provision_designated_tntt_owner();

alter table public.staff_permissions
    drop constraint if exists staff_permissions_admin_owner_only;

-- Preserve the one-owner rule, but use a non-email internal identity marker.
-- Previously provisioned Google-only ADMIN rows are deactivated, not deleted.
update public.staff_permissions
set role = 'PHỤ HUYNH',
    class_name = null,
    active = false,
    updated_at = pg_catalog.now()
where role = 'ADMIN';

alter table public.staff_permissions
    add constraint staff_permissions_admin_owner_only
    check (
        role <> 'ADMIN'
        or email = 'github:337215555'
    );

create or replace function public.claim_github_owner()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_permission public.staff_permissions%rowtype;
begin
    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.is_designated_github_owner() then
        raise exception 'This GitHub account is not the designated TNTT owner'
            using errcode = '42501';
    end if;

    insert into public.staff_permissions (
        unit_id, user_id, email, role, class_name, active, created_by
    )
    values (
        'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid,
        v_user_id,
        'github:337215555',
        'ADMIN',
        null,
        true,
        null
    )
    on conflict (unit_id, user_id) do update
    set email = excluded.email,
        role = 'ADMIN',
        class_name = null,
        active = true,
        updated_at = pg_catalog.now()
    returning * into v_permission;

    return pg_catalog.jsonb_build_object(
        'success', true,
        'provider', 'github',
        'github_login', 'pqtuan399-maker',
        'role', v_permission.role
    );
end;
$$;

revoke all on function public.claim_github_owner() from public;
revoke all on function public.claim_github_owner() from anon;
grant execute on function public.claim_github_owner() to authenticated;

-- Return a server-derived owner flag. Never use user_metadata for authorization.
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
    v_is_owner boolean;
    v_permissions jsonb;
begin
    v_user_id := auth.uid();
    v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', '')));
    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    v_is_owner := public.is_designated_github_owner();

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
        'is_owner', v_is_owner,
        'github_login', case when v_is_owner then 'pqtuan399-maker' else null end,
        'units', v_permissions
    );
end;
$$;

revoke all on function public.get_my_context() from public;
grant execute on function public.get_my_context() to authenticated;

-- Update owner-only RPC gates to validate the GitHub identity, not an email claim.
do $patch$
declare
    v_definition text;
begin
    v_definition := pg_catalog.pg_get_functiondef('public.export_unit_data(uuid)'::regprocedure);
    v_definition := pg_catalog.replace(
        v_definition,
        $old$v_auth_email <> 'pqtuan399@gmail.com'$old$,
        $new$not public.is_designated_github_owner()$new$
    );
    v_definition := pg_catalog.replace(
        v_definition,
        $old$pg_catalog.lower(pg_catalog.btrim(sp.email)) = 'pqtuan399@gmail.com'$old$,
        $new$sp.email = 'github:337215555'$new$
    );
    execute v_definition;

    v_definition := pg_catalog.pg_get_functiondef(
        'public.upsert_staff_permission(uuid,text,text,text,boolean)'::regprocedure
    );
    v_definition := pg_catalog.replace(
        v_definition,
        $old$v_actor_email <> 'pqtuan399@gmail.com'$old$,
        $new$not public.is_designated_github_owner()$new$
    );
    execute v_definition;

    v_definition := pg_catalog.pg_get_functiondef(
        'public.upsert_catalog_item(uuid,text,text,integer,uuid)'::regprocedure
    );
    v_definition := pg_catalog.replace(
        v_definition,
        $old$pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))) <> 'pqtuan399@gmail.com'$old$,
        $new$not public.is_designated_github_owner()$new$
    );
    execute v_definition;

    v_definition := pg_catalog.pg_get_functiondef(
        'public.delete_catalog_item(uuid,text,uuid)'::regprocedure
    );
    v_definition := pg_catalog.replace(
        v_definition,
        $old$pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))) <> 'pqtuan399@gmail.com'$old$,
        $new$not public.is_designated_github_owner()$new$
    );
    execute v_definition;

    v_definition := pg_catalog.pg_get_functiondef(
        'public.set_staff_permission_active(uuid,uuid,boolean)'::regprocedure
    );
    v_definition := pg_catalog.replace(
        v_definition,
        $old$v_actor_email <> 'pqtuan399@gmail.com'$old$,
        $new$not public.is_designated_github_owner()$new$
    );
    execute v_definition;
end
$patch$;

comment on function public.is_designated_github_owner() is
'True only for the signed-in Supabase Auth identity linked to GitHub user ID 337215555 (pqtuan399-maker).';
comment on function public.claim_github_owner() is
'Idempotently provisions the single designated GitHub account as the Trinh Xuyen unit ADMIN.';
