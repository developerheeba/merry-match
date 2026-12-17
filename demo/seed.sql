-- Run manually in a disposable Supabase project after creating a test organizer.
do $$
declare owner_id uuid; eid uuid;
begin
 select id into owner_id from auth.users where email='organizer@example.test';
 if owner_id is null then raise exception 'Replace the sample organizer email with your test login.'; end if;
 insert into santa.events(created_by,name,description,celebration_date,gift_budget_min,gift_budget,wishlist_deadline,reveal_date)
 values(owner_id,'Snowdrop Studio','An evening of treats and handmade presents.',current_date+14,500,750,current_date+7,current_date) returning id into eid;
 insert into santa.participants(event_id,name)
 select eid,n from unnest(array['Mira Snow','Sami Bell','Nina Pine','Luca Reed','Kai Bloom','Tess Orchard','Milo Leaf','Lila Brook','Anya Fern','Ravi Dove']) n;
end $$;
