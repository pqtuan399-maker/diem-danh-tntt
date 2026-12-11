\set ON_ERROR_STOP on

begin;

insert into public.units (id, slug, name)
values (
  '10000000-0000-0000-0000-000000000001',
  'ci-test-unit',
  'TNTT CI Test Unit'
);

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-000000000001', 'pqtuan399@gmail.com'),
  ('20000000-0000-0000-0000-000000000002', 'another-admin@gmail.com'),
  ('20000000-0000-0000-0000-000000000003', 'class-manager@gmail.com'),
  ('20000000-0000-0000-0000-000000000004', 'parent@gmail.com');

do $$
begin
  if not exists (
    select 1 from public.staff_permissions
    where unit_id = 'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'
      and user_id = '20000000-0000-0000-0000-000000000001'
      and role = 'ADMIN'
      and active
  ) then
    raise exception 'The designated owner was not automatically provisioned as ADMIN';
  end if;
end
$$;

insert into public.classes (unit_id, name, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'USI', 1),
  ('10000000-0000-0000-0000-000000000001', 'USII', 2);

insert into public.branches (unit_id, name, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'CHIÊN CON', 1);

insert into public.members (unit_id, id, name, class_name, branch) values
  ('10000000-0000-0000-0000-000000000001', 'MEMBER-A', 'Member A', 'USI', 'CHIÊN CON'),
  ('10000000-0000-0000-0000-000000000001', 'MEMBER-B', 'Member B', 'USII', 'CHIÊN CON');

insert into public.staff_permissions (unit_id, user_id, email, role, class_name, active) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'pqtuan399@gmail.com', 'ADMIN', null, true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'another-admin@gmail.com', 'ADMIN', null, true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'class-manager@gmail.com', 'PHỤ TRÁCH LỚP', 'USI', true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', 'parent@gmail.com', 'PHỤ HUYNH', null, true);

set local role authenticated;

-- Owner ADMIN: context, duplicate-safe mark, export and audited undo.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","email":"pqtuan399@gmail.com"}', true);

do $$
declare
  v_result jsonb;
  v_context jsonb;
  v_export jsonb;
begin
  v_context := public.get_my_context();
  if v_context ->> 'email' <> 'pqtuan399@gmail.com' then
    raise exception 'Owner context returned an unexpected email';
  end if;

  v_result := public.mark_attendance(
    '10000000-0000-0000-0000-000000000001',
    array['MEMBER-A']::text[],
    current_date,
    'QR_CAMERA'
  );
  if v_result ->> 'added' <> '1' then
    raise exception 'First attendance mark should add one row: %', v_result;
  end if;

  v_result := public.mark_attendance(
    '10000000-0000-0000-0000-000000000001',
    array['MEMBER-A']::text[],
    current_date,
    'QR_CAMERA'
  );
  if v_result ->> 'added' <> '0' or v_result ->> 'duplicates' <> '1' then
    raise exception 'Second attendance mark should be duplicate-safe: %', v_result;
  end if;

  v_export := public.export_unit_data('10000000-0000-0000-0000-000000000001');
  if v_export -> 'unit' is null or pg_catalog.jsonb_array_length(v_export -> 'members') <> 2 then
    raise exception 'Owner export did not return the expected unit and members';
  end if;

  v_result := public.undo_attendance(
    '10000000-0000-0000-0000-000000000001',
    'MEMBER-A',
    current_date
  );
  if v_result ->> 'removed' <> 'true' then
    raise exception 'Owner ADMIN should be able to undo an attendance mark';
  end if;
end
$$;

-- A different account with ADMIN role must not be able to export the full workbook.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000002","email":"another-admin@gmail.com"}', true);

do $$
begin
  begin
    perform public.export_unit_data('10000000-0000-0000-0000-000000000001');
    raise exception 'A non-owner ADMIN unexpectedly exported the complete dataset';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;

-- Class manager sees only their assigned class and cannot mark outside it.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000003","email":"class-manager@gmail.com"}', true);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.members
  where unit_id = '10000000-0000-0000-0000-000000000001';

  if v_count <> 1 then
    raise exception 'Class manager should read only one assigned-class member, got %', v_count;
  end if;

  -- The assigned class manager may mark a member in their own class.
  v_count := 0;
  v_count := (public.mark_attendance(
    '10000000-0000-0000-0000-000000000001',
    array['MEMBER-A']::text[],
    current_date,
    'MANUAL'
  ) ->> 'added')::integer;
  if v_count <> 1 then
    raise exception 'Class manager should mark a member inside their assigned class';
  end if;

  begin
    perform public.mark_attendance(
      '10000000-0000-0000-0000-000000000001',
      array['MEMBER-B']::text[],
      current_date,
      'MANUAL'
    );
    raise exception 'Class manager unexpectedly marked a member outside their class';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;

-- Parent sees read-only data and cannot mark attendance or export.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000004","email":"parent@gmail.com"}', true);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.members
  where unit_id = '10000000-0000-0000-0000-000000000001';

  if v_count <> 2 then
    raise exception 'Parent read scope should include the unit roster, got %', v_count;
  end if;

  begin
    perform public.mark_attendance(
      '10000000-0000-0000-0000-000000000001',
      array['MEMBER-A']::text[],
      current_date,
      'MANUAL'
    );
    raise exception 'Parent unexpectedly marked attendance';
  exception
    when insufficient_privilege then
      null;
  end;

  begin
    perform public.export_unit_data('10000000-0000-0000-0000-000000000001');
    raise exception 'Parent unexpectedly exported the complete dataset';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;

rollback;
