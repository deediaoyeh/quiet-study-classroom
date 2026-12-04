-- Quiet Study classroom. Run once in a NEW Supabase project SQL Editor.
BEGIN;
CREATE SCHEMA qs_private;
REVOKE ALL ON SCHEMA qs_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA qs_private TO authenticated;

CREATE TABLE public.qs_profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 username text NOT NULL UNIQUE CHECK(username ~ '^[a-z][a-z0-9._-]{2,39}$'),
 name text NOT NULL CHECK(length(name)<=100),
 class_name text NOT NULL DEFAULT '' CHECK(length(class_name)<=60),
 seat text NOT NULL DEFAULT '' CHECK(length(seat)<=20),
 role text NOT NULL DEFAULT 'student' CHECK(role IN ('teacher','student')),
 teacher_id uuid REFERENCES public.qs_profiles(id),
 disabled boolean NOT NULL DEFAULT false,
 must_change boolean NOT NULL DEFAULT true,
 session_valid_after timestamptz NOT NULL DEFAULT '-infinity',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((role='teacher' AND teacher_id IS NULL) OR (role='student' AND teacher_id IS NOT NULL))
);
CREATE TABLE public.qs_progress (
 user_id uuid PRIMARY KEY REFERENCES public.qs_profiles(id) ON DELETE CASCADE,
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND octet_length(data::text)<=2097152),
 revision bigint NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.qs_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 teacher_id uuid NOT NULL,
 event text NOT NULL,
 target text,
 at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qs_profiles_teacher_idx ON public.qs_profiles(teacher_id);
CREATE TABLE public.qs_setup_invites (
 token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
 username text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','used'))
);
ALTER TABLE public.qs_setup_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qs_setup_invites FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.qs_setup_invites TO service_role;
ALTER TABLE public.qs_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qs_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qs_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.qs_profiles,public.qs_progress,public.qs_audit FROM anon,authenticated;
GRANT SELECT ON public.qs_profiles,public.qs_progress TO authenticated;
GRANT ALL ON public.qs_profiles,public.qs_progress,public.qs_audit TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.qs_audit_id_seq TO service_role;
-- Session creation time stays fixed across token refresh. A reset/disable invalidates
-- all prior sessions immediately; a fresh password login is required.
CREATE FUNCTION qs_private.session_allowed() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.qs_profiles p JOIN auth.sessions s ON s.user_id=p.id
 WHERE p.id=auth.uid() AND NOT p.disabled
 AND s.id::text=auth.jwt()->>'session_id' AND s.created_at>=p.session_valid_after);
$$;
CREATE FUNCTION qs_private.can_use() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT qs_private.session_allowed() AND EXISTS(SELECT 1 FROM public.qs_profiles WHERE id=auth.uid() AND NOT must_change);
$$;
REVOKE ALL ON FUNCTION qs_private.session_allowed(),qs_private.can_use() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION qs_private.session_allowed(),qs_private.can_use() TO authenticated;
CREATE POLICY qs_profile_read ON public.qs_profiles FOR SELECT TO authenticated
 USING((select qs_private.session_allowed()) AND (id=(select auth.uid()) OR teacher_id=(select auth.uid())));
CREATE POLICY qs_progress_read ON public.qs_progress FOR SELECT TO authenticated
 USING(user_id=(select auth.uid()) AND (select qs_private.can_use()));
-- Writes only through an authenticated compare-and-swap RPC. No blind overwrite.
CREATE FUNCTION qs_private.save_state(new_data jsonb,expected_revision bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result bigint;
BEGIN
 IF NOT qs_private.can_use() THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE='42501'; END IF;
 IF new_data IS NULL OR jsonb_typeof(new_data)<>'object' OR expected_revision IS NULL OR expected_revision<0
 OR octet_length(new_data::text)>2097152 THEN RAISE EXCEPTION 'invalid_state'; END IF;
 IF expected_revision=0 THEN
  INSERT INTO public.qs_progress(user_id,data,revision) VALUES(auth.uid(),new_data,1)
  ON CONFLICT(user_id) DO NOTHING RETURNING revision INTO result;
 ELSE
  UPDATE public.qs_progress SET data=new_data,revision=revision+1,updated_at=now()
  WHERE user_id=auth.uid() AND revision=expected_revision RETURNING revision INTO result;
 END IF;
 IF result IS NULL THEN RAISE EXCEPTION 'revision_conflict' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION qs_private.save_state(jsonb,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION qs_private.save_state(jsonb,bigint) TO authenticated;
CREATE FUNCTION qs_private.teacher_students() RETURNS TABLE(
 id uuid,username text,name text,"className" text,seat text,disabled boolean,"mustChange" boolean,
 minutes numeric,completed bigint,notes integer,updated timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT qs_private.can_use() OR NOT EXISTS(SELECT 1 FROM public.qs_profiles WHERE qs_profiles.id=auth.uid() AND role='teacher')
 THEN RAISE EXCEPTION 'teacher_only' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT p.id,p.username,p.name,p.class_name,p.seat,p.disabled,p.must_change,
 coalesce((SELECT sum(CASE WHEN x->>'minutes' ~ '^[0-9]+$' THEN least((x->>'minutes')::numeric,180) ELSE 0 END)
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(g.data->'sessions')='array' THEN g.data->'sessions' ELSE '[]'::jsonb END) x
 WHERE x->>'status'='done'),0),
 (SELECT count(*) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(g.data->'sessions')='array' THEN g.data->'sessions' ELSE '[]'::jsonb END) x WHERE x->>'status'='done'),
 CASE WHEN jsonb_typeof(g.data->'notes')='array' THEN jsonb_array_length(g.data->'notes') ELSE 0 END,
 g.updated_at FROM public.qs_profiles p LEFT JOIN public.qs_progress g ON g.user_id=p.id
 WHERE p.teacher_id=auth.uid() AND p.role='student' ORDER BY p.class_name,p.seat,p.username;
END;
$$;
REVOKE ALL ON FUNCTION qs_private.teacher_students() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION qs_private.teacher_students() TO authenticated;
CREATE FUNCTION public.qs_session_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT qs_private.session_allowed(); $$;
CREATE FUNCTION public.qs_can_use() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT qs_private.can_use(); $$;
CREATE FUNCTION public.qs_save_state(new_data jsonb,expected_revision bigint) RETURNS bigint LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT qs_private.save_state(new_data,expected_revision); $$;
CREATE FUNCTION public.qs_teacher_students() RETURNS TABLE(id uuid,username text,name text,"className" text,seat text,disabled boolean,"mustChange" boolean,minutes numeric,completed bigint,notes integer,updated timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM qs_private.teacher_students(); $$;
REVOKE ALL ON FUNCTION public.qs_session_allowed(),public.qs_can_use(),public.qs_save_state(jsonb,bigint),public.qs_teacher_students() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.qs_session_allowed(),public.qs_can_use(),public.qs_save_state(jsonb,bigint),public.qs_teacher_students() TO authenticated;
COMMIT;
