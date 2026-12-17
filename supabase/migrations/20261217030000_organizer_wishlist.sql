create function public.organizer_wishlist(pid uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,santa as $$
 select jsonb_build_object(
 'preferred_gifts',w.preferred_gifts,'hobbies',w.hobbies,
 'favourite_colours',w.favourite_colours,'favourite_snacks',w.favourite_snacks,
 'disliked_items',w.disliked_items,'wishlist_urls',w.wishlist_urls,
 'additional_notes',w.additional_notes)
 from events e join participants p on p.event_id=e.id
 join wishlists w on w.participant_id=p.id
 where e.created_by=auth.uid() and not e.archived and p.id=pid
$$;
revoke all on function public.organizer_wishlist(uuid) from public,anon;
grant execute on function public.organizer_wishlist(uuid) to authenticated;
