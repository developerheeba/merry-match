-- Do not expose prior matches as saved restrictions, even briefly.
create function public.redraw_all(eid uuid, expected_version timestamptz, confirmation text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,santa as $$
declare
  e events;
  temporary_ids uuid[];
  participant uuid;
  token text;
  links jsonb := '[]';
begin
  select * into e from events where id=eid and created_by=auth.uid() for update;
  if not found or e.archived or e.status not in ('Published','Assignments Generated') then
    raise exception 'Select an active event with an existing draw.';
  end if;
  if confirmation is distinct from 'REDRAW' then raise exception 'Confirm the redraw first.'; end if;
  if expected_version is distinct from e.updated_at then
    raise exception 'Event changed. Refresh before redrawing.';
  end if;

  -- These exclusions exist only within this transaction. The original
  -- matcher still enforces all organizer rules and reciprocal settings.
  with blocked as (
    insert into pairing_restrictions(event_id,giver_id,excluded_receiver_id)
    select eid,giver_id,receiver_id from assignments where event_id=eid
    returning id
  ) select array_agg(id) into temporary_ids from blocked;
  perform draw(e);
  delete from pairing_restrictions where event_id=eid and id=any(temporary_ids);

  delete from sessions s using participants p where p.event_id=eid and p.id=s.participant_id;
  for participant in select id from participants where event_id=eid loop
    token:=mint();
    update participants set access_token_hash=digest_key(token),registered_at=null,updated_at=now()
      where id=participant;
    links:=links||jsonb_build_object('id',participant,'key',token);
  end loop;
  update events set updated_at=clock_timestamp() where id=eid;
  return links;
end $$;
revoke all on function public.redraw_all(uuid,timestamptz,text) from public,anon;
grant execute on function public.redraw_all(uuid,timestamptz,text) to authenticated;
