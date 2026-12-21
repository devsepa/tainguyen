-- Run once in Supabase SQL Editor before enabling deletion in the new website.
begin;
create table if not exists public.mxh_resource_trash (
 id uuid primary key default gen_random_uuid(),
 uid text not null,
 data jsonb not null,
 deleted_at timestamptz not null default now(),
 deleted_by uuid,
 restored_at timestamptz,
 restored_by uuid
);
create index if not exists mxh_resource_trash_uid_idx on public.mxh_resource_trash(uid);
alter table public.mxh_resource_trash enable row level security;
revoke all on public.mxh_resource_trash from anon,authenticated;
grant select on public.mxh_resource_trash to authenticated;
grant update(restored_at,restored_by) on public.mxh_resource_trash to authenticated;
drop policy if exists mxh_trash_read on public.mxh_resource_trash;
create policy mxh_trash_read on public.mxh_resource_trash for select to authenticated
using(exists(select 1 from public.mxh_members where user_id=(select auth.uid())));
drop policy if exists mxh_trash_restore on public.mxh_resource_trash;
create policy mxh_trash_restore on public.mxh_resource_trash for update to authenticated
using(exists(select 1 from public.mxh_members where user_id=(select auth.uid()) and role in ('admin','editor')))
with check(exists(select 1 from public.mxh_members where user_id=(select auth.uid()) and role in ('admin','editor')));

-- Trigger must insert an immutable recovery copy even though clients cannot insert/delete archives.
create or replace function public.mxh_archive_deleted_resource() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.mxh_resource_trash(uid,data,deleted_by) values(old.uid,old.data,auth.uid());
 return old;
end $$;
revoke all on function public.mxh_archive_deleted_resource() from public,anon,authenticated;
drop trigger if exists mxh_archive_before_delete on public.mxh_resources;
create trigger mxh_archive_before_delete before delete on public.mxh_resources
for each row execute function public.mxh_archive_deleted_resource();

create or replace function public.mxh_restore(archive_id uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare archived public.mxh_resource_trash%rowtype; daily_revision bigint;
begin
 if not exists(select 1 from public.mxh_members where user_id=auth.uid() and role in ('admin','editor')) then
  raise exception 'Restore access denied' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(20261125,1);
 select * into archived from public.mxh_resource_trash where id=archive_id for update;
 if not found then raise exception 'Archive not found' using errcode='P0002'; end if;
 if archived.restored_at is not null then return jsonb_build_object('uid',archived.uid,'already_restored',true);end if;
 if exists(select 1 from public.mxh_resources where uid=archived.uid) then
  raise exception 'UID already exists; refusing to overwrite' using errcode='23505';
 end if;
 insert into public.mxh_resources(uid,data) values(archived.uid,archived.data);
 select revision into daily_revision from public.mxh_meta where key='daily';
 perform public.mxh_apply('[]'::jsonb,jsonb_build_array(jsonb_build_object('key','daily','expected',daily_revision,
 'data',jsonb_build_object('day',(now() at time zone 'Asia/Ho_Chi_Minh')::date::text))));
 update public.mxh_resource_trash set restored_at=now(),restored_by=auth.uid() where id=archive_id;
 return jsonb_build_object('uid',archived.uid);
end $$;
revoke all on function public.mxh_restore(uuid) from public,anon;
grant execute on function public.mxh_restore(uuid) to authenticated;
create or replace function public.mxh_trash_ready() returns boolean
language sql security invoker set search_path='' as $$
 select exists(select 1 from public.mxh_members where user_id=auth.uid())
 and exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.mxh_resources'::regclass
 and tgname='mxh_archive_before_delete' and tgenabled in ('O','A'));
$$;
revoke all on function public.mxh_trash_ready() from public,anon;
grant execute on function public.mxh_trash_ready() to authenticated;
commit;
