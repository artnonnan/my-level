grant usage on schema public to anon, authenticated;

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

grant select on settings, tracks, activity_types, entries, entry_xp, places, entry_places, achievements, xp_curves, bucket_list, change_log
  to anon, authenticated;

grant insert, update, delete on settings, tracks, activity_types, entries, entry_xp, places, entry_places, achievements, xp_curves, bucket_list
  to anon, authenticated;

grant usage, select on all sequences in schema public to anon, authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
