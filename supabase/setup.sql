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
