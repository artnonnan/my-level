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
  order by e.date, e.created_at
$$;

create or replace function public.track_xp()
returns table (track_id uuid, xp bigint)
language sql stable security definer set search_path = public as $$
  select x.track_id, sum(x.xp)::bigint
  from entry_xp x
  join entries e on e.id = x.entry_id
  where e.deleted_at is null
  group by x.track_id
$$;

create or replace function public.save_entry(p_entry jsonb, p_xp jsonb, p_places text[])
returns uuid
language plpgsql set search_path = public as $$
declare
  v_id uuid := nullif(p_entry ->> 'id', '')::uuid;
begin
  if not public.is_editor() then
    raise exception 'ต้องเข้าโหมดแก้ไขก่อน';
  end if;

  if v_id is null then
    insert into entries (type_id, title, date, note, cover_url, amount, details, pr, endorsed, private)
    values (
      (p_entry ->> 'type_id')::uuid,
      p_entry ->> 'title',
      (p_entry ->> 'date')::date,
      coalesce(p_entry ->> 'note', ''),
      coalesce(p_entry ->> 'cover_url', ''),
      nullif(p_entry ->> 'amount', '')::numeric,
      coalesce(p_entry -> 'details', '{}'::jsonb),
      coalesce((p_entry ->> 'pr')::boolean, false),
      coalesce((p_entry ->> 'endorsed')::boolean, false),
      coalesce((p_entry ->> 'private')::boolean, false)
    )
    returning id into v_id;
  else
    update entries set
      type_id   = (p_entry ->> 'type_id')::uuid,
      title     = p_entry ->> 'title',
      date      = (p_entry ->> 'date')::date,
      note      = coalesce(p_entry ->> 'note', ''),
      cover_url = coalesce(p_entry ->> 'cover_url', ''),
      amount    = nullif(p_entry ->> 'amount', '')::numeric,
      details   = coalesce(p_entry -> 'details', '{}'::jsonb),
      pr        = coalesce((p_entry ->> 'pr')::boolean, false),
      endorsed  = coalesce((p_entry ->> 'endorsed')::boolean, false),
      private   = coalesce((p_entry ->> 'private')::boolean, false)
    where id = v_id;

    delete from entry_xp x
    where x.entry_id = v_id
      and not exists (
        select 1 from jsonb_each_text(coalesce(p_xp, '{}'::jsonb)) n
        where n.key::uuid = x.track_id and n.value::int = x.xp
      );
    delete from entry_places p
    where p.entry_id = v_id and not (p.place_code = any (coalesce(p_places, '{}')));
  end if;

  insert into entry_xp (entry_id, track_id, xp)
  select v_id, n.key::uuid, n.value::int
  from jsonb_each_text(coalesce(p_xp, '{}'::jsonb)) n
  where n.value::int <> 0
  on conflict (entry_id, track_id) do nothing;

  insert into entry_places (entry_id, place_code)
  select v_id, c from unnest(coalesce(p_places, '{}')) c
  on conflict do nothing;

  return v_id;
end $$;

create or replace function public.set_entry_deleted(p_id uuid, p_deleted boolean)
returns void
language plpgsql set search_path = public as $$
begin
  if not public.is_editor() then
    raise exception 'ต้องเข้าโหมดแก้ไขก่อน';
  end if;
  update entries set deleted_at = case when p_deleted then now() end where id = p_id;
end $$;

grant execute on function public.ledger(), public.track_xp() to anon, authenticated;
grant execute on function public.save_entry(jsonb, jsonb, text[]), public.set_entry_deleted(uuid, boolean) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table settings, tracks, activity_types, entries, entry_xp, entry_places, achievements, xp_curves, bucket_list;
  end if;
end $$;
