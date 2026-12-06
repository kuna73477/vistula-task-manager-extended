create table categories (
  id bigint generated always as identity primary key,
  name text not null
);
create table tasks (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  completed boolean not null default false,
  category_id bigint references categories(id)
);
alter table categories enable row level security;
alter table tasks enable row level security;
create policy "public read categories"   on categories for select to anon using (true);
create policy "public insert categories" on categories for insert to anon with check (true);
create policy "public all tasks" on tasks for all to anon using (true) with check (true);
insert into categories (name) values ('University'), ('Work'), ('Personal');