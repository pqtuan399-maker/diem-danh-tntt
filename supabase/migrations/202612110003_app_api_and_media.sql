-- TNTT Attendance App - application RPCs and private media policies
-- Migration: 202612110003_app_api_and_media
-- Provides the authenticated API used by the new static Web App.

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
                'email', sp.email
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
        raise exception 'This Google account has not been granted access to the TNTT Web App'
            using errcode = '42501';
    end if;

    return pg_catalog.jsonb_build_object(
        'user_id', v_user_id,
        'email', v_email,
        'units', v_permissions
    );
end;
$$;

create or replace function public.upsert_member(
    p_unit_id uuid,
    p_member jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id text;
    v_name text;
    v_member public.members%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only ADMIN can create or edit member records' using errcode = '42501';
    end if;

    v_id := nullif(pg_catalog.btrim(p_member ->> 'id'), '');
    v_name := nullif(pg_catalog.btrim(p_member ->> 'name'), '');

    if v_id is null or v_name is null then
        raise exception 'Member ID and full name are required' using errcode = '22023';
    end if;

    insert into public.members (
        unit_id, id, name, dob, class_name, branch, parent_name, phone,
        ht_level, ht_branch, active, photo_path, extra
    )
    values (
        p_unit_id,
        v_id,
        v_name,
        nullif(p_member ->> 'dob', '')::date,
        nullif(pg_catalog.btrim(p_member ->> 'class_name'), ''),
        nullif(pg_catalog.btrim(p_member ->> 'branch'), ''),
        nullif(pg_catalog.btrim(p_member ->> 'parent_name'), ''),
        nullif(pg_catalog.btrim(p_member ->> 'phone'), ''),
        nullif(p_member ->> 'ht_level', '')::integer,
        nullif(pg_catalog.btrim(p_member ->> 'ht_branch'), ''),
        coalesce((p_member ->> 'active')::boolean, true),
        nullif(pg_catalog.btrim(p_member ->> 'photo_path'), ''),
        coalesce(p_member -> 'extra', '{}'::jsonb)
    )
    on conflict (unit_id, id) do update set
        name = excluded.name,
        dob = excluded.dob,
        class_name = excluded.class_name,
        branch = excluded.branch,
        parent_name = excluded.parent_name,
        phone = excluded.phone,
        ht_level = excluded.ht_level,
        ht_branch = excluded.ht_branch,
        active = excluded.active,
        photo_path = excluded.photo_path,
        extra = excluded.extra
    returning * into v_member;

    return pg_catalog.to_jsonb(v_member);
end;
$$;

create or replace function public.set_member_active(
    p_unit_id uuid,
    p_member_id text,
    p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_member public.members%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only ADMIN can change member status' using errcode = '42501';
    end if;

    update public.members
    set active = p_active
    where unit_id = p_unit_id and id = p_member_id
    returning * into v_member;

    if not found then
        raise exception 'Member not found' using errcode = 'P0002';
    end if;

    return pg_catalog.to_jsonb(v_member);
end;
$$;

create or replace function public.save_unit_settings(
    p_unit_id uuid,
    p_settings jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_settings public.unit_settings%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only ADMIN can edit unit settings' using errcode = '42501';
    end if;

    if p_settings is null or pg_catalog.jsonb_typeof(p_settings) <> 'object' then
        raise exception 'Settings must be a JSON object' using errcode = '22023';
    end if;

    insert into public.unit_settings (unit_id, settings, updated_by)
    values (p_unit_id, p_settings, auth.uid())
    on conflict (unit_id) do update
      set settings = excluded.settings,
          updated_by = excluded.updated_by
    returning * into v_settings;

    return pg_catalog.to_jsonb(v_settings);
end;
$$;

create or replace function public.upsert_staff_permission(
    p_unit_id uuid,
    p_email text,
    p_role text,
    p_class_name text default null,
    p_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_actor_email text;
    v_target_email text;
    v_target_user_id uuid;
    v_permission public.staff_permissions%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    v_actor_email := pg_catalog.lower(
        pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))
    );
    v_target_email := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));

    if v_actor_email <> 'pqtuan399@gmail.com'
       or not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only the designated owner ADMIN can manage staff permissions'
            using errcode = '42501';
    end if;

    if v_target_email = '' or pg_catalog.strpos(v_target_email, '@') < 2 then
        raise exception 'A valid Google account email is required' using errcode = '22023';
    end if;

    if p_role not in ('ADMIN', 'PHỤ TRÁCH LỚP', 'PHỤ HUYNH') then
        raise exception 'Unsupported role' using errcode = '22023';
    end if;

    if p_role = 'PHỤ TRÁCH LỚP' and nullif(pg_catalog.btrim(coalesce(p_class_name, '')), '') is null then
        raise exception 'A class manager must be assigned to a class' using errcode = '22023';
    end if;

    select au.id
    into v_target_user_id
    from auth.users au
    where pg_catalog.lower(au.email) = v_target_email
    limit 1;

    if v_target_user_id is null then
        raise exception 'The account must sign in to this Web App once before it can be assigned a role'
            using errcode = 'P0002';
    end if;

    insert into public.staff_permissions (
        unit_id, user_id, email, role, class_name, active, created_by
    )
    values (
        p_unit_id, v_target_user_id, v_target_email, p_role,
        nullif(pg_catalog.btrim(coalesce(p_class_name, '')), ''),
        coalesce(p_active, true),
        auth.uid()
    )
    on conflict (unit_id, user_id) do update set
        email = excluded.email,
        role = excluded.role,
        class_name = excluded.class_name,
        active = excluded.active
    returning * into v_permission;

    return pg_catalog.to_jsonb(v_permission);
