-- Profile stats: count public profile views and link clicks so owners can see
-- that their nsso is working. Stores no IP, user agent or visitor identity.
create table public.profile_events (
    id bigint generated always as identity primary key,
    profile_user_id uuid not null references public.users(id) on delete cascade,
    kind text not null check (kind in ('view', 'link_click')),
    link_id uuid references public.links(id) on delete set null,
    created_at timestamptz not null default now()
);
create index profile_events_owner_time on public.profile_events (profile_user_id, created_at desc);

alter table public.profile_events enable row level security;
revoke all on public.profile_events from public, anon, authenticated;

-- Anyone may record an event against a public profile; the owner's own visits
-- are not counted. Links must belong to the profile being viewed.
create or replace function public.record_profile_event(p_profile_user_id uuid, p_kind text, p_link_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_kind not in ('view', 'link_click') then return; end if;
    if auth.uid() is not null and auth.uid() = p_profile_user_id then return; end if;
    if not exists (select 1 from public.users where id = p_profile_user_id) then return; end if;
    if p_kind = 'link_click' and (p_link_id is null or not exists (
        select 1 from public.links where id = p_link_id and user_id = p_profile_user_id)) then return; end if;
    insert into public.profile_events (profile_user_id, kind, link_id)
    values (p_profile_user_id, p_kind, case when p_kind = 'link_click' then p_link_id end);
end;
$$;
revoke all on function public.record_profile_event(uuid, text, uuid) from public;
grant execute on function public.record_profile_event(uuid, text, uuid) to anon, authenticated;

-- The signed-in owner's totals for the last p_days days, and the previous period.
create or replace function public.get_my_profile_stats(p_days integer default 7)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'days', least(greatest(p_days, 1), 90),
        'views', count(*) filter (where kind = 'view' and created_at >= now() - make_interval(days => least(greatest(p_days, 1), 90))),
        'clicks', count(*) filter (where kind = 'link_click' and created_at >= now() - make_interval(days => least(greatest(p_days, 1), 90))),
        'previous_views', count(*) filter (where kind = 'view' and created_at < now() - make_interval(days => least(greatest(p_days, 1), 90))),
        'previous_clicks', count(*) filter (where kind = 'link_click' and created_at < now() - make_interval(days => least(greatest(p_days, 1), 90)))
    )
    from public.profile_events
    where auth.uid() is not null
      and profile_user_id = auth.uid()
      and created_at >= now() - make_interval(days => 2 * least(greatest(p_days, 1), 90));
$$;
revoke all on function public.get_my_profile_stats(integer) from public;
grant execute on function public.get_my_profile_stats(integer) to authenticated;
