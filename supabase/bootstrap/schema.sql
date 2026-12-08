
-- My nsso discovery: signed-in members can find each other by name, username,
-- job title or company (headline), send a connection request, and accept or
-- decline incoming requests. Accepting creates the same mutual my_nsso rows as
-- an in-person QR scan. Members can hide themselves from search.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS discoverable boolean NOT NULL DEFAULT true;

CREATE TABLE public.my_nsso_requests (
    from_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    to_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (from_user_id, to_user_id),
    CHECK (from_user_id <> to_user_id)
);
CREATE INDEX my_nsso_requests_to_idx ON public.my_nsso_requests (to_user_id, created_at DESC);
ALTER TABLE public.my_nsso_requests ENABLE ROW LEVEL SECURITY;
-- Only the functions below read or write requests.
REVOKE ALL ON public.my_nsso_requests FROM PUBLIC, anon, authenticated;

-- Search: discoverable members with a username, never the caller.
CREATE FUNCTION private.search_nsso_people(p_query text, p_limit integer)
RETURNS TABLE(user_id uuid, username text, full_name text, headline text, profile_pic_url text, relation text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_me uuid := auth.uid(); v_q text; v_like text;
BEGIN
    IF v_me IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    v_q := pg_catalog.btrim(coalesce(p_query, ''));
    IF pg_catalog.left(v_q, 1) = '@' THEN v_q := pg_catalog.substr(v_q, 2); END IF;
    IF pg_catalog.length(v_q) < 2 OR pg_catalog.length(v_q) > 100 THEN RAISE EXCEPTION 'Invalid search' USING ERRCODE = '22023'; END IF;
    v_like := '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.lower(v_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    RETURN QUERY
    SELECT u.id, u.username, p.full_name, p.headline, p.profile_pic_url,
        CASE
            WHEN EXISTS (SELECT 1 FROM public.my_nsso m WHERE m.user_id = v_me AND m.connected_user_id = u.id) THEN 'connected'
            WHEN EXISTS (SELECT 1 FROM public.my_nsso_requests r WHERE r.from_user_id = v_me AND r.to_user_id = u.id) THEN 'requested'
            WHEN EXISTS (SELECT 1 FROM public.my_nsso_requests r WHERE r.from_user_id = u.id AND r.to_user_id = v_me) THEN 'incoming'
            ELSE 'none'
        END
    FROM public.users u
    JOIN public.profiles p ON p.user_id = u.id
    WHERE u.id <> v_me AND p.discoverable AND u.username IS NOT NULL
      AND (pg_catalog.lower(u.username) LIKE v_like
        OR pg_catalog.lower(coalesce(p.full_name, '')) LIKE v_like
        OR pg_catalog.lower(coalesce(p.headline, '')) LIKE v_like)
    ORDER BY (pg_catalog.lower(u.username) = pg_catalog.lower(v_q)) DESC,
             (pg_catalog.lower(coalesce(p.full_name, '')) LIKE pg_catalog.lower(v_q) || '%') DESC,
             p.full_name NULLS LAST, u.username
    LIMIT greatest(1, least(coalesce(p_limit, 20), 25));
END $$;

-- Send a request. If the other person already asked you, this accepts it.
CREATE FUNCTION private.request_my_nsso(p_to_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_me uuid := auth.uid();
BEGIN
    IF v_me IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    IF p_to_user_id IS NULL OR p_to_user_id = v_me THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE = '22023'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_to_user_id) THEN RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002'; END IF;
    PERFORM private.ensure_account_for(v_me);
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_me::text, p_to_user_id::text) || greatest(v_me::text, p_to_user_id::text), 722));
    IF EXISTS (SELECT 1 FROM public.my_nsso WHERE user_id = v_me AND connected_user_id = p_to_user_id) THEN
        RETURN jsonb_build_object('status', 'connected');
    END IF;
    IF EXISTS (SELECT 1 FROM public.my_nsso_requests WHERE from_user_id = p_to_user_id AND to_user_id = v_me) THEN
        DELETE FROM public.my_nsso_requests WHERE from_user_id = p_to_user_id AND to_user_id = v_me;
        INSERT INTO public.my_nsso(user_id, connected_user_id) VALUES (v_me, p_to_user_id) ON CONFLICT (user_id, connected_user_id) DO NOTHING;
        INSERT INTO public.my_nsso(user_id, connected_user_id) VALUES (p_to_user_id, v_me) ON CONFLICT (user_id, connected_user_id) DO NOTHING;
        RETURN jsonb_build_object('status', 'connected');
    END IF;
    IF (SELECT count(*) FROM public.my_nsso_requests WHERE from_user_id = v_me AND created_at > now() - interval '1 day') >= 50 THEN
        RAISE EXCEPTION 'Too many requests' USING ERRCODE = '54000';
    END IF;
    INSERT INTO public.my_nsso_requests(from_user_id, to_user_id) VALUES (v_me, p_to_user_id) ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object('status', 'requested');
