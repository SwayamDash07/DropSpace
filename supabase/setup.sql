create table public.drops (
 id text primary key,
 owner uuid not null references auth.users(id),
 name text not null,
 size integer not null,
 secret text, invite text unique, files jsonb, cap integer,
 downloads integer not null default 0,
 created timestamptz not null default now(),
 expires timestamptz not null
);
create index on public.drops(owner,created desc);
create index on public.drops(expires);
alter table public.drops enable row level security;
revoke all on public.drops from anon,authenticated;
grant all on public.drops to service_role;
insert into storage.buckets(id,name,public) values('drops','drops',false);

create table public.transfer_history (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null,
  size integer not null,
  downloads integer not null,
  received boolean not null,
  reason text not null check (reason in ('Deleted','Expired')),
  ended timestamptz not null
);
create index transfer_history_owner_ended on public.transfer_history(owner,ended desc);
alter table public.transfer_history enable row level security;
revoke all on public.transfer_history from anon, authenticated;
grant select,insert,delete on public.transfer_history to service_role;

create function public.record_transfer_end() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.transfer_history(owner,name,size,downloads,received,reason,ended)
  values(old.owner, old.name, old.size, old.downloads, old.invite is not null,
    case when old.expires <= now() then 'Expired' else 'Deleted' end,
    least(old.expires,now()));
  return old;
end;
$$;
revoke execute on function public.record_transfer_end() from public, anon, authenticated;
create trigger record_transfer_end after delete on public.drops
for each row when (old.size > 0) execute function public.record_transfer_end();
