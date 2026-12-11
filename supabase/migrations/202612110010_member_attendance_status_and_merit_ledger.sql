-- Detailed attendance states and append-only formation/merit records.
alter table public.attendance
  add column if not exists status text not null default 'PRESENT',
  add column if not exists late_minutes integer not null default 0,
  add column if not exists note text;
alter table public.attendance drop constraint if exists attendance_status_check;
alter table public.attendance add constraint attendance_status_check check (status in ('PRESENT','EXCUSED','UNEXCUSED'));
alter table public.attendance drop constraint if exists attendance_late_minutes_check;
alter table public.attendance add constraint attendance_late_minutes_check check (late_minutes between 0 and 600);
alter table public.attendance drop constraint if exists attendance_note_length_check;
alter table public.attendance add constraint attendance_note_length_check check (note is null or char_length(note)<=1000);

alter table public.attendance_logs drop constraint if exists attendance_logs_action_check;
alter table public.attendance_logs add constraint attendance_logs_action_check check (action in ('MARK','UPDATE','UNDO'));

create table if not exists public.member_activity_records (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  member_id text not null,
  activity_date date not null,
  category text not null check (category in ('CHECK','MASS','CATECHISM','OTHER')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  points numeric(7,2) not null default 0 check (points between -1000 and 1000),
  note text check (note is null or char_length(note)<=1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint member_activity_member_fk foreign key (unit_id,member_id) references public.members(unit_id,id) on delete restrict
);
create index if not exists member_activity_unit_date_idx on public.member_activity_records(unit_id,activity_date desc);
create index if not exists member_activity_unit_member_idx on public.member_activity_records(unit_id,member_id,activity_date desc);
alter table public.member_activity_records enable row level security;
grant select on public.member_activity_records to authenticated;
drop policy if exists member_activity_read_by_member_scope on public.member_activity_records;
create policy member_activity_read_by_member_scope on public.member_activity_records
for select to authenticated
using (
 public.has_unit_role(unit_id,array['ADMIN','PHỤ TRÁCH LỚP','PHỤ HUYNH']::text[])
 and exists(select 1 from public.members m where m.unit_id=member_activity_records.unit_id and m.id=member_activity_records.member_id and public.can_access_member(m.unit_id,m.class_name))
);

create or replace function public.set_attendance_status(p_unit_id uuid,p_member_id text,p_day date,p_status text,p_late_minutes integer default 0,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_existing public.attendance%rowtype; v_action text;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not public.has_unit_role(p_unit_id,array['ADMIN','PHỤ TRÁCH LỚP']::text[]) then raise exception 'You are not allowed to record attendance' using errcode='42501'; end if;
 if p_status not in ('PRESENT','EXCUSED','UNEXCUSED') then raise exception 'Unsupported attendance status' using errcode='22023'; end if;
 if p_late_minutes is null or p_late_minutes<0 or p_late_minutes>600 then raise exception 'Late minutes must be between 0 and 600' using errcode='22023'; end if;
 if p_status<>'PRESENT' and p_late_minutes<>0 then raise exception 'Late minutes can only be set for present members' using errcode='22023'; end if;
 if p_note is not null and char_length(p_note)>1000 then raise exception 'Note is too long' using errcode='22023'; end if;
 if not exists(select 1 from public.members m where m.unit_id=p_unit_id and m.id=p_member_id and m.active and public.can_access_member(m.unit_id,m.class_name)) then
   raise exception 'Member is unavailable or outside your assigned class' using errcode='42501';
 end if;
 select * into v_existing from public.attendance where unit_id=p_unit_id and member_id=p_member_id and attendance_day=p_day;
 v_action:=case when found then 'UPDATE' else 'MARK' end;
 insert into public.attendance(unit_id,member_id,attendance_day,method,recorded_by,status,late_minutes,note)
 values(p_unit_id,p_member_id,p_day,'MANUAL',auth.uid(),p_status,p_late_minutes,nullif(trim(p_note),''))
 on conflict(unit_id,member_id,attendance_day) do update set method='MANUAL',recorded_by=auth.uid(),recorded_at=now(),status=excluded.status,late_minutes=excluded.late_minutes,note=excluded.note;
 insert into public.attendance_logs(unit_id,member_id,attendance_day,action,method,actor_user_id,details)
 values(p_unit_id,p_member_id,p_day,v_action,'MANUAL',auth.uid(),jsonb_build_object('status',p_status,'late_minutes',p_late_minutes,'note',nullif(trim(p_note),'')));
 return jsonb_build_object('saved',true,'action',v_action);
end; $$;

create or replace function public.record_member_activity(p_unit_id uuid,p_member_id text,p_activity_date date,p_category text,p_title text,p_points numeric default 0,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not public.has_unit_role(p_unit_id,array['ADMIN','PHỤ TRÁCH LỚP']::text[]) then raise exception 'You are not allowed to record member activity' using errcode='42501'; end if;
 if p_category not in ('CHECK','MASS','CATECHISM','OTHER') then raise exception 'Unsupported activity category' using errcode='22023'; end if;
 if p_title is null or char_length(trim(p_title)) not between 1 and 160 then raise exception 'Activity title is required' using errcode='22023'; end if;
 if p_points is null or p_points< -1000 or p_points>1000 then raise exception 'Points must be between -1000 and 1000' using errcode='22023'; end if;
 if p_note is not null and char_length(p_note)>1000 then raise exception 'Note is too long' using errcode='22023'; end if;
 if not exists(select 1 from public.members m where m.unit_id=p_unit_id and m.id=p_member_id and m.active and public.can_access_member(m.unit_id,m.class_name)) then
   raise exception 'Member is unavailable or outside your assigned class' using errcode='42501';
 end if;
 insert into public.member_activity_records(unit_id,member_id,activity_date,category,title,points,note,created_by)
 values(p_unit_id,p_member_id,p_activity_date,p_category,trim(p_title),p_points,nullif(trim(p_note),''),auth.uid()) returning id into v_id;
 return jsonb_build_object('id',v_id,'saved',true);
end; $$;

revoke all on function public.set_attendance_status(uuid,text,date,text,integer,text) from public;
revoke all on function public.record_member_activity(uuid,text,date,text,text,numeric,text) from public;
grant execute on function public.set_attendance_status(uuid,text,date,text,integer,text) to authenticated;
grant execute on function public.record_member_activity(uuid,text,date,text,text,numeric,text) to authenticated;