END $$;

-- Accept or decline a request someone sent you, or withdraw one you sent.
CREATE FUNCTION private.respond_my_nsso(p_user_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_me uuid := auth.uid(); v_found boolean;
BEGIN
    IF v_me IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    IF p_user_id IS NULL OR p_user_id = v_me OR p_action NOT IN ('accept', 'decline', 'withdraw') THEN
        RAISE EXCEPTION 'Invalid request' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_me::text, p_user_id::text) || greatest(v_me::text, p_user_id::text), 722));
    IF p_action = 'withdraw' THEN
        DELETE FROM public.my_nsso_requests WHERE from_user_id = v_me AND to_user_id = p_user_id;
        RETURN jsonb_build_object('status', 'none');
    END IF;
    DELETE FROM public.my_nsso_requests WHERE from_user_id = p_user_id AND to_user_id = v_me RETURNING true INTO v_found;
    IF NOT coalesce(v_found, false) THEN RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002'; END IF;
    IF p_action = 'decline' THEN RETURN jsonb_build_object('status', 'none'); END IF;
    PERFORM private.ensure_account_for(v_me);
    INSERT INTO public.my_nsso(user_id, connected_user_id) VALUES (v_me, p_user_id) ON CONFLICT (user_id, connected_user_id) DO NOTHING;
    INSERT INTO public.my_nsso(user_id, connected_user_id) VALUES (p_user_id, v_me) ON CONFLICT (user_id, connected_user_id) DO NOTHING;
    RETURN jsonb_build_object('status', 'connected');
END $$;

-- Requests waiting for the caller, plus whether the caller appears in search.
CREATE FUNCTION private.my_nsso_inbox()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_me uuid := auth.uid();
BEGIN
    IF v_me IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object(
        'discoverable', coalesce((SELECT p.discoverable FROM public.profiles p WHERE p.user_id = v_me), true),
        'incoming', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'userId', u.id, 'username', u.username, 'fullName', p.full_name, 'headline', p.headline,
                'profilePicUrl', p.profile_pic_url, 'createdAt', r.created_at) ORDER BY r.created_at DESC)
            FROM public.my_nsso_requests r JOIN public.users u ON u.id = r.from_user_id
            LEFT JOIN public.profiles p ON p.user_id = u.id
            WHERE r.to_user_id = v_me), '[]'::jsonb));
END $$;

CREATE FUNCTION private.set_nsso_discoverable(p_discoverable boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_me uuid := auth.uid();
BEGIN
    IF v_me IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    IF p_discoverable IS NULL THEN RAISE EXCEPTION 'Invalid setting' USING ERRCODE = '22023'; END IF;
    UPDATE public.profiles SET discoverable = p_discoverable WHERE user_id = v_me;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002'; END IF;
    RETURN jsonb_build_object('discoverable', p_discoverable);
END $$;

CREATE FUNCTION public.search_nsso_people(p_query text, p_limit integer DEFAULT 20)
RETURNS TABLE(user_id uuid, username text, full_name text, headline text, profile_pic_url text, relation text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT * FROM private.search_nsso_people(p_query, p_limit) $$;
CREATE FUNCTION public.request_my_nsso(p_to_user_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT private.request_my_nsso(p_to_user_id) $$;
CREATE FUNCTION public.respond_my_nsso(p_user_id uuid, p_action text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT private.respond_my_nsso(p_user_id, p_action) $$;
CREATE FUNCTION public.my_nsso_inbox()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT private.my_nsso_inbox() $$;
CREATE FUNCTION public.set_nsso_discoverable(p_discoverable boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT private.set_nsso_discoverable(p_discoverable) $$;

REVOKE ALL ON FUNCTION private.search_nsso_people(text, integer), private.request_my_nsso(uuid), private.respond_my_nsso(uuid, text),
    private.my_nsso_inbox(), private.set_nsso_discoverable(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.search_nsso_people(text, integer), private.request_my_nsso(uuid), private.respond_my_nsso(uuid, text),
    private.my_nsso_inbox(), private.set_nsso_discoverable(boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.search_nsso_people(text, integer), public.request_my_nsso(uuid), public.respond_my_nsso(uuid, text),
    public.my_nsso_inbox(), public.set_nsso_discoverable(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_nsso_people(text, integer), public.request_my_nsso(uuid), public.respond_my_nsso(uuid, text),
    public.my_nsso_inbox(), public.set_nsso_discoverable(boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
