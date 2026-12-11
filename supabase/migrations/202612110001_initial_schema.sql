-- TNTT Attendance App - PostgreSQL foundation
-- Migration: 202612110001_initial_schema
-- This migration creates the first SQL data model. It does NOT change the live app.
-- All write access is intentionally routed through checked RPC functions.

create extension if not exists pgcrypto;

create table if not exists public.units (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    name text not null,
    timezone text not null default 'Asia/Ho_Chi_Minh',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint units_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table if not exists public.classes (
    id uuid primary key default gen_random_uuid(),
    unit_id uuid not null references public.units(id) on delete cascade,
    name text not null,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (unit_id, name),
    unique (unit_id, id)
);

create table if not exists public.branches (
    id uuid primary key default gen_random_uuid(),
    unit_id uuid not null references public.units(id) on delete cascade,
    name text not null,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (unit_id, name),
    unique (unit_id, id)
);

-- Keep text IDs so existing TNTT QR identifiers can be migrated unchanged.
create table if not exists public.members (
    unit_id uuid not null references public.units(id) on delete cascade,
    id text not null,
    name text not null,
    dob date,
    class_name text,
    branch text,
    parent_name text,
    phone text,
    ht_level integer,
    ht_branch text,
    active boolean not null default true,
    photo_path text,
    sort_order integer not null default 0,
    extra jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (unit_id, id),
    constraint members_id_not_blank check (length(trim(id)) > 0),
    constraint members_name_not_blank check (length(trim(name)) > 0)
);

create index if not exists members_unit_class_active_idx
    on public.members (unit_id, class_name, active);
create index if not exists members_unit_branch_idx
    on public.members (unit_id, branch);

create table if not exists public.staff_permissions (
    unit_id uuid not null references public.units(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    email text not null,
    role text not null,
    class_name text,
    active boolean not null default true,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (unit_id, user_id),
    constraint staff_permissions_role_check
        check (role in ('ADMIN', 'PHỤ TRÁCH LỚP', 'PHỤ HUYNH')),
    constraint staff_permissions_email_not_blank
        check (length(trim(email)) > 3),
    constraint staff_permissions_class_required
        check (role <> 'PHỤ TRÁCH LỚP' or nullif(trim(class_name), '') is not null)
);

create unique index if not exists staff_permissions_unit_email_lower_uidx
    on public.staff_permissions (unit_id, lower(email));

create table if not exists public.unit_settings (
    unit_id uuid primary key references public.units(id) on delete cascade,
    settings jsonb not null default '{}'::jsonb,
    updated_by uuid references auth.users(id) on delete set null,
    updated_at timestamptz not null default now()
);

create table if not exists public.attendance (
    id uuid primary key default gen_random_uuid(),
    unit_id uuid not null,
    member_id text not null,
    attendance_day date not null,
    method text not null,
    recorded_by uuid references auth.users(id) on delete set null,
    recorded_at timestamptz not null default now(),
    constraint attendance_member_fk
        foreign key (unit_id, member_id)
        references public.members(unit_id, id) on delete restrict,
    constraint attendance_method_check
        check (method in ('MANUAL', 'QR_CAMERA', 'QR_IMAGE')),
    constraint attendance_one_per_member_per_day
        unique (unit_id, member_id, attendance_day)
);

create index if not exists attendance_unit_day_idx
    on public.attendance (unit_id, attendance_day);
create index if not exists attendance_unit_member_day_idx
    on public.attendance (unit_id, member_id, attendance_day desc);

-- Append-only audit trail: undo adds an event and does not erase the earlier mark event.
create table if not exists public.attendance_logs (
    id bigint generated always as identity primary key,
    unit_id uuid not null references public.units(id) on delete cascade,
    member_id text not null,
    attendance_day date not null,
    action text not null,
    method text,
    actor_user_id uuid references auth.users(id) on delete set null,
    details jsonb not null default '{}'::jsonb,
    recorded_at timestamptz not null default now(),
    constraint attendance_logs_member_fk
        foreign key (unit_id, member_id)
        references public.members(unit_id, id) on delete restrict,
    constraint attendance_logs_action_check
        check (action in ('MARK', 'UNDO')),
    constraint attendance_logs_method_check
        check (method is null or method in ('MANUAL', 'QR_CAMERA', 'QR_IMAGE'))
);

create index if not exists attendance_logs_unit_day_idx
    on public.attendance_logs (unit_id, attendance_day desc);
create index if not exists attendance_logs_unit_member_idx
    on public.attendance_logs (unit_id, member_id, recorded_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := pg_catalog.now();
    return new;
end;
$$;

drop trigger if exists units_set_updated_at on public.units;
create trigger units_set_updated_at before update on public.units
for each row execute function public.set_updated_at();

drop trigger if exists classes_set_updated_at on public.classes;
create trigger classes_set_updated_at before update on public.classes
for each row execute function public.set_updated_at();

drop trigger if exists branches_set_updated_at on public.branches;
create trigger branches_set_updated_at before update on public.branches
for each row execute function public.set_updated_at();

drop trigger if exists members_set_updated_at on public.members;
create trigger members_set_updated_at before update on public.members
for each row execute function public.set_updated_at();

drop trigger if exists staff_permissions_set_updated_at on public.staff_permissions;
create trigger staff_permissions_set_updated_at before update on public.staff_permissions
for each row execute function public.set_updated_at();

drop trigger if exists unit_settings_set_updated_at on public.unit_settings;
create trigger unit_settings_set_updated_at before update on public.unit_settings
for each row execute function public.set_updated_at();

-- Security-definer helpers avoid recursive RLS checks on staff_permissions.
create or replace function public.has_unit_role(p_unit_id uuid, p_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.staff_permissions sp
        where sp.unit_id = p_unit_id
          and sp.user_id = auth.uid()
          and sp.active
          and sp.role = any (p_roles)
    );
$$;

create or replace function public.has_unit_access(p_unit_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
    select public.has_unit_role(
        p_unit_id,
        array['ADMIN', 'PHỤ TRÁCH LỚP', 'PHỤ HUYNH']::text[]
    );
$$;

create or replace function public.can_access_member(p_unit_id uuid, p_class_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.staff_permissions sp
        where sp.unit_id = p_unit_id
          and sp.user_id = auth.uid()
          and sp.active
          and (
              sp.role in ('ADMIN', 'PHỤ HUYNH')
              or (sp.role = 'PHỤ TRÁCH LỚP' and sp.class_name = p_class_name)
          )
    );
$$;

revoke all on function public.has_unit_role(uuid, text[]) from public;
revoke all on function public.has_unit_access(uuid) from public;
revoke all on function public.can_access_member(uuid, text) from public;
grant execute on function public.has_unit_role(uuid, text[]) to authenticated;
grant execute on function public.has_unit_access(uuid) to authenticated;
grant execute on function public.can_access_member(uuid, text) to authenticated;

alter table public.units enable row level security;
alter table public.classes enable row level security;
alter table public.branches enable row level security;
alter table public.members enable row level security;
alter table public.staff_permissions enable row level security;
alter table public.unit_settings enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_logs enable row level security;

grant usage on schema public to authenticated;
grant select on public.units, public.classes, public.branches, public.members,
    public.staff_permissions, public.unit_settings, public.attendance,
    public.attendance_logs to authenticated;

drop policy if exists units_read_for_unit_members on public.units;
create policy units_read_for_unit_members on public.units
for select to authenticated using (public.has_unit_access(id));

drop policy if exists classes_read_for_unit_members on public.classes;
create policy classes_read_for_unit_members on public.classes
for select to authenticated using (public.has_unit_access(unit_id));

drop policy if exists branches_read_for_unit_members on public.branches;
create policy branches_read_for_unit_members on public.branches
for select to authenticated using (public.has_unit_access(unit_id));

drop policy if exists members_read_by_assigned_scope on public.members;
create policy members_read_by_assigned_scope on public.members
for select to authenticated using (public.can_access_member(unit_id, class_name));

drop policy if exists staff_read_self_or_admin on public.staff_permissions;
create policy staff_read_self_or_admin on public.staff_permissions
for select to authenticated
using (user_id = auth.uid() or public.has_unit_role(unit_id, array['ADMIN']::text[]));

drop policy if exists unit_settings_read_for_unit_members on public.unit_settings;
create policy unit_settings_read_for_unit_members on public.unit_settings
for select to authenticated using (public.has_unit_access(unit_id));

drop policy if exists attendance_read_by_member_scope on public.attendance;
create policy attendance_read_by_member_scope on public.attendance
for select to authenticated
using (
    exists (
        select 1 from public.members m
        where m.unit_id = attendance.unit_id
          and m.id = attendance.member_id
          and public.can_access_member(m.unit_id, m.class_name)
    )
);

drop policy if exists attendance_logs_read_by_staff_scope on public.attendance_logs;
create policy attendance_logs_read_by_staff_scope on public.attendance_logs
for select to authenticated
using (
    public.has_unit_role(unit_id, array['ADMIN', 'PHỤ TRÁCH LỚP']::text[])
    and exists (
        select 1 from public.members m
        where m.unit_id = attendance_logs.unit_id
          and m.id = attendance_logs.member_id
          and public.can_access_member(m.unit_id, m.class_name)
    )
);

-- Mark attendance through one validated database transaction.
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

-- Undo is admin-only and leaves an audit event.
create or replace function public.undo_attendance(
    p_unit_id uuid,
    p_member_id text,
    p_day date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted public.attendance%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    if not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only an administrator can undo attendance' using errcode = '42501';
    end if;

    delete from public.attendance a
    where a.unit_id = p_unit_id
      and a.member_id = p_member_id
      and a.attendance_day = p_day
    returning a.* into v_deleted;

    if not found then
        return pg_catalog.jsonb_build_object('removed', false);
    end if;

    insert into public.attendance_logs (
        unit_id, member_id, attendance_day, action, method, actor_user_id, details
    )
    values (
        p_unit_id, p_member_id, p_day, 'UNDO', v_deleted.method, auth.uid(),
        pg_catalog.jsonb_build_object(
            'source', 'undo_attendance',
            'original_recorded_at', v_deleted.recorded_at
        )
    );

    return pg_catalog.jsonb_build_object('removed', true);
end;
$$;

revoke all on function public.mark_attendance(uuid, text[], date, text) from public;
revoke all on function public.undo_attendance(uuid, text, date) from public;
grant execute on function public.mark_attendance(uuid, text[], date, text) to authenticated;
grant execute on function public.undo_attendance(uuid, text, date) to authenticated;

-- Browser clients receive no direct INSERT/UPDATE/DELETE policies in this foundation.
-- Add narrowly-scoped RPCs before enabling member, staff, or settings edits.
