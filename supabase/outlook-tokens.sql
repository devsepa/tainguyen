-- Server-only OAuth cache. No browser or normal member can read these tokens.
begin;
create table if not exists public.mxh_outlook_tokens (
  resource_uid text primary key references public.mxh_resources(uid) on delete cascade,
  source_hash text not null,
  refresh_token text not null,
  access_token text not null,
  expires_at timestamptz not null
);
alter table public.mxh_outlook_tokens enable row level security;
revoke all on public.mxh_outlook_tokens from public,anon,authenticated;
grant select,insert,update,delete on public.mxh_outlook_tokens to service_role;
grant select on public.mxh_resources,public.mxh_members to service_role;
-- The owner confirmed this is a personal mailbox store. Restrictive policies
-- protect OAuth inventory even if more members are added to the general store later.
drop policy if exists mxh_outlook_owner_inventory on public.mxh_resources;
create policy mxh_outlook_owner_inventory on public.mxh_resources as restrictive for all to authenticated
using ((coalesce(data->>'platform','') <> 'outlook' and not(coalesce(data->'sec','{}'::jsonb) ? 'refreshToken'))
 or lower(coalesce((select auth.jwt())->>'email',''))='nguyenduy22.contact@gmail.com')
with check ((coalesce(data->>'platform','') <> 'outlook' and not(coalesce(data->'sec','{}'::jsonb) ? 'refreshToken'))
 or lower(coalesce((select auth.jwt())->>'email',''))='nguyenduy22.contact@gmail.com');
do $$ begin
 if to_regclass('public.mxh_resource_trash') is not null then
  execute 'drop policy if exists mxh_outlook_owner_trash on public.mxh_resource_trash';
  execute $policy$create policy mxh_outlook_owner_trash on public.mxh_resource_trash as restrictive for all to authenticated
   using ((coalesce(data->>'platform','') <> 'outlook' and not(coalesce(data->'sec','{}'::jsonb) ? 'refreshToken'))
    or lower(coalesce((select auth.jwt())->>'email',''))='nguyenduy22.contact@gmail.com')
   with check ((coalesce(data->>'platform','') <> 'outlook' and not(coalesce(data->'sec','{}'::jsonb) ? 'refreshToken'))
    or lower(coalesce((select auth.jwt())->>'email',''))='nguyenduy22.contact@gmail.com')$policy$;
 end if;
end $$;
commit;
