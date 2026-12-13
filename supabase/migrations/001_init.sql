create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table settings (
  id           int primary key default 1 check (id = 1),
  display_name text not null default 'ผู้เล่น',
  tagline      text not null default '',
  avatar_url   text not null default ''
);
insert into settings (id) values (1);

create table tracks (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  icon        text not null default '⭐',
  color       text not null default '#8b5cf6',
  description text not null default '',
  parent_id   uuid references tracks (id) on delete restrict,
  sort_order  int not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);

create table activity_types (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name           text not null,
  icon           text not null default '✨',
  default_xp     int not null default 0,
  unit           text,
  xp_per_unit    numeric not null default 0,
  pr_bonus       int not null default 0,
  uses_places    boolean not null default false,
  first_visit_xp int not null default 0,
  revisit_xp     int not null default 0,
  fields         jsonb not null default '[]',
  default_tracks jsonb not null default '{}',
  repeatable     boolean not null default false,
  sort_order     int not null default 0,
  archived       boolean not null default false,
  created_at     timestamptz not null default now()
);

create table entries (
  id         uuid primary key default gen_random_uuid(),
  type_id    uuid not null references activity_types (id) on delete restrict,
  title      text not null,
  date       date not null,
  note       text not null default '',
  cover_url  text not null default '',
  amount     numeric,
  details    jsonb not null default '{}',
  pr         boolean not null default false,
  endorsed   boolean not null default false,
  private    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index entries_date_idx on entries (date, created_at);

create table entry_xp (
  entry_id uuid not null references entries (id) on delete cascade,
  track_id uuid not null references tracks (id) on delete restrict,
  xp       int not null,
  primary key (entry_id, track_id)
);

create table places (
  code       text primary key,
  kind       text not null check (kind in ('province', 'country')),
  name_th    text not null,
  name_en    text not null,
  region     text not null default '',
  sort_order int not null default 0
);

create table entry_places (
  entry_id   uuid not null references entries (id) on delete cascade,
  place_code text not null references places (code) on delete restrict,
  primary key (entry_id, place_code)
);

create table achievements (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  icon        text not null default '🏅',
  description text not null default '',
  rule        jsonb not null,
  hidden      boolean not null default false,
  sort_order  int not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table xp_curves (
  id             bigserial primary key,
  base           int not null check (base > 0),
  growth         text not null default 'triangular' check (growth in ('triangular', 'linear')),
  effective_from date not null default current_date,
  note           text not null default '',
  created_at     timestamptz not null default now()
);

create table bucket_list (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  place_code text references places (code) on delete restrict,
  note       text not null default '',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table change_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      text not null default '',
  table_name text not null,
  row_id     text not null default '',
  op         text not null,
  before     jsonb,
  after      jsonb
);
create index change_log_row_idx on change_log (table_name, row_id);

create table private.edit_pin (
  id          int primary key default 1 check (id = 1),
  pin_hash    text,
  pin_version int not null default 1
);
insert into private.edit_pin (id) values (1);

create table private.edit_sessions (
  token_hash  text primary key,
  name        text not null,
  pin_version int not null,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);

create table private.pin_failures (
  id bigserial primary key,
  ip text not null,
  at timestamptz not null default now()
);

create or replace function private.header(p_name text) returns text
language sql stable as $$
  select nullif(current_setting('request.headers', true), '')::json ->> p_name
$$;

create or replace function public.editor_name() returns text
language sql stable security definer set search_path = private, extensions, public as $$
  select s.name
  from private.edit_sessions s
  join private.edit_pin p on p.id = 1
  where s.token_hash = encode(digest(private.header('x-edit-token'), 'sha256'), 'hex')
    and s.pin_version = p.pin_version
$$;

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = private, extensions, public as $$
  select public.editor_name() is not null
$$;

create or replace function public.login_edit(p_pin text, p_name text) returns jsonb
language plpgsql security definer set search_path = private, extensions, public as $$
declare
  v_ip text := coalesce(nullif(trim(split_part(private.header('x-forwarded-for'), ',', 1)), ''), 'unknown');
  v_name text := left(trim(coalesce(p_name, '')), 40);
  v_hash text;
  v_ver int;
  v_token text;
begin
  if v_name = '' then v_name := 'owner'; end if;
  if (select count(*) from private.pin_failures where ip = v_ip and at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'กรอกผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่');
  end if;

  select pin_hash, pin_version into v_hash, v_ver from private.edit_pin where id = 1;
  if v_hash is null or crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    insert into private.pin_failures (ip) values (v_ip);
    return jsonb_build_object('ok', false, 'error', 'PIN ไม่ถูกต้อง');
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  insert into private.edit_sessions (token_hash, name, pin_version)
  values (encode(digest(v_token, 'sha256'), 'hex'), v_name, v_ver);
  delete from private.pin_failures where ip = v_ip;
  return jsonb_build_object('ok', true, 'token', v_token, 'name', v_name);
end $$;

create or replace function public.check_edit_session() returns text
language plpgsql security definer set search_path = private, extensions, public as $$
declare v_name text := public.editor_name();
begin
  if v_name is not null then
    update private.edit_sessions set last_seen = now()
    where token_hash = encode(digest(private.header('x-edit-token'), 'sha256'), 'hex');
  end if;
  return v_name;
end $$;

create or replace function public.logout_edit() returns void
language sql security definer set search_path = private, extensions, public as $$
  delete from private.edit_sessions where token_hash = encode(digest(private.header('x-edit-token'), 'sha256'), 'hex')
$$;

create or replace function private.log_change() returns trigger
language plpgsql security definer set search_path = private, extensions, public as $$
declare
  v_row jsonb := coalesce(to_jsonb(new), to_jsonb(old));
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then
    return new;
  end if;
  insert into public.change_log (actor, table_name, row_id, op, before, after)
  values (
    coalesce(public.editor_name(), 'system'),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'entry_id', v_row ->> 'code', ''),
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create or replace function private.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger entries_touch before update on entries for each row execute function private.touch_updated_at();

create or replace function private.append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'ตาราง % แก้ไขหรือลบไม่ได้ ให้เพิ่มแถวใหม่แทน', tg_table_name;
end $$;
create trigger xp_curves_append_only before update or delete on xp_curves for each row execute function private.append_only();
create trigger change_log_append_only before update or delete on change_log for each row execute function private.append_only();

do $$
declare t text;
begin
  foreach t in array array['settings', 'tracks', 'activity_types', 'entries', 'entry_xp', 'entry_places', 'achievements', 'xp_curves', 'bucket_list'] loop
    execute format('create trigger %I after insert or update or delete on %I for each row execute function private.log_change()', t || '_log', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['settings', 'tracks', 'activity_types', 'entries', 'entry_xp', 'places', 'entry_places', 'achievements', 'xp_curves', 'bucket_list', 'change_log'] loop
    execute format('alter table %I enable row level security', t);
  end loop;

  foreach t in array array['settings', 'tracks', 'activity_types', 'places', 'achievements', 'xp_curves'] loop
    execute format('create policy read_all on %I for select to anon, authenticated using (true)', t);
  end loop;

  foreach t in array array['settings', 'tracks', 'activity_types', 'entries', 'entry_xp', 'places', 'entry_places', 'achievements', 'xp_curves', 'bucket_list'] loop
    execute format('create policy editors_insert on %I for insert to anon, authenticated with check (public.is_editor())', t);
    execute format('create policy editors_update on %I for update to anon, authenticated using (public.is_editor()) with check (public.is_editor())', t);
    execute format('create policy editors_delete on %I for delete to anon, authenticated using (public.is_editor())', t);
  end loop;
end $$;

create policy read_visible on entries for select to anon, authenticated
  using (public.is_editor() or (not private and deleted_at is null));
create policy read_visible on entry_xp for select to anon, authenticated
  using (exists (select 1 from entries e where e.id = entry_id));
create policy read_visible on entry_places for select to anon, authenticated
  using (exists (select 1 from entries e where e.id = entry_id));
create policy read_visible on bucket_list for select to anon, authenticated
  using (deleted_at is null or public.is_editor());
create policy editors_read on change_log for select to anon, authenticated
  using (public.is_editor());

revoke all on function private.header(text), private.log_change(), private.touch_updated_at(), private.append_only() from public, anon, authenticated;
grant execute on function public.editor_name(), public.is_editor(), public.login_edit(text, text),
  public.check_edit_session(), public.logout_edit() to anon, authenticated;
