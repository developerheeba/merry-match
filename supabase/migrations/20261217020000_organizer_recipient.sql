-- One name on demand. No participant session or reveal timestamp changes.
create function public.organizer_recipient(pid uuid) returns text
language sql stable security definer set search_path=pg_catalog,santa as $$
  select receiver.name
  from events e
  join assignments a on a.event_id=e.id
  join participants receiver on receiver.event_id=e.id and receiver.id=a.receiver_id
  where e.created_by=auth.uid() and not e.archived
    and e.status in ('Assignments Generated','Published','Completed')
    and a.giver_id=pid
$$;
revoke all on function public.organizer_recipient(uuid) from public,anon;
grant execute on function public.organizer_recipient(uuid) to authenticated;
