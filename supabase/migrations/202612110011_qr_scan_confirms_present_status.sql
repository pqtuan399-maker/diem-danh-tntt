-- A QR scan confirms presence even if the member was previously marked absent.
create or replace function public.mark_attendance(
 p_unit_id uuid,p_member_ids text[],p_day date,p_method text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_requested integer; v_valid integer; v_added integer;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not public.has_unit_role(p_unit_id,array['ADMIN','PHỤ TRÁCH LỚP']::text[]) then
   raise exception 'You are not allowed to mark attendance' using errcode='42501';
 end if;
 if p_method is null or p_method not in ('MANUAL','QR_CAMERA','QR_IMAGE') then
   raise exception 'Unsupported attendance method' using errcode='22023';
 end if;
 if p_member_ids is null or cardinality(p_member_ids)<1 or cardinality(p_member_ids)>100 then
   raise exception 'Select between 1 and 100 members' using errcode='22023';
 end if;
 select count(distinct x.member_id) into v_requested
 from pg_catalog.unnest(p_member_ids) as x(member_id)
 where x.member_id is not null and pg_catalog.btrim(x.member_id)<>'';
 select count(distinct m.id) into v_valid
 from public.members m
 join (select distinct x.member_id from pg_catalog.unnest(p_member_ids) as x(member_id)
       where x.member_id is not null and pg_catalog.btrim(x.member_id)<>'') requested
   on requested.member_id=m.id
 where m.unit_id=p_unit_id and m.active and public.can_access_member(m.unit_id,m.class_name);
 if v_requested<1 or v_valid<>v_requested then
   raise exception 'One or more members are unavailable or outside your assigned class' using errcode='42501';
 end if;

 with requested as (
   select distinct x.member_id from pg_catalog.unnest(p_member_ids) as x(member_id)
   where x.member_id is not null and pg_catalog.btrim(x.member_id)<>''
 ), saved as (
   insert into public.attendance(unit_id,member_id,attendance_day,method,recorded_by,status,late_minutes,note)
   select p_unit_id,requested.member_id,p_day,p_method,auth.uid(),'PRESENT',0,null from requested
   on conflict(unit_id,member_id,attendance_day) do update
     set method=excluded.method,recorded_by=excluded.recorded_by,recorded_at=now(),
         status='PRESENT',late_minutes=0,note=null
     where public.attendance.status<>'PRESENT'
   returning member_id
 )
 insert into public.attendance_logs(unit_id,member_id,attendance_day,action,method,actor_user_id,details)
 select p_unit_id,saved.member_id,p_day,'MARK',p_method,auth.uid(),
        jsonb_build_object('status','PRESENT','source','mark_attendance')
 from saved;
 get diagnostics v_added=row_count;
 return pg_catalog.jsonb_build_object('added',v_added,'duplicates',v_requested-v_added);
end; $$;
revoke all on function public.mark_attendance(uuid,text[],date,text) from public;
grant execute on function public.mark_attendance(uuid,text[],date,text) to authenticated;
