-- Keep the existing amount as the upper bound, including on legacy clients.
alter table santa.events add column gift_budget_min numeric(12,2);
update santa.events set gift_budget_min=gift_budget where gift_budget_min is null;
alter table santa.events alter column gift_budget_min set not null,
 add constraint valid_budget_range check(gift_budget_min>=0 and gift_budget_min<=gift_budget);
create or replace function public.organize(op text, eid uuid default null, d jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,santa as $$
declare e events; uid uuid:=auth.uid(); pid uuid:=(d->>'pid')::uuid; other uuid:=(d->>'other')::uuid;
 k text; links jsonb:='[]'; item jsonb;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 if op='list' then return coalesce((select jsonb_agg(x order by updated_at desc) from events x where created_by=uid),'[]'); end if;
 if op='create' then
 insert into events(created_by,name,description,celebration_date,gift_budget_min,gift_budget,currency,wishlist_deadline,reveal_date,prevent_reciprocal_assignments)
 values(uid,d->>'name',d->>'description',(d->>'celebration_date')::date,coalesce(d->>'gift_budget_min',d->>'gift_budget')::numeric,(d->>'gift_budget')::numeric,d->>'currency',nullif(d->>'wishlist_deadline','')::date,(d->>'reveal_date')::date,coalesce((d->>'prevent')::boolean,false)) returning id into eid;
 return to_jsonb(eid);
 end if;
 select * into e from events where id=eid and created_by=uid for update;
 if not found then raise exception 'Event unavailable'; end if;
 if op='get' then return jsonb_build_object('event',e,
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'email',p.email,'active',p.access_token_hash is not null,'registered',p.registered_at is not null,'submitted',w.id is not null,'revealed',a.revealed_at is not null) order by p.name,p.id)
 from participants p left join assignments a on a.event_id=eid and a.giver_id=p.id left join wishlists w on w.participant_id=p.id where p.event_id=eid),'[]'),
 'rules',coalesce((select jsonb_agg(r) from pairing_restrictions r where event_id=eid),'[]')); end if;
 if pid is not null and not exists(select from participants where event_id=eid and id=pid) then raise exception 'Unknown participant'; end if;
 if op='delete' then delete from events where id=eid; return 'true';
 elsif op='archive' then update events set archived=not archived where id=eid;
 elsif e.archived then raise exception 'Restore this event first';
 elsif op='budget' then
 update events set gift_budget_min=(d->>'gift_budget_min')::numeric,
 gift_budget=(d->>'gift_budget')::numeric,currency=d->>'currency' where id=eid;
 elsif op='reset' and (e.status='Assignments Generated' or (e.status in ('Published','Completed') and d->>'confirm'='RESET')) then
 delete from assignments where event_id=eid; update events set status='Draft' where id=eid;
 elsif op='complete' and e.status='Published' then update events set status='Completed' where id=eid;
 elsif op='publish' and e.status='Assignments Generated' then update events set status='Published' where id=eid;
 elsif op='draw' and e.status in ('Draft','Assignments Generated') then
 perform draw(e); update events set status='Assignments Generated' where id=eid;
 elsif op in ('issue','revoke') and pid is not null then
 delete from sessions where participant_id=pid;
 if op='issue' then k:=mint(); end if;
 update participants set access_token_hash=digest_key(k),updated_at=now() where id=pid;
 links:=jsonb_build_array(jsonb_build_object('id',pid,'key',k));
 elsif e.status<>'Draft' then raise exception 'Draw locked. Reset to edit.';
 elsif op='edit' then
 update events set name=d->>'name',description=d->>'description',celebration_date=(d->>'celebration_date')::date,gift_budget_min=coalesce(d->>'gift_budget_min',d->>'gift_budget')::numeric,gift_budget=(d->>'gift_budget')::numeric,currency=d->>'currency',wishlist_deadline=nullif(d->>'wishlist_deadline','')::date,reveal_date=(d->>'reveal_date')::date,prevent_reciprocal_assignments=(d->>'prevent')::boolean where id=eid;
 elsif op='add' then
 if jsonb_typeof(d->'rows') is distinct from 'array' or jsonb_array_length(d->'rows')<1 or
 (select count(*) from participants where event_id=eid)+jsonb_array_length(d->'rows')>150 then raise exception 'Supply names. Limit 150 per event.'; end if;
 for item in select value from jsonb_array_elements(d->'rows') loop
 k:=mint();
 insert into participants(event_id,name,email,access_token_hash) values(eid,trim(item->>'name'),nullif(trim(item->>'email'),''),digest_key(k)) returning id into pid;
 links:=links||jsonb_build_object('id',pid,'key',k);
 end loop;
 elsif op='person' then update participants set name=d->>'name',email=nullif(d->>'email',''),updated_at=now() where id=pid;
 elsif op='remove' then delete from participants where id=pid;
 elsif op='block' then
 insert into pairing_restrictions(event_id,giver_id,excluded_receiver_id) values(eid,pid,other) on conflict do nothing;
 if (d->>'mutual')::boolean then insert into pairing_restrictions(event_id,giver_id,excluded_receiver_id) values(eid,other,pid) on conflict do nothing; end if;
 elsif op='allow' then delete from pairing_restrictions where event_id=eid and id=(d->>'id')::uuid;
 else raise exception 'Operation unavailable'; end if;
 update events set updated_at=clock_timestamp() where id=eid;
 return links;
end $$;
revoke all on function public.organize from public,anon;
grant execute on function public.organize to authenticated;

