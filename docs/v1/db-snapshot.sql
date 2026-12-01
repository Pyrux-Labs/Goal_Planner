-- Goal Planner v1 database snapshot (public schema), taken 2026-12-01 before the project was deleted.
-- Reference only: never applied. v2 schema lives in supabase/migrations.

-- ===== Columns =====

-- goals
--   id bigint not null
--   user_id uuid not null
--   name text not null
--   description text
--   start_date date not null
--   target_date date not null
--   created_at timestamp with time zone not null
--   updated_at timestamp with time zone not null
--   deleted_at timestamp with time zone
--   category USER-DEFINED not null
--   color USER-DEFINED not null
--   status USER-DEFINED not null

-- habit_logs
--   id bigint not null
--   habit_id bigint not null
--   date date not null
--   completed boolean not null
--   completed_at timestamp with time zone

-- habit_repeat_days
--   habit_id bigint not null
--   day USER-DEFINED not null

-- habits
--   id bigint not null
--   user_id uuid not null
--   goal_id bigint
--   name text not null
--   start_date date not null
--   end_date date not null
--   created_at timestamp with time zone not null
--   updated_at timestamp with time zone not null
--   deleted_at timestamp with time zone

-- task_logs
--   id bigint not null
--   task_id bigint not null
--   date date not null
--   completed boolean not null
--   completed_at timestamp with time zone
--   start_time time without time zone
--   end_time time without time zone

-- task_repeat_days
--   task_id bigint not null
--   day USER-DEFINED not null

-- tasks
--   id bigint not null
--   user_id uuid not null
--   goal_id bigint
--   name text not null
--   start_date date
--   end_date date
--   created_at timestamp with time zone not null
--   updated_at timestamp with time zone not null
--   deleted_at timestamp with time zone

-- users
--   id uuid not null
--   fullname character varying not null
--   email character varying not null
--   created_at timestamp with time zone
--   updated_at timestamp with time zone
--   profile_picture text not null

-- ===== RLS =====
-- habit_logs: rls on
-- goals: rls on
-- habits: rls on
-- users: rls on
-- tasks: rls on
-- task_repeat_days: rls on
-- habit_repeat_days: rls on
-- task_logs: rls on

-- ===== Policies =====
-- goals / User owns goals (ALL to {public})
--   using: (user_id = ( SELECT auth.uid() AS uid))
--   check: (user_id = ( SELECT auth.uid() AS uid))
-- habit_logs / User owns habit logs (ALL to {public})
--   using: (EXISTS ( SELECT 1    FROM habits h   WHERE ((h.id = habit_logs.habit_id) AND (h.user_id = ( SELECT auth.uid() AS uid)))))
--   check: -
-- habit_repeat_days / User owns habit repeat days (ALL to {public})
--   using: (EXISTS ( SELECT 1    FROM habits h   WHERE ((h.id = habit_repeat_days.habit_id) AND (h.user_id = ( SELECT auth.uid() AS uid)))))
--   check: -
-- habits / User owns habits (ALL to {public})
--   using: (user_id = ( SELECT auth.uid() AS uid))
--   check: (user_id = ( SELECT auth.uid() AS uid))
-- task_logs / User owns task logs (ALL to {public})
--   using: (EXISTS ( SELECT 1    FROM tasks t   WHERE ((t.id = task_logs.task_id) AND (t.user_id = ( SELECT auth.uid() AS uid)))))
--   check: -
-- task_repeat_days / User owns task repeat days (ALL to {public})
--   using: (EXISTS ( SELECT 1    FROM tasks t   WHERE ((t.id = task_repeat_days.task_id) AND (t.user_id = ( SELECT auth.uid() AS uid)))))
--   check: -
-- tasks / User owns tasks (ALL to {public})
--   using: (user_id = ( SELECT auth.uid() AS uid))
--   check: (user_id = ( SELECT auth.uid() AS uid))
-- users / Users can insert own profile (INSERT to {public})
--   using: -
--   check: (id = ( SELECT auth.uid() AS uid))
-- users / Users can update own profile (UPDATE to {public})
--   using: (id = ( SELECT auth.uid() AS uid))
--   check: -
-- users / Users can view own profile (SELECT to {public})
--   using: (id = ( SELECT auth.uid() AS uid))
--   check: -

-- ===== Functions =====

CREATE OR REPLACE FUNCTION public.create_habit_logs_from_habit_repeat_days()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_start date;
  v_end   date;
  v_dow   int;
BEGIN
  SELECT start_date, end_date
    INTO v_start, v_end
    FROM public.habits
   WHERE id = NEW.habit_id;

  IF v_start > v_end THEN
    RETURN NEW;
  END IF;

  v_dow := array_position(
    ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],
    NEW.day::text
  ) - 1;

  INSERT INTO public.habit_logs (habit_id, date, completed)
  SELECT NEW.habit_id, d::date, false
    FROM generate_series(v_start, v_end, '1 day'::interval) AS d
   WHERE extract(dow FROM d)::int = v_dow
  ON CONFLICT (habit_id, date) DO NOTHING;

  RETURN NEW;
