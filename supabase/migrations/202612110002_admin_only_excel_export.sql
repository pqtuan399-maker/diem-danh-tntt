-- TNTT Attendance App - Admin-only Excel export data endpoint
-- This function returns the workbook source data as JSON. The Web App converts
-- the returned JSON to XLSX in the browser using the bundled XLSX library.
-- No spreadsheet is used as a database or write target.

create or replace function public.export_unit_data(p_unit_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_auth_email text;
    v_result jsonb;
begin
    v_user_id := auth.uid();
    v_auth_email := pg_catalog.lower(
        pg_catalog.btrim(coalesce(auth.jwt() ->> 'email', ''))
    );

    if v_user_id is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    -- This is a deliberate single-account owner restriction, not a generic ADMIN check.
    if v_auth_email <> 'pqtuan399@gmail.com' then
        raise exception 'Excel export is restricted to the designated owner account'
            using errcode = '42501';
    end if;

    if not exists (
        select 1
        from public.staff_permissions sp
        where sp.unit_id = p_unit_id
          and sp.user_id = v_user_id
          and sp.active
          and sp.role = 'ADMIN'
          and pg_catalog.lower(pg_catalog.btrim(sp.email)) = 'pqtuan399@gmail.com'
    ) then
        raise exception 'The designated account must have an active ADMIN permission for this unit'
            using errcode = '42501';
    end if;

    select pg_catalog.jsonb_build_object(
        'exported_at', pg_catalog.now(),
        'unit', (
            select pg_catalog.to_jsonb(u)
            from public.units u
            where u.id = p_unit_id
        ),
        'classes', coalesce((
            select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by c.sort_order, c.name)
            from public.classes c
            where c.unit_id = p_unit_id
        ), '[]'::jsonb),
        'branches', coalesce((
            select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(b) order by b.sort_order, b.name)
            from public.branches b
            where b.unit_id = p_unit_id
        ), '[]'::jsonb),
        'members', coalesce((
            select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) order by m.sort_order, m.name, m.id)
            from public.members m
            where m.unit_id = p_unit_id
        ), '[]'::jsonb),
        'staff_permissions', coalesce((
            select pg_catalog.jsonb_agg(
                pg_catalog.to_jsonb(sp)
                order by sp.role, sp.class_name nulls first, sp.email
            )
            from public.staff_permissions sp
            where sp.unit_id = p_unit_id
        ), '[]'::jsonb),
        'unit_settings', (
            select pg_catalog.to_jsonb(us)
            from public.unit_settings us
            where us.unit_id = p_unit_id
        ),
        'attendance', coalesce((
            select pg_catalog.jsonb_agg(
                pg_catalog.to_jsonb(a)
                order by a.attendance_day, a.member_id
            )
            from public.attendance a
            where a.unit_id = p_unit_id
        ), '[]'::jsonb),
        'attendance_logs', coalesce((
            select pg_catalog.jsonb_agg(
                pg_catalog.to_jsonb(al)
                order by al.recorded_at, al.id
            )
            from public.attendance_logs al
            where al.unit_id = p_unit_id
        ), '[]'::jsonb)
    )
    into v_result;

    if v_result -> 'unit' is null then
        raise exception 'Unit not found' using errcode = 'P0002';
    end if;

    return v_result;
end;
$$;

revoke all on function public.export_unit_data(uuid) from public;
grant execute on function public.export_unit_data(uuid) to authenticated;

comment on function public.export_unit_data(uuid) is
'Returns all unit data for an XLSX export. Restricted in SQL to the active ADMIN account pqtuan399@gmail.com.';
