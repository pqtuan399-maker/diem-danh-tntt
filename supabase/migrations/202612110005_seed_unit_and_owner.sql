-- TNTT Attendance App - seed the Trinh Xuyen unit and provision the designated owner.
-- This migration is additive and idempotent. It does not delete or overwrite attendance data.
-- The fixed UUID lets the static Web App know the unit without a manual copy/paste step.

insert into public.units (id, slug, name, timezone)
values (
    'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541',
    'trinh-xuyen',
    'XỨ ĐOÀN GIOAN DON BOSCO · TRÌNH XUYÊN',
    'Asia/Ho_Chi_Minh'
)
on conflict (slug) do nothing;

do $$
declare
    v_unit_id uuid;
begin
    select u.id into v_unit_id
    from public.units u
    where u.slug = 'trinh-xuyen';

    if v_unit_id is distinct from 'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid then
        raise exception
            'The slug trinh-xuyen already belongs to a different unit UUID. Stop and inspect the existing unit before configuring the app.';
    end if;
end
$$;

insert into public.unit_settings (unit_id, settings)
values ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541', '{}'::jsonb)
on conflict (unit_id) do nothing;

-- Automatically provision the one designated owner account as ADMIN when it
-- first signs in through Supabase Auth. No service_role key is exposed to the browser.
create or replace function public.provision_designated_tntt_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if pg_catalog.lower(pg_catalog.btrim(coalesce(new.email, ''))) = 'pqtuan399@gmail.com' then
        insert into public.staff_permissions (
            unit_id, user_id, email, role, class_name, active, created_by
        )
        values (
            'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid,
            new.id,
            'pqtuan399@gmail.com',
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
            updated_at = pg_catalog.now();
    end if;

    return new;
end;
$$;

revoke all on function public.provision_designated_tntt_owner() from public;
revoke all on function public.provision_designated_tntt_owner() from anon;
revoke all on function public.provision_designated_tntt_owner() from authenticated;

drop trigger if exists on_auth_user_provision_tntt_owner on auth.users;
create trigger on_auth_user_provision_tntt_owner
after insert or update of email on auth.users
for each row
execute function public.provision_designated_tntt_owner();

-- Also provision the owner if the Google account already exists before this migration.
insert into public.staff_permissions (
    unit_id, user_id, email, role, class_name, active, created_by
)
select
    'f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid,
    u.id,
    'pqtuan399@gmail.com',
    'ADMIN',
    null,
    true,
    null
from auth.users u
where pg_catalog.lower(pg_catalog.btrim(coalesce(u.email, ''))) = 'pqtuan399@gmail.com'
on conflict (unit_id, user_id) do update
set email = excluded.email,
    role = 'ADMIN',
    class_name = null,
    active = true,
    updated_at = pg_catalog.now();

comment on function public.provision_designated_tntt_owner() is
'Provision the designated account pqtuan399@gmail.com as ADMIN in the Trinh Xuyen unit.';