END;$function$;

CREATE OR REPLACE FUNCTION public.delete_future_uncompleted_habit_logs_from_habit_repeat_days()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_dow int;
BEGIN
  v_dow := array_position(
    ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],
    OLD.day::text
  ) - 1;

  DELETE FROM public.habit_logs
   WHERE habit_id = OLD.habit_id
     AND date >= CURRENT_DATE
     AND completed = false
     AND extract(dow FROM date)::int = v_dow;

  RETURN OLD;
END;$function$;

CREATE OR REPLACE FUNCTION public.get_user_events_current_month(p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(ev ORDER BY ev->>'date', ev->>'start_time' NULLS LAST, ev->>'type'), '[]'::jsonb)
    FROM (
      -- Task logs
      SELECT jsonb_build_object(
        'id',          tl.id,
        'date',        tl.date,
        'title',       t.name,
        'color',       COALESCE(g.color::text, '#6b7280'),
        'completed',   tl.completed,
        'type',        'task',
        'task_id',     t.id,
        'habit_id',    NULL,
        'goal_id',     t.goal_id,
        'start_date',  t.start_date,
        'end_date',    t.end_date,
        'start_time',  tl.start_time,
        'end_time',    tl.end_time,
        'repeat_days', COALESCE(trd.days, '[]'::jsonb),
        'log_id',      tl.id
      ) AS ev
      FROM public.task_logs tl
      JOIN public.tasks t ON t.id = tl.task_id
      LEFT JOIN public.goals g ON g.id = t.goal_id
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(rd.day ORDER BY rd.day) AS days
          FROM public.task_repeat_days rd
         WHERE rd.task_id = t.id
      ) trd ON true
      WHERE t.user_id = auth.uid()
        AND t.deleted_at IS NULL
        AND tl.date BETWEEN p_start AND p_end

      UNION ALL

      -- Habit logs
      SELECT jsonb_build_object(
        'id',          hl.id,
        'date',        hl.date,
        'title',       h.name,
        'color',       COALESCE(g.color::text, '#6b7280'),
        'completed',   hl.completed,
        'type',        'habit',
        'task_id',     NULL,
        'habit_id',    h.id,
        'goal_id',     h.goal_id,
        'start_date',  h.start_date,
        'end_date',    h.end_date,
        'start_time',  NULL,
        'end_time',    NULL,
        'repeat_days', COALESCE(hrd.days, '[]'::jsonb),
        'log_id',      hl.id
      ) AS ev
      FROM public.habit_logs hl
      JOIN public.habits h ON h.id = hl.habit_id
      LEFT JOIN public.goals g ON g.id = h.goal_id
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(rd.day ORDER BY rd.day) AS days
          FROM public.habit_repeat_days rd
         WHERE rd.habit_id = h.id
      ) hrd ON true
      WHERE h.user_id = auth.uid()
        AND h.deleted_at IS NULL
        AND hl.date BETWEEN p_start AND p_end
    ) sub
  );
END;$function$;

