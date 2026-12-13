-- The whole site is now for the owner only.
-- * Every personal table can be read only with a valid PIN session (restrictive RLS policies,
--   added on top of the old read policies, so nothing is dropped).
-- * ledger() and track_xp() return rows only to the owner or to trusted server roles.
-- * Sessions expire: "remember me" sessions slide 180 days from the last visit, others last 12 hours.
--   Sessions created before this migration have no expiry until their next visit sets one.
-- * PIN guessing is limited per IP (5 per 15 minutes) and across all IPs (20 per hour),
--   because the IP header can be spoofed by the client.

alter table private.edit_sessions add column if not exists expires_at timestamptz;
alter table private.edit_sessions add column if not exists remember boolean not null default true;
create index if not exists pin_failures_at_idx on private.pin_failures (at);

create or replace function private.client_ip() returns text
language sql stable as $$
  select coalesce(
    nullif(trim(private.header('cf-connecting-ip')), ''),
    nullif(trim(split_part(private.header('x-forwarded-for'), ',', 1)), ''),
    'unknown'
  )
$$;

create or replace function public.editor_name() returns text
language sql stable security definer set search_path = private, extensions, public as $$
  select s.name
  from private.edit_sessions s
  join private.edit_pin p on p.id = 1
  where s.token_hash = encode(digest(private.header('x-edit-token'), 'sha256'), 'hex')
    and s.pin_version = p.pin_version
    and (s.expires_at is null or s.expires_at > now())
$$;

create or replace function private.pin_login(p_pin text, p_name text, p_remember boolean) returns jsonb
language plpgsql security definer set search_path = private, extensions, public as $$
declare
  v_ip text := private.client_ip();
  v_name text := left(trim(coalesce(p_name, '')), 40);
  v_remember boolean := coalesce(p_remember, true);
  v_hash text;
  v_ver int;
  v_token text;
begin
  if v_name = '' then v_name := 'owner'; end if;
  delete from private.pin_failures where at < now() - interval '2 days';

  if (select count(*) from private.pin_failures where ip = v_ip and at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'กรอกผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่');
  end if;
  if (select count(*) from private.pin_failures where at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'มีการกรอก PIN ผิดหลายครั้ง ระบบล็อกการเข้าสู่ระบบไว้ชั่วคราว ลองใหม่ในอีก 1 ชั่วโมง');
  end if;

  select pin_hash, pin_version into v_hash, v_ver from private.edit_pin where id = 1;
  if v_hash is null or crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    insert into private.pin_failures (ip) values (v_ip);
    return jsonb_build_object('ok', false, 'error', 'PIN ไม่ถูกต้อง');
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into private.edit_sessions (token_hash, name, pin_version, remember, expires_at)
  values (
    encode(digest(v_token, 'sha256'), 'hex'), v_name, v_ver, v_remember,
    now() + case when v_remember then interval '180 days' else interval '12 hours' end
  );
  delete from private.pin_failures where ip = v_ip;
  return jsonb_build_object('ok', true, 'token', v_token, 'name', v_name, 'remember', v_remember);
end $$;

-- Used by the MCP server (Claude Duet). Same signature as before.
create or replace function public.login_edit(p_pin text, p_name text) returns jsonb
language sql security definer set search_path = private, extensions, public as $$
  select private.pin_login(p_pin, p_name, true)
$$;

-- Used by the site's login page.
create or replace function public.login_owner(p_pin text, p_remember boolean) returns jsonb
language sql security definer set search_path = private, extensions, public as $$
  select private.pin_login(p_pin, 'owner', p_remember)
$$;

create or replace function public.check_edit_session() returns text
language plpgsql security definer set search_path = private, extensions, public as $$
declare v_name text := public.editor_name();
begin
  if v_name is not null then
    update private.edit_sessions
       set last_seen = now(),
           expires_at = case when remember then now() + interval '180 days' else coalesce(expires_at, now() + interval '12 hours') end
     where token_hash = encode(digest(private.header('x-edit-token'), 'sha256'), 'hex');
  end if;
  return v_name;
end $$;

-- True for the owner's session, and for trusted roles that never go through the API
-- (migrations, service role). Visitors with only the publishable key get false.
create or replace function private.can_read() returns boolean
language sql stable security definer set search_path = private, extensions, public as $$
  select coalesce(current_setting('role', true), 'none') not in ('anon', 'authenticated') or public.is_editor()
$$;

create or replace function public.ledger()
returns table (
  id         uuid,
  date       date,
  created_at timestamptz,
  type_id    uuid,
  private    boolean,
  pr         boolean,
  endorsed   boolean,
  amount     numeric,
  xp         jsonb,
  places     text[]
)
language sql stable security definer set search_path = public as $$
  select
    e.id, e.date, e.created_at, e.type_id, e.private, e.pr, e.endorsed, e.amount,
    coalesce((select jsonb_object_agg(x.track_id, x.xp) from entry_xp x where x.entry_id = e.id), '{}'::jsonb),
    coalesce((select array_agg(p.place_code order by p.place_code) from entry_places p where p.entry_id = e.id), '{}')
  from entries e
  where e.deleted_at is null
    and (select private.can_read())
  order by e.date, e.created_at
$$;

create or replace function public.track_xp()
returns table (track_id uuid, xp bigint)
language sql stable security definer set search_path = public as $$
  select x.track_id, sum(x.xp)::bigint
  from entry_xp x
  join entries e on e.id = x.entry_id
  where e.deleted_at is null
    and (select private.can_read())
  group by x.track_id
$$;

do $$
declare t text;
begin
  foreach t in array array['settings', 'tracks', 'activity_types', 'entries', 'entry_xp', 'entry_places', 'achievements', 'xp_curves', 'bucket_list', 'change_log'] loop
    execute format('create policy owner_only on %I as restrictive for select to anon, authenticated using ((select public.is_editor()))', t);
  end loop;
end $$;

revoke all on function private.client_ip(), private.pin_login(text, text, boolean), private.can_read() from public, anon, authenticated;
grant execute on function public.login_owner(text, boolean) to anon, authenticated;
