create schema santa;
revoke all on schema santa from public, anon, authenticated;
set search_path=santa,pg_catalog;

create table events(
 id uuid primary key default gen_random_uuid(), created_by uuid not null references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100), description text check(length(description)<=2000),
 celebration_date date not null, gift_budget numeric(12,2) not null check(gift_budget>=0 and gift_budget<'Infinity'),
 currency text not null default 'INR' check(currency ~ '^[A-Z]{3}$'),
 wishlist_deadline date, reveal_date date not null, check(reveal_date<=celebration_date and wishlist_deadline<=celebration_date),
 status text not null default 'Draft' check(status in ('Draft','Assignments Generated','Published','Completed')),
 archived boolean not null default false, prevent_reciprocal_assignments boolean not null default false,
 created_at timestamptz default now(), updated_at timestamptz default now());
create index on events(created_by);
create table participants(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100), email text check(length(email)<=254 and email ~ '^[^ @]+@[^ @]+[.][^ @]+$'),
 access_token_hash bytea unique, registered_at timestamptz,
 created_at timestamptz default now(),updated_at timestamptz default now(),unique(event_id,id));
create table assignments(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
 giver_id uuid not null, receiver_id uuid not null, revealed_at timestamptz,created_at timestamptz default now(),
 unique(event_id,giver_id),unique(event_id,receiver_id),check(giver_id<>receiver_id),
 foreign key(event_id,giver_id) references participants(event_id,id) on delete cascade,
 foreign key(event_id,receiver_id) references participants(event_id,id) on delete cascade);
create table pairing_restrictions(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
 giver_id uuid not null,excluded_receiver_id uuid not null,created_at timestamptz default now(),
 unique(event_id,giver_id,excluded_receiver_id),check(giver_id<>excluded_receiver_id),
 foreign key(event_id,giver_id) references participants(event_id,id) on delete cascade,
 foreign key(event_id,excluded_receiver_id) references participants(event_id,id) on delete cascade);
create index on pairing_restrictions(event_id,excluded_receiver_id);
create table wishlists(
 id uuid primary key default gen_random_uuid(),participant_id uuid not null unique references participants on delete cascade,
 preferred_gifts varchar(1500),hobbies varchar(1500),favourite_colours varchar(1500),favourite_snacks varchar(1500),
 disliked_items varchar(1500),wishlist_urls varchar(1500),additional_notes varchar(1500),
 created_at timestamptz default now(),updated_at timestamptz default now());
create table sessions(hash bytea primary key,participant_id uuid not null references participants on delete cascade, expires timestamptz not null);
create index on sessions(participant_id);
create table limits(bucket bytea primary key, started timestamptz, hits int);
do $$ declare t text; begin
 foreach t in array array['events','participants','assignments','pairing_restrictions','wishlists','sessions','limits'] loop
 execute format('alter table santa.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema santa from public,anon,authenticated;

create function digest_key(k text) returns bytea language sql immutable as $$
 select sha256(convert_to(k,'UTF8'))
$$;
create function mint() returns text language sql volatile as $$
 select replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')
$$;

-- Randomize candidate order once per giver. Try the most constrained givers first.
create function draw(e events) returns void language plpgsql as $$
declare
 ids uuid[]; n int; choices jsonb; picked int[]; cursor_at int[];
 depth int:=1; steps int:=0; candidate int; options jsonb;
begin
 select array_agg(p.id order by (select count(*) from pairing_restrictions r where r.event_id=e.id and r.giver_id=p.id) desc, random())
 into ids from participants p where event_id=e.id;
 n:=cardinality(ids);
 if coalesce(n,0)<2 then raise exception 'Add at least two participants.'; end if;
 select jsonb_object_agg(i,coalesce(opts,'[]')) into choices from generate_series(1,n) i
 cross join lateral (select jsonb_agg(j order by random()) opts from generate_series(1,n) j
 where i<>j and not exists(select from pairing_restrictions r where event_id=e.id and giver_id=ids[i] and excluded_receiver_id=ids[j])) q;
 picked:=array_fill(0,array[n]); cursor_at:=picked;
 while depth between 1 and n loop
   steps:=steps+1;
   if steps>100000 then raise exception 'Search limit reached. Review restrictions or retry.'; end if;
   options:=choices->(depth::text);
   candidate:=(options->>cursor_at[depth])::int;
   if candidate is null then
     cursor_at[depth]:=0; depth:=depth-1;
     if depth>0 then picked[depth]:=0; end if;
   else
     cursor_at[depth]:=cursor_at[depth]+1;
     if not(candidate=any(picked)) and not(e.prevent_reciprocal_assignments and picked[candidate]=depth) then
       picked[depth]:=candidate; depth:=depth+1;
     end if;
   end if;
 end loop;
 if depth=0 then raise exception 'No valid draw. Review restrictions and participant count.'; end if;
 delete from assignments where event_id=e.id;
 insert into assignments(event_id,giver_id,receiver_id) select e.id,ids[i],ids[picked[i]] from generate_series(1,n) i;
 if exists(select from assignments a join pairing_restrictions r using(event_id,giver_id)
 where a.event_id=e.id and a.receiver_id=r.excluded_receiver_id) or
 (e.prevent_reciprocal_assignments and exists(select from assignments a join assignments b on a.event_id=b.event_id and a.receiver_id=b.giver_id and b.receiver_id=a.giver_id where a.event_id=e.id))
 then raise exception 'Invalid draw'; end if;
end $$;

create function public.organize(op text, eid uuid default null, d jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,santa as $$
declare e events; uid uuid:=auth.uid(); pid uuid:=(d->>'pid')::uuid; other uuid:=(d->>'other')::uuid;
 k text; links jsonb:='[]'; item jsonb;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 if op='list' then return coalesce((select jsonb_agg(x order by updated_at desc) from events x where created_by=uid),'[]'); end if;
 if op='create' then
 insert into events(created_by,name,description,celebration_date,gift_budget,currency,wishlist_deadline,reveal_date,prevent_reciprocal_assignments)
 values(uid,d->>'name',d->>'description',(d->>'celebration_date')::date,(d->>'gift_budget')::numeric,d->>'currency',nullif(d->>'wishlist_deadline','')::date,(d->>'reveal_date')::date,coalesce((d->>'prevent')::boolean,false)) returning id into eid;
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
 update events set name=d->>'name',description=d->>'description',celebration_date=(d->>'celebration_date')::date,gift_budget=(d->>'gift_budget')::numeric,currency=d->>'currency',wishlist_deadline=nullif(d->>'wishlist_deadline','')::date,reveal_date=(d->>'reveal_date')::date,prevent_reciprocal_assignments=(d->>'prevent')::boolean where id=eid;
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

create function public.visit(op text, credential text,d jsonb default '{}') returns jsonb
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
 if op='exchange' then select id into pid from participants where access_token_hash=digest_key(credential);
 else select participant_id into pid from sessions where hash=digest_key(credential) and expires>now(); end if;
 if pid is null then return denied; end if;
 select * into e from events where id=(select event_id from participants where id=pid) and not archived for update;
 if not found then return denied; end if;
 select * into p from participants where id=pid;
 if not found then return denied; end if;
 if op='exchange' then
 if p.access_token_hash is distinct from digest_key(credential) then return denied; end if;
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
