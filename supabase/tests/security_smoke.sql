\set ON_ERROR_STOP on

begin;

insert into public.units (id, slug, name)
values (
  '10000000-0000-0000-0000-000000000001',
  'ci-test-unit',
  'TNTT CI Test Unit'
);

do $branch_seed_check$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.branches
  where unit_id = 'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541';

  if v_count <> 5 then
    raise exception 'Expected five official TNTT branches, found %', v_count;
  end if;

  if not exists (
    select 1 from public.branches
    where unit_id = 'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'
      and name = 'HIỆP SĨ'
  ) then
    raise exception 'Official branch HIỆP SĨ is missing';
  end if;
end
$branch_seed_check$;

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-000000000001', 'github-owner-test@example.invalid'),
  ('20000000-0000-0000-0000-000000000002', 'manager-us1@staff.dyhymhhfsgzwglhacqng.supabase.co'),
  ('20000000-0000-0000-0000-000000000003', 'parent@gmail.com');

insert into auth.identities (provider_id, user_id, identity_data, provider)
values (
  '337215555',
  '20000000-0000-0000-0000-000000000001',
  '{"sub":"337215555","user_name":"pqtuan399-maker"}'::jsonb,
  'github'
);

-- Only the exact designated GitHub provider ID can claim the owner role.
set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","app_metadata":{"provider":"github"}}', true);
select public.claim_github_owner();
reset role;

do $owner_check$
begin
  if not exists (
    select 1 from public.staff_permissions
    where unit_id = 'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'
      and user_id = '20000000-0000-0000-0000-000000000001'
      and email = 'github:337215555'
      and role = 'ADMIN'
      and active
  ) then
    raise exception 'The designated GitHub identity was not provisioned as ADMIN';
  end if;
end
$owner_check$;

insert into public.classes (unit_id, name, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'USI', 1),
  ('10000000-0000-0000-0000-000000000001', 'USII', 2);

insert into public.branches (unit_id, name, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'CHIÊN CON', 1);

insert into public.members (unit_id, id, name, class_name, branch) values
  ('10000000-0000-0000-0000-000000000001', 'MEMBER-A', 'Member A', 'USI', 'CHIÊN CON'),
  ('10000000-0000-0000-0000-000000000001', 'MEMBER-B', 'Member B', 'USII', 'CHIÊN CON');

insert into public.staff_permissions (unit_id, user_id, email, username, role, class_name, active) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'github:337215555', null, 'ADMIN', null, true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'manager-us1@staff.dyhymhhfsgzwglhacqng.supabase.co', 'manager-us1', 'PHỤ TRÁCH LỚP', 'USI', true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'parent@gmail.com', null, 'PHỤ HUYNH', null, true);

-- Only the designated owner may hold ADMIN. A class-manager account cannot promote itself.
do $$
begin
  begin
    update public.staff_permissions
    set role = 'ADMIN'
    where unit_id = '10000000-0000-0000-0000-000000000001'
      and user_id = '20000000-0000-0000-0000-000000000002';
    raise exception 'A class manager unexpectedly became ADMIN';
  exception
    when check_violation then
      null;
  end;
end
$$;

set local role authenticated;

-- Owner ADMIN: context, duplicate-safe mark, export and audited undo.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","email":"github-owner-test@example.invalid"}', true);

do $$
declare
  v_result jsonb;
  v_context jsonb;
  v_export jsonb;
begin
  v_context := public.get_my_context();
  if v_context ->> 'is_owner' <> 'true'
     or v_context ->> 'github_login' <> 'pqtuan399-maker' then
    raise exception 'Owner context did not recognize the designated GitHub account';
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

-- Class manager sees only their assigned class and cannot mark outside it.
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000002","email":"manager-us1@staff.dyhymhhfsgzwglhacqng.supabase.co","user_metadata":{"tntt_username":"tamper-attempt"}}', true);

do $$
declare
  v_count integer;
  v_context jsonb;
begin
  v_context := public.get_my_context();
  if v_context ->> 'is_owner' <> 'false' then
    raise exception 'A class manager was incorrectly identified as the owner';
  end if;

  begin
    perform public.claim_github_owner();
    raise exception 'A class manager unexpectedly claimed the owner account';
  exception
    when insufficient_privilege then
      null;
  end;

  if v_context ->> 'username' <> 'manager-us1' then
    raise exception 'The username/password account context did not return its username';
  end if;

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
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000003","email":"parent@gmail.com"}', true);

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