CREATE OR REPLACE FUNCTION public.update_task_with_repeat_days(p_task_id integer, p_goal_id integer, p_name text, p_start_date date, p_end_date date, p_start_time time without time zone, p_end_time time without time zone, p_repeat_days text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
  -- Update + ownership check in one query
  UPDATE public.tasks
     SET goal_id    = p_goal_id,
         name       = p_name,
         start_date = p_start_date,
         end_date   = p_end_date,
         updated_at = now()
   WHERE id = p_task_id
     AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found or access denied';
  END IF;

  -- Delete old repeat days (trigger deletes future uncompleted logs per removed day)
  DELETE FROM public.task_repeat_days
   WHERE task_id = p_task_id;

  -- Insert new repeat days (trigger creates new logs with NULL times)
  INSERT INTO public.task_repeat_days (task_id, day)
  SELECT p_task_id, unnest(p_repeat_days)::repeat_day
   WHERE p_repeat_days IS NOT NULL AND array_length(p_repeat_days, 1) > 0;

  -- Single pass: stamp times on all future uncompleted logs
  -- (covers both newly created logs from trigger and existing one-time logs)
  UPDATE public.task_logs
     SET start_time = p_start_time,
         end_time   = p_end_time
   WHERE task_id = p_task_id
     AND date >= CURRENT_DATE
     AND completed = false;
END;$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
  INSERT INTO public.users (id, fullname, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Usuario'),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;$function$;

CREATE OR REPLACE FUNCTION public.create_task_with_repeat_days(p_goal_id integer, p_name text, p_start_date date, p_end_date date, p_start_time time without time zone, p_end_time time without time zone, p_is_one_time boolean, p_one_time_date date, p_repeat_days text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_task_id bigint;
BEGIN
  INSERT INTO public.tasks (user_id, goal_id, name, start_date, end_date)
  VALUES (auth.uid(), p_goal_id, p_name, p_start_date, p_end_date)
  RETURNING id INTO v_task_id;

  -- One-time task: create log only if a date was provided
  IF p_is_one_time AND p_one_time_date IS NOT NULL THEN
    INSERT INTO public.task_logs (task_id, date, completed, start_time, end_time)
    VALUES (v_task_id, p_one_time_date, false, p_start_time, p_end_time)
    ON CONFLICT (task_id, date) DO NOTHING;
  END IF;

  -- Repeating task: insert repeat days (trigger creates logs), then stamp times
  IF p_repeat_days IS NOT NULL AND array_length(p_repeat_days, 1) > 0 THEN
    INSERT INTO public.task_repeat_days (task_id, day)
    SELECT v_task_id, unnest(p_repeat_days)::repeat_day;

    -- Stamp times on all logs created by the trigger in one pass
    IF p_start_time IS NOT NULL THEN
      UPDATE public.task_logs
         SET start_time = p_start_time,
             end_time   = p_end_time
       WHERE task_id = v_task_id;
    END IF;
  END IF;

  RETURN (SELECT to_jsonb(t.*) FROM public.tasks t WHERE t.id = v_task_id);
END;$function$;

CREATE OR REPLACE FUNCTION public.update_habit_with_repeat_days(p_habit_id integer, p_goal_id integer, p_name text, p_start_date date, p_end_date date, p_repeat_days text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
  -- Update + ownership check in one query (no extra SELECT)
  UPDATE public.habits
     SET goal_id    = p_goal_id,
         name       = p_name,
         start_date = p_start_date,
         end_date   = p_end_date,
         updated_at = now()
   WHERE id = p_habit_id
     AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Habit not found or access denied';
  END IF;

  -- Delete old repeat days (trigger deletes future uncompleted logs per removed day)
  DELETE FROM public.habit_repeat_days
   WHERE habit_id = p_habit_id;

  -- Insert new repeat days (trigger creates logs for each new day)
  INSERT INTO public.habit_repeat_days (habit_id, day)
  SELECT p_habit_id, unnest(p_repeat_days)::repeat_day
   WHERE p_repeat_days IS NOT NULL AND array_length(p_repeat_days, 1) > 0;
END;$function$;

CREATE OR REPLACE FUNCTION public.create_habit_with_repeat_days(p_goal_id integer, p_name text, p_start_date date, p_end_date date, p_repeat_days text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_habit_id bigint;
BEGIN
  INSERT INTO public.habits (user_id, goal_id, name, start_date, end_date)
  VALUES (auth.uid(), p_goal_id, p_name, p_start_date, p_end_date)
  RETURNING id INTO v_habit_id;

  -- Bulk insert repeat days (the trigger creates the logs automatically)
  INSERT INTO public.habit_repeat_days (habit_id, day)
  SELECT v_habit_id, unnest(p_repeat_days)::repeat_day
  WHERE p_repeat_days IS NOT NULL AND array_length(p_repeat_days, 1) > 0;

  -- Return created habit directly from RETURNING-capable CTE
  RETURN (SELECT to_jsonb(h.*) FROM public.habits h WHERE h.id = v_habit_id);
END;$function$;

CREATE OR REPLACE FUNCTION public.create_task_logs_from_task_repeat_days()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_start date;
  v_end   date;
  v_dow   int;
BEGIN
  SELECT start_date, end_date
    INTO v_start, v_end
    FROM public.tasks
   WHERE id = NEW.task_id;

  IF v_start IS NULL OR v_end IS NULL OR v_start > v_end THEN
    RETURN NEW;
  END IF;

  v_dow := array_position(
    ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],
    NEW.day::text
  ) - 1;

  INSERT INTO public.task_logs (task_id, date, completed, start_time, end_time)
  SELECT NEW.task_id, d::date, false, NULL, NULL
    FROM generate_series(v_start, v_end, '1 day'::interval) AS d
   WHERE extract(dow FROM d)::int = v_dow
  ON CONFLICT (task_id, date) DO NOTHING;

  RETURN NEW;
END;$function$;

CREATE OR REPLACE FUNCTION public.delete_future_uncompleted_task_logs_from_task_repeat_days()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_dow int;
BEGIN
  v_dow := array_position(
    ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],
    OLD.day::text
  ) - 1;

  DELETE FROM public.task_logs
   WHERE task_id = OLD.task_id
     AND date >= CURRENT_DATE
     AND completed = false
     AND extract(dow FROM date)::int = v_dow;

  RETURN OLD;
END;$function$;

CREATE OR REPLACE FUNCTION public.delete_own_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Delete from public.users first (CASCADE cleans tasks, habits, goals, logs, repeat_days)
  DELETE FROM public.users WHERE id = v_uid;

  -- Then delete auth user
  DELETE FROM auth.users WHERE id = v_uid;
END;$function$;