end;
$$;

-- Update attendance marking so per-unit controls can disable selected methods.
create or replace function public.mark_attendance(
    p_unit_id uuid,
    p_member_ids text[],
    p_day date,
    p_method text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_requested integer;
    v_valid integer;
    v_added integer;
    v_settings jsonb;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.has_unit_role(
        p_unit_id, array['ADMIN', 'PHỤ TRÁCH LỚP']::text[]
    ) then
        raise exception 'You are not allowed to mark attendance' using errcode = '42501';
    end if;

    if p_method is null or p_method not in ('MANUAL', 'QR_CAMERA', 'QR_IMAGE') then
        raise exception 'Unsupported attendance method' using errcode = '22023';
    end if;

    select us.settings into v_settings
    from public.unit_settings us
    where us.unit_id = p_unit_id;

    if p_method = 'MANUAL'
       and coalesce((v_settings #>> '{attendanceControls,manualEnabled}')::boolean, true) is false then
        raise exception 'Manual attendance is disabled by the unit administrator' using errcode = '42501';
    end if;

    if p_method = 'QR_IMAGE'
       and coalesce((v_settings #>> '{attendanceControls,qrImageEnabled}')::boolean, true) is false then
        raise exception 'QR image attendance is disabled by the unit administrator' using errcode = '42501';
    end if;

    if p_member_ids is null or cardinality(p_member_ids) < 1
       or cardinality(p_member_ids) > 100 then
        raise exception 'Select between 1 and 100 members' using errcode = '22023';
    end if;

    select count(distinct x.member_id)
    into v_requested
    from pg_catalog.unnest(p_member_ids) as x(member_id)
    where x.member_id is not null and pg_catalog.btrim(x.member_id) <> '';

    select count(distinct m.id)
    into v_valid
    from public.members m
    join (
        select distinct x.member_id
        from pg_catalog.unnest(p_member_ids) as x(member_id)
        where x.member_id is not null and pg_catalog.btrim(x.member_id) <> ''
    ) requested on requested.member_id = m.id
    where m.unit_id = p_unit_id
      and m.active
      and public.can_access_member(m.unit_id, m.class_name);

    if v_requested < 1 or v_valid <> v_requested then
        raise exception 'One or more members are unavailable or outside your assigned class'
            using errcode = '42501';
    end if;

    with requested as (
        select distinct x.member_id
        from pg_catalog.unnest(p_member_ids) as x(member_id)
        where x.member_id is not null and pg_catalog.btrim(x.member_id) <> ''
    ),
    inserted as (
        insert into public.attendance (
            unit_id, member_id, attendance_day, method, recorded_by
        )
        select p_unit_id, requested.member_id, p_day, p_method, auth.uid()
        from requested
        on conflict (unit_id, member_id, attendance_day) do nothing
        returning member_id
    )
    insert into public.attendance_logs (
        unit_id, member_id, attendance_day, action, method, actor_user_id, details
    )
    select
        p_unit_id, inserted.member_id, p_day, 'MARK', p_method, auth.uid(),
        pg_catalog.jsonb_build_object('source', 'mark_attendance')
    from inserted;

    get diagnostics v_added = row_count;
    return pg_catalog.jsonb_build_object(
        'added', v_added,
        'duplicates', v_requested - v_added
    );
end;
$$;

-- Private files use paths {unit_uuid}/members/{member_id}/{filename}
-- and {unit_uuid}/logo/{filename}. Never use a public bucket for member data.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'tntt-private',
    'tntt-private',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists tntt_private_media_read on storage.objects;
create policy tntt_private_media_read
on storage.objects for select to authenticated
using (
    bucket_id = 'tntt-private'
    and (
        (
            (storage.foldername(name))[2] = 'members'
            and exists (
                select 1
                from public.members m
                where m.unit_id::text = (storage.foldername(name))[1]
                  and m.id = (storage.foldername(name))[3]
                  and public.can_access_member(m.unit_id, m.class_name)
            )
        )
        or (
            (storage.foldername(name))[2] = 'logo'
            and public.has_unit_access(((storage.foldername(name))[1])::uuid)
        )
    )
);

drop policy if exists tntt_private_media_insert_admin on storage.objects;
create policy tntt_private_media_insert_admin
on storage.objects for insert to authenticated
with check (
    bucket_id = 'tntt-private'
    and public.has_unit_role(((storage.foldername(name))[1])::uuid, array['ADMIN']::text[])
);

drop policy if exists tntt_private_media_update_admin on storage.objects;
create policy tntt_private_media_update_admin
on storage.objects for update to authenticated
using (
    bucket_id = 'tntt-private'
    and public.has_unit_role(((storage.foldername(name))[1])::uuid, array['ADMIN']::text[])
)
with check (
    bucket_id = 'tntt-private'
    and public.has_unit_role(((storage.foldername(name))[1])::uuid, array['ADMIN']::text[])
);

drop policy if exists tntt_private_media_delete_admin on storage.objects;
create policy tntt_private_media_delete_admin
on storage.objects for delete to authenticated
using (
    bucket_id = 'tntt-private'
    and public.has_unit_role(((storage.foldername(name))[1])::uuid, array['ADMIN']::text[])
);

revoke all on function public.get_my_context() from public;
revoke all on function public.upsert_member(uuid, jsonb) from public;
revoke all on function public.set_member_active(uuid, text, boolean) from public;
revoke all on function public.save_unit_settings(uuid, jsonb) from public;
revoke all on function public.upsert_staff_permission(uuid, text, text, text, boolean) from public;
revoke all on function public.mark_attendance(uuid, text[], date, text) from public;

grant execute on function public.get_my_context() to authenticated;
grant execute on function public.upsert_member(uuid, jsonb) to authenticated;
grant execute on function public.set_member_active(uuid, text, boolean) to authenticated;
grant execute on function public.save_unit_settings(uuid, jsonb) to authenticated;
grant execute on function public.upsert_staff_permission(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.mark_attendance(uuid, text[], date, text) to authenticated;


-- Enable Realtime row-change delivery for the tables used by the Web App.
-- If the project publication is unavailable, the core CRUD app still works;
-- Realtime can be enabled later from the Supabase Dashboard.
do $$
declare
    v_table text;
begin
    if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
        foreach v_table in array array[
            'members',
            'classes',
            'branches',
            'staff_permissions',
            'unit_settings',
            'attendance',
            'attendance_logs'
        ]
        loop
            begin
                execute pg_catalog.format(
                    'alter publication supabase_realtime add table public.%I',
                    v_table
                );
            exception
                when duplicate_object then
                    null;
            end;
        end loop;
    end if;
end
$$;
