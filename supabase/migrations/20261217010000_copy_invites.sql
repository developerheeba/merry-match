-- Preserve existing hash-only invitations. Derive a second stable capability
-- from a private server secret and fixed-size participant and invitation data.
create table santa.invite_secret (
 singleton boolean primary key default true check(singleton),
 secret bytea not null
);
alter table santa.invite_secret enable row level security;
revoke all on santa.invite_secret from public,anon,authenticated;
insert into santa.invite_secret(secret) values(decode(santa.mint(),'hex'));

create function santa.copy_token(pid uuid, original bytea)
returns text language sql stable strict set search_path=pg_catalog,santa as $$
 select encode(sha256(secret || uuid_send(pid) || original || secret),'hex') from invite_secret
$$;
alter table santa.participants add column copy_hash bytea unique;
create function santa.sync_copy_hash() returns trigger
language plpgsql set search_path=pg_catalog,santa as $$
begin
 new.copy_hash:=digest_key(copy_token(new.id,new.access_token_hash));
 return new;
end $$;
create trigger sync_copy_hash before insert or update of access_token_hash on santa.participants
for each row execute function santa.sync_copy_hash();
update santa.participants set copy_hash=santa.digest_key(santa.copy_token(id,access_token_hash))
 where access_token_hash is not null;

create function public.copy_invite(pid uuid) returns text
language plpgsql security definer set search_path=pg_catalog,santa as $$
declare token text;
begin
 select copy_token(p.id,p.access_token_hash) into token
 from participants p join events e on e.id=p.event_id
 where p.id=pid and e.created_by=auth.uid() and not e.archived;
 if token is null then raise exception 'Invitation unavailable. Refresh the event.'; end if;
 return token;
end $$;
revoke all on function public.copy_invite(uuid) from public,anon;
grant execute on function public.copy_invite(uuid) to authenticated;

create or replace function public.visit(op text, credential text,d jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,santa set timezone='UTC' as $$
declare
 p participants; e events; a assignments; w wishlists; pid uuid; k text; hits_now int;
 addr text:=coalesce(current_setting('request.headers',true)::jsonb->>'cf-connecting-ip',split_part(current_setting('request.headers',true)::jsonb->>'x-forwarded-for',',',-1),'local');
 denied constant jsonb:='{"error":"Invalid or expired link"}'; result jsonb;
begin
 if op not in ('exchange','read','save','reveal') or op is null then return denied; end if;
 insert into limits values(digest_key(addr||':'||op),now(),1)
 on conflict(bucket) do update set hits=case when limits.started<now()-interval '1 minute' then 1 else least(limits.hits+1,1000) end,
 started=case when limits.started<now()-interval '1 minute' then now() else limits.started end returning hits into hits_now;
 if hits_now>(case when op='read' then 240 else 60 end) then return '{"error":"Too many requests. Try again in a minute."}'; end if;
 if random()<0.02 then delete from limits where started<now()-interval '1 hour'; delete from sessions where expires<now(); end if;
 if credential is null or credential !~ '^[a-f0-9]{64}$' then return denied; end if;
 if op='exchange' then select id into pid from participants where access_token_hash=digest_key(credential) or copy_hash=digest_key(credential);
 else select participant_id into pid from sessions where hash=digest_key(credential) and expires>now(); end if;
 if pid is null then return denied; end if;
 select * into e from events where id=(select event_id from participants where id=pid) and not archived for update;
 if not found then return denied; end if;
 select * into p from participants where id=pid;
 if not found then return denied; end if;
 if op='exchange' then
 if p.access_token_hash is distinct from digest_key(credential) and p.copy_hash is distinct from digest_key(credential) then return denied; end if;
 k:=mint();
 insert into sessions values(digest_key(k),pid,now()+interval '12 hours');
 update participants set registered_at=coalesce(registered_at,now()),updated_at=now() where id=pid;
 return jsonb_build_object('session',k);
 end if;
 if not exists(select from sessions where hash=digest_key(credential) and participant_id=pid and expires>now()) then return denied; end if;
 if op='save' then
 if current_date>e.wishlist_deadline or e.status='Completed' then return '{"error":"Wishlist closed"}'; end if;
 if octet_length(d::text)>45000 or exists(select from regexp_split_to_table(trim(d->>'wishlist_urls'), '[[:space:]]+') u where u<>'' and u !~ '^https?://[^[:space:]]+$') then return '{"error":"Check URL format and field lengths"}'; end if;
 insert into wishlists(participant_id,preferred_gifts,hobbies,favourite_colours,favourite_snacks,disliked_items,wishlist_urls,additional_notes)
 values(pid,d->>'preferred_gifts',d->>'hobbies',d->>'favourite_colours',d->>'favourite_snacks',d->>'disliked_items',d->>'wishlist_urls',d->>'additional_notes')
 on conflict(participant_id) do update set preferred_gifts=excluded.preferred_gifts,hobbies=excluded.hobbies,favourite_colours=excluded.favourite_colours,favourite_snacks=excluded.favourite_snacks,disliked_items=excluded.disliked_items,wishlist_urls=excluded.wishlist_urls,additional_notes=excluded.additional_notes,updated_at=now();
 end if;
 select * into w from wishlists where participant_id=pid;
 result:=jsonb_build_object('name',p.name,'event',to_jsonb(e)-'created_by'-'id','wish',to_jsonb(w)-'participant_id'-'id','today',current_date);
 if e.status in ('Published','Completed') and current_date>=e.reveal_date then
 if op='reveal' then update assignments set revealed_at=coalesce(revealed_at,clock_timestamp()) where event_id=e.id and giver_id=pid; end if;
 select * into a from assignments where event_id=e.id and giver_id=pid;
 result:=result||'{"ready":true}'::jsonb;
 if a.revealed_at is not null then
 result:=result||jsonb_build_object('receiver',(select name from participants where id=a.receiver_id),'preferences',(select to_jsonb(x)-'participant_id'-'id' from wishlists x where participant_id=a.receiver_id));
 end if;
 elsif op='reveal' then return '{"error":"Reveal is not open yet"}'; end if;
 return result;
end $$;
revoke all on function public.visit from public;
grant execute on function public.visit to anon,authenticated;
reset search_path;
