-- TNTT Attendance App - class, branch and staff administration RPCs
-- Migration: 202612110004_admin_catalog_and_staff
-- All mutations are permission checked in PostgreSQL.

create or replace function public.upsert_catalog_item(
    p_unit_id uuid,
    p_catalog text,
    p_name text,
    p_sort_order integer default 0,
    p_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_name text;
    v_result jsonb;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))) <> 'pqtuan399@gmail.com'
       or not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only the designated owner ADMIN can manage class and branch lists' using errcode = '42501';
    end if;

    v_name := nullif(pg_catalog.btrim(coalesce(p_name, '')), '');
    if v_name is null then
        raise exception 'Name is required' using errcode = '22023';
    end if;
    if p_catalog = 'classes' then
        if p_id is null then
            insert into public.classes(unit_id, name, sort_order)
            values (p_unit_id, v_name, coalesce(p_sort_order, 0))
            on conflict (unit_id, name) do update set sort_order = excluded.sort_order
            returning pg_catalog.to_jsonb(classes) into v_result;
        else
            update public.classes
            set name = v_name, sort_order = coalesce(p_sort_order, 0)
            where unit_id = p_unit_id and id = p_id
            returning pg_catalog.to_jsonb(classes) into v_result;
        end if;
    elsif p_catalog = 'branches' then
        if p_id is null then
            insert into public.branches(unit_id, name, sort_order)
            values (p_unit_id, v_name, coalesce(p_sort_order, 0))
            on conflict (unit_id, name) do update set sort_order = excluded.sort_order
            returning pg_catalog.to_jsonb(branches) into v_result;
        else
            update public.branches
            set name = v_name, sort_order = coalesce(p_sort_order, 0)
            where unit_id = p_unit_id and id = p_id
            returning pg_catalog.to_jsonb(branches) into v_result;
        end if;
    else
        raise exception 'Catalog must be classes or branches' using errcode = '22023';
    end if;

    if v_result is null then
        raise exception 'Catalog item not found' using errcode = 'P0002';
    end if;
    return v_result;
end;
$$;

create or replace function public.delete_catalog_item(
    p_unit_id uuid,
    p_catalog text,
    p_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_name text;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))) <> 'pqtuan399@gmail.com'
       or not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only the designated owner ADMIN can manage class and branch lists' using errcode = '42501';
    end if;

    if p_catalog = 'classes' then
        select c.name into v_name from public.classes c
        where c.unit_id = p_unit_id and c.id = p_id;
        if v_name is null then raise exception 'Class not found' using errcode = 'P0002'; end if;
        if exists (select 1 from public.members m where m.unit_id = p_unit_id and m.class_name = v_name) then
            raise exception 'Cannot delete a class while members are assigned to it' using errcode = '23503';
        end if;
        delete from public.classes where unit_id = p_unit_id and id = p_id;
    elsif p_catalog = 'branches' then
        select b.name into v_name from public.branches b
        where b.unit_id = p_unit_id and b.id = p_id;
        if v_name is null then raise exception 'Branch not found' using errcode = 'P0002'; end if;
        if exists (select 1 from public.members m where m.unit_id = p_unit_id and m.branch = v_name) then
            raise exception 'Cannot delete a branch while members are assigned to it' using errcode = '23503';
        end if;
        delete from public.branches where unit_id = p_unit_id and id = p_id;
    else
        raise exception 'Catalog must be classes or branches' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object('deleted', true, 'name', v_name);
end;
$$;

create or replace function public.set_staff_permission_active(
    p_unit_id uuid,
    p_user_id uuid,
    p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_actor_email text;
    v_target public.staff_permissions%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    v_actor_email := pg_catalog.lower(pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', '')));
    if v_actor_email <> 'pqtuan399@gmail.com'
       or not public.has_unit_role(p_unit_id, array['ADMIN']::text[]) then
        raise exception 'Only the designated owner ADMIN can change staff access' using errcode = '42501';
    end if;
    if p_user_id = auth.uid() and p_active is false then
        raise exception 'The owner cannot revoke their own active access using this action' using errcode = '22023';
    end if;

    update public.staff_permissions
    set active = p_active
    where unit_id = p_unit_id and user_id = p_user_id
    returning * into v_target;

    if not found then raise exception 'Permission record not found' using errcode = 'P0002'; end if;
    return pg_catalog.to_jsonb(v_target);
end;
$$;

revoke all on function public.upsert_catalog_item(uuid, text, text, integer, uuid) from public;
revoke all on function public.delete_catalog_item(uuid, text, uuid) from public;
revoke all on function public.set_staff_permission_active(uuid, uuid, boolean) from public;

grant execute on function public.upsert_catalog_item(uuid, text, text, integer, uuid) to authenticated;
grant execute on function public.delete_catalog_item(uuid, text, uuid) to authenticated;
grant execute on function public.set_staff_permission_active(uuid, uuid, boolean) to authenticated;
