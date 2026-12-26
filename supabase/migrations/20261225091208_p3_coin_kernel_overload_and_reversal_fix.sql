-- P3 follow-up: keep one increment_room_coins signature so existing 6-arg
-- morning-duty / assignment callers resolve, reject a second reversal, restore
-- toilet allowance on revert, and keep morning-duty deltas working.

DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer);
DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid);
DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid, uuid, boolean);

CREATE OR REPLACE FUNCTION public.apply_coin_operation(
  p_student_id UUID,
  p_operation_class TEXT,
  p_requested_amount INTEGER,
  p_reason TEXT,
  p_actor_id UUID DEFAULT NULL,
  p_operation_id UUID DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL,
  p_batch_id UUID DEFAULT NULL,
  p_skip_daily_count BOOLEAN DEFAULT FALSE,
  p_kind TEXT DEFAULT NULL,
  p_record_id UUID DEFAULT NULL,
  p_reverses_operation_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_operation_id UUID := COALESCE(p_operation_id, gen_random_uuid());
  v_existing public.coin_transactions%ROWTYPE;
  v_room public.user_room_data%ROWTYPE;
  v_record public.student_records%ROWTYPE;
  v_today TEXT := to_char(now() AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD');
  v_status_date DATE := (now() AT TIME ZONE 'Asia/Hong_Kong')::DATE;
  v_counts JSONB;
  v_daily_count INTEGER;
  v_daily_amount INTEGER;
  v_morning_status TEXT;
  v_morning_date DATE;
  v_new_morning TEXT;
  v_is_virtual BOOLEAN := FALSE;
  v_applied INTEGER := 0;
  v_spendable_applied INTEGER := 0;
  v_balance_before INTEGER;
  v_balance_after INTEGER;
  v_virtual_before INTEGER;
  v_record_type TEXT;
  v_kind TEXT := lower(coalesce(p_kind, ''));
  v_display TEXT;
  v_new_record_id UUID;
  v_actor_role TEXT;
  v_audit_class TEXT;
  v_family TEXT;
  v_conflict BOOLEAN := FALSE;
  v_original_applied INTEGER;
  v_original_class TEXT;
  v_original_virtual BOOLEAN;
  v_original_operation_id UUID;
  v_allowance_restore INTEGER;
BEGIN
  IF p_student_id IS NULL THEN
    RAISE EXCEPTION 'Student ID is required';
  END IF;

  IF p_operation_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.coin_transactions
    WHERE operation_id = p_operation_id;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'replayed', TRUE,
        'operation_id', v_existing.operation_id,
        'applied_amount', v_existing.applied_amount,
        'balance_after', v_existing.balance_after
      );
    END IF;
  END IF;

  IF p_idempotency_key IS NOT NULL AND p_operation_class IS DISTINCT FROM 'reversal' THEN
    SELECT * INTO v_existing
    FROM public.coin_transactions
    WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'replayed', TRUE,
        'operation_id', v_existing.operation_id,
        'applied_amount', v_existing.applied_amount,
        'balance_after', v_existing.balance_after
      );
    END IF;
  END IF;

  INSERT INTO public.user_room_data (user_id, coins, virtual_coins, daily_counts, morning_status, last_morning_update)
  VALUES (p_student_id, 0, 0, '{}'::jsonb, 'todo', v_status_date - INTERVAL '1 day')
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_room
  FROM public.user_room_data
  WHERE user_id = p_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Spendable coin row not found for student %', p_student_id;
  END IF;

  v_balance_before := COALESCE(v_room.coins, 0);
  v_virtual_before := COALESCE(v_room.virtual_coins, 0);
  v_counts := COALESCE(v_room.daily_counts, '{}'::jsonb);
  v_morning_status := v_room.morning_status;
  v_morning_date := v_room.last_morning_update;

  IF p_operation_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.coin_transactions
    WHERE operation_id = p_operation_id;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'replayed', TRUE,
        'operation_id', v_existing.operation_id,
        'applied_amount', v_existing.applied_amount,
        'balance_after', v_existing.balance_after
      );
    END IF;
  END IF;

  IF p_operation_class = 'reversal' THEN
    IF p_record_id IS NULL THEN
      RAISE EXCEPTION 'Reversal requires the original Progress Log row';
    END IF;

    SELECT * INTO v_record
    FROM public.student_records
    WHERE id = p_record_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Record not found';
    END IF;

    IF COALESCE(v_record.is_reverted, FALSE) THEN
      RAISE EXCEPTION 'Record is already reverted';
    END IF;

    SELECT operation_id, applied_amount, operation_class
    INTO v_original_operation_id, v_original_applied, v_original_class
    FROM public.coin_transactions
    WHERE student_record_id = p_record_id
      AND COALESCE(operation_class, '') <> 'reversal'
    ORDER BY created_at DESC
    LIMIT 1;

    v_original_virtual := COALESCE(v_record.is_virtual, FALSE);
    v_original_applied := COALESCE(v_original_applied, v_record.coin_amount, 0);

    IF v_record.message LIKE 'Toilet/Break%' OR v_original_class = 'toilet_allowance' THEN
      v_allowance_restore := GREATEST(0, ABS(COALESCE(v_record.coin_amount, 0)));
      UPDATE public.user_room_data
      SET toilet_coins = COALESCE(toilet_coins, 0) + v_allowance_restore,
          updated_at = NOW()
      WHERE user_id = p_student_id;

      UPDATE public.student_records
      SET is_reverted = TRUE,
          reverted_at = NOW(),
          operation_id = COALESCE(operation_id, v_operation_id)
      WHERE id = p_record_id;

      INSERT INTO public.coin_transactions (
        user_id, amount, reason, created_by, batch_id,
        operation_id, idempotency_key, operation_class,
        requested_amount, applied_amount, balance_before, balance_after,
        student_record_id, reverses_operation_id
      ) VALUES (
        p_student_id, 0, 'Reversal: ' || COALESCE(v_record.message, ''), p_actor_id, p_batch_id,
        v_operation_id, COALESCE(p_idempotency_key, 'reversal:' || p_record_id::text), 'reversal',
        0, 0, v_balance_before, v_balance_before,
        p_record_id, v_original_operation_id
      );

      RETURN jsonb_build_object(
        'replayed', FALSE,
        'operation_id', v_operation_id,
        'applied_amount', 0,
        'balance_after', v_balance_before
      );
    END IF;

    IF v_record.message LIKE 'Weekly Toilet/Break Bonus%' OR v_original_class = 'weekly_bonus' THEN
      IF (v_balance_before - v_original_applied) < 0 THEN
        RAISE EXCEPTION 'Weekly settlement reversal would make coins negative; owner decision required';
      END IF;
    END IF;

    v_applied := -v_original_applied;
    v_spendable_applied := CASE WHEN v_original_virtual THEN 0 ELSE v_applied END;

    IF v_original_virtual THEN
      UPDATE public.user_room_data
      SET virtual_coins = v_virtual_before + v_applied,
          updated_at = NOW()
      WHERE user_id = p_student_id;
      v_balance_after := v_balance_before;
    ELSE
      v_balance_after := v_balance_before + v_applied;
      UPDATE public.user_room_data
      SET coins = v_balance_after,
          updated_at = NOW()
      WHERE user_id = p_student_id;
    END IF;

    IF to_char(v_record.created_at AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD') = v_today THEN
      IF regexp_replace(COALESCE(v_record.message, ''), '\s\([+-]?\d+\)$', '') IN ('完成班務（交齊功課）', '完成班務（欠功課）', '完成班務（寫手冊）')
         OR COALESCE(v_record.message, '') LIKE '功課:%' THEN
        UPDATE public.user_room_data
        SET morning_status = 'todo',
            updated_at = NOW()
        WHERE user_id = p_student_id;
      END IF;

      IF NOT v_original_virtual AND (v_counts->>'date') = v_today THEN
        v_daily_amount := GREATEST(0, COALESCE((v_counts->>'real_earned_amount')::INTEGER, 0) - v_original_applied);
        v_daily_count := COALESCE((v_counts->>'real_earned_count')::INTEGER, 0);
        IF COALESCE(v_record.message, '') LIKE '%回答問題%' THEN
          v_daily_count := GREATEST(0, v_daily_count - 1);
        END IF;
        UPDATE public.user_room_data
        SET daily_counts = jsonb_build_object(
              'date', v_today,
              'real_earned_count', v_daily_count,
              'real_earned_amount', v_daily_amount
            ),
            updated_at = NOW()
        WHERE user_id = p_student_id;
      END IF;
    END IF;

    UPDATE public.student_records
    SET is_reverted = TRUE,
        reverted_at = NOW()
    WHERE id = p_record_id;

    INSERT INTO public.coin_transactions (
      user_id, amount, reason, created_by, batch_id,
      operation_id, idempotency_key, operation_class,
      requested_amount, applied_amount, balance_before, balance_after,
      student_record_id, reverses_operation_id
    ) VALUES (
      p_student_id,
      v_applied,
      'Reversal: ' || COALESCE(v_record.message, ''),
      p_actor_id,
      p_batch_id,
      v_operation_id,
      COALESCE(p_idempotency_key, 'reversal:' || p_record_id::text),
      'reversal',
      v_applied,
      v_spendable_applied,
      CASE WHEN v_original_virtual THEN v_virtual_before ELSE v_balance_before END,
      CASE WHEN v_original_virtual THEN v_virtual_before + v_applied ELSE v_balance_after END,
      p_record_id,
      COALESCE(p_reverses_operation_id, v_original_operation_id)
    );

    RETURN jsonb_build_object(
      'replayed', FALSE,
      'operation_id', v_operation_id,
      'applied_amount', v_spendable_applied,
      'balance_after', CASE WHEN v_original_virtual THEN v_balance_before ELSE v_balance_after END
    );
  END IF;

  v_family := public.coin_homework_family(p_reason);
  IF p_operation_class = 'award'
     AND v_family IS NOT NULL
     AND current_setting('app.coin_internal_award', TRUE) IS DISTINCT FROM 'morning_duty' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.student_records
      WHERE student_id = p_student_id
        AND COALESCE(is_reverted, FALSE) = FALSE
        AND created_at >= (v_status_date::timestamp AT TIME ZONE 'Asia/Hong_Kong')
        AND (
          (v_family = 'master' AND message LIKE '完成班務（交齊功課）%')
          OR (v_family = 'homework' AND (message LIKE '完成班務（交齊功課）%' OR message LIKE '完成班務（欠功課）%' OR message LIKE '功課:%'))
          OR (v_family = 'handbook' AND (message LIKE '完成班務（交齊功課）%' OR message LIKE '完成班務（寫手冊）%'))
        )
    ) INTO v_conflict;

    IF v_conflict THEN
      RAISE EXCEPTION 'Homework award already exists for today';
    END IF;
  END IF;

  IF v_morning_date IS NULL OR v_morning_date < v_status_date THEN
    v_new_morning := 'todo';
  ELSE
    v_new_morning := v_morning_status;
  END IF;

  IF p_reason = '完成班務（交齊功課）' THEN
    v_new_morning := 'completed';
  ELSIF p_reason = '完成班務（欠功課）' OR p_reason LIKE '功課:%' THEN
    v_new_morning := 'review';
  ELSIF p_reason = '完成班務（寫手冊）' THEN
    v_new_morning := 'completed';
  ELSIF p_reason LIKE '%缺席%' OR p_reason ILIKE '%absent%' THEN
    v_new_morning := 'absent';
  END IF;

  IF (v_counts->>'date') = v_today THEN
    v_daily_count := COALESCE((v_counts->>'real_earned_count')::INTEGER, (v_counts->>'count')::INTEGER, 0);
    v_daily_amount := COALESCE((v_counts->>'real_earned_amount')::INTEGER, (v_counts->>'real_earned')::INTEGER, 0);
  ELSE
    v_daily_count := 0;
    v_daily_amount := 0;
  END IF;

  IF p_operation_class = 'award' THEN
    v_applied := COALESCE(p_requested_amount, 0);
    IF NOT p_skip_daily_count AND v_applied > 0 THEN
      IF COALESCE(p_reason, '') LIKE '%回答問題%' THEN
        IF v_daily_count < 3 THEN
          v_daily_count := v_daily_count + 1;
          v_daily_amount := v_daily_amount + v_applied;
        ELSE
          v_is_virtual := TRUE;
        END IF;
      ELSE
        v_daily_amount := v_daily_amount + v_applied;
      END IF;
    END IF;
  ELSIF p_operation_class = 'penalty' THEN
    IF v_balance_before > 0 THEN
      v_applied := -LEAST(ABS(COALESCE(p_requested_amount, 0)), v_balance_before);
    ELSE
      v_applied := 0;
    END IF;
    IF NOT p_skip_daily_count THEN
      v_daily_amount := GREATEST(0, v_daily_amount + v_applied);
    END IF;
  ELSIF p_operation_class = 'duty_correction' THEN
    v_applied := COALESCE(p_requested_amount, 0);
    IF NOT p_skip_daily_count AND v_applied < 0 THEN
      v_daily_amount := GREATEST(0, v_daily_amount + v_applied);
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported P3 operation class %', p_operation_class;
  END IF;

  v_spendable_applied := CASE WHEN v_is_virtual THEN 0 ELSE v_applied END;

  IF v_is_virtual THEN
    UPDATE public.user_room_data
    SET virtual_coins = v_virtual_before + v_applied,
        daily_counts = jsonb_build_object(
          'date', v_today,
          'real_earned_count', v_daily_count,
          'real_earned_amount', v_daily_amount
        ),
        morning_status = v_new_morning,
        last_morning_update = v_status_date,
        updated_at = NOW()
    WHERE user_id = p_student_id;
    v_balance_after := v_balance_before;
  ELSE
    v_balance_after := v_balance_before + v_applied;
    UPDATE public.user_room_data
    SET coins = v_balance_after,
        daily_counts = jsonb_build_object(
          'date', v_today,
          'real_earned_count', v_daily_count,
          'real_earned_amount', v_daily_amount
        ),
        morning_status = v_new_morning,
        last_morning_update = v_status_date,
        updated_at = NOW()
    WHERE user_id = p_student_id;
  END IF;

  v_record_type := CASE
    WHEN v_kind = 'consequence' THEN 'negative'
    WHEN v_kind = 'reward' THEN 'positive'
    WHEN v_kind = 'neutral' THEN 'neutral'
    WHEN v_applied < 0 THEN 'negative'
    WHEN v_applied > 0 THEN 'positive'
    WHEN COALESCE(p_requested_amount, 0) < 0 THEN 'negative'
    ELSE 'neutral'
  END;

  v_display := CASE
    WHEN v_applied > 0 THEN '+' || v_applied::TEXT
    WHEN v_applied < 0 THEN v_applied::TEXT
    ELSE '0'
  END;

  INSERT INTO public.student_records (
    student_id, type, message, coin_amount, created_by, is_virtual, operation_id, requested_amount
  ) VALUES (
    p_student_id,
    v_record_type,
    COALESCE(p_reason, 'Gift') || ' (' || v_display || ')',
    v_applied,
    p_actor_id,
    v_is_virtual,
    v_operation_id,
    p_requested_amount
  ) RETURNING id INTO v_new_record_id;

  INSERT INTO public.coin_transactions (
    user_id, amount, reason, created_by, batch_id,
    operation_id, idempotency_key, operation_class,
    requested_amount, applied_amount, balance_before, balance_after,
    student_record_id
  ) VALUES (
    p_student_id,
    v_applied,
    CASE WHEN v_is_virtual THEN COALESCE(p_reason, 'Gift') || ' (Virtual)' ELSE COALESCE(p_reason, 'Gift') END,
    p_actor_id,
    p_batch_id,
    v_operation_id,
    p_idempotency_key,
    CASE WHEN p_operation_class = 'duty_correction' THEN 'reversal' ELSE p_operation_class END,
    p_requested_amount,
    v_spendable_applied,
    CASE WHEN v_is_virtual THEN v_virtual_before ELSE v_balance_before END,
    CASE WHEN v_is_virtual THEN v_virtual_before + v_applied ELSE v_balance_after END,
    v_new_record_id
  );

  v_actor_role := CASE WHEN public.is_admin(p_actor_id) THEN 'admin' ELSE 'class_staff' END;
  SELECT NULLIF(btrim(classes[1]), '')
  INTO v_audit_class
  FROM public.users
  WHERE id = p_student_id;

  INSERT INTO public.audit_logs (
    entity_table, entity_id, action,
    old_data, new_data,
    actor_user_id, actor_role, class_id, reason
  ) VALUES (
    'student_records', v_new_record_id, 'create',
    NULL, row_to_json((SELECT r FROM public.student_records r WHERE id = v_new_record_id)),
    p_actor_id, v_actor_role, v_audit_class, 'Class Dashboard Award'
  );

  RETURN jsonb_build_object(
    'replayed', FALSE,
    'operation_id', v_operation_id,
    'applied_amount', v_spendable_applied,
    'requested_amount', p_requested_amount,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after,
    'is_virtual', v_is_virtual,
    'student_record_id', v_new_record_id
  );
EXCEPTION
  WHEN unique_violation THEN
    IF p_operation_id IS NOT NULL THEN
      SELECT * INTO v_existing
      FROM public.coin_transactions
      WHERE operation_id = p_operation_id;
      IF FOUND THEN
        RETURN jsonb_build_object(
          'replayed', TRUE,
          'operation_id', v_existing.operation_id,
          'applied_amount', v_existing.applied_amount,
          'balance_after', v_existing.balance_after
        );
      END IF;
    END IF;
    RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO postgres;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.increment_room_coins(
  target_user_id UUID,
  amount INTEGER,
  log_reason TEXT DEFAULT 'Gift',
  log_admin_id UUID DEFAULT auth.uid(),
  p_batch_id UUID DEFAULT NULL,
  p_skip_daily_count BOOLEAN DEFAULT FALSE,
  p_kind TEXT DEFAULT NULL,
  p_operation_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_class TEXT;
  v_key TEXT;
BEGIN
  IF NOT public.coin_caller_can_mutate() THEN
    RAISE EXCEPTION 'Not authorized to change coins';
  END IF;

  IF amount > 0 THEN
    v_class := 'award';
  ELSIF amount < 0 AND public.coin_is_duty_correction_reason(log_reason) THEN
    v_class := 'duty_correction';
  ELSIF amount < 0 THEN
    v_class := 'penalty';
  ELSE
    v_class := 'award';
  END IF;

  IF public.coin_homework_family(log_reason) IS NOT NULL THEN
    v_key := NULL;
  ELSIF p_operation_id IS NOT NULL THEN
    v_key := 'operation:' || p_operation_id::text;
  ELSE
    v_key := NULL;
  END IF;

  PERFORM public.apply_coin_operation(
    target_user_id,
    v_class,
    amount,
    log_reason,
    log_admin_id,
    p_operation_id,
    v_key,
    p_batch_id,
    p_skip_daily_count,
    p_kind,
    NULL,
    NULL
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) TO service_role;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) FROM anon;

CREATE OR REPLACE FUNCTION public.upsert_morning_duty_log(
    p_log_date       date,
    p_student_id     uuid,
    p_status         text,
    p_set_by         text,
    p_snapshot_0830  text        DEFAULT NULL,
    p_snapshot_0835  text        DEFAULT NULL,
    p_reminded       boolean     DEFAULT NULL,
    p_made_up        boolean     DEFAULT NULL,
    p_made_up_at     timestamptz DEFAULT NULL,
    p_notes          text        DEFAULT NULL,
    p_missing_items  jsonb       DEFAULT NULL,
    p_event_type     text        DEFAULT NULL
) RETURNS void AS $$
DECLARE
    v_class             text;
    v_classes           text[];
    v_actor_id          uuid    := auth.uid();
    v_current_awarded   integer := 0;
    v_current_handbook  boolean := false;
    v_target_coins      integer := 0;
    v_delta             integer;
    v_reason            text;
    v_parts             text;
    v_final_missing_items jsonb;
    v_item_name text;
    v_material_id uuid;
    v_day_start timestamptz;
    v_has_homework_record boolean := false;
BEGIN
    SELECT COALESCE(classes, '{}'::text[])
    INTO v_classes
    FROM public.users
    WHERE id = p_student_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;

    SELECT mdl.class
    INTO v_class
    FROM public.morning_duty_logs mdl
    WHERE mdl.student_id = p_student_id
      AND mdl.log_date = p_log_date;

    IF v_class IS NULL OR btrim(v_class) = '' THEN
        SELECT c
        INTO v_class
        FROM unnest(v_classes) AS c
        WHERE public.is_admin(v_actor_id)
           OR public.is_authorized_for_class(v_actor_id, c)
        ORDER BY c
        LIMIT 1;
    END IF;

    IF v_class IS NULL OR btrim(v_class) = '' THEN
        v_class := NULLIF(btrim(v_classes[1]), '');
    END IF;

    IF v_class IS NULL THEN
        RAISE EXCEPTION 'Student has no class assignment';
    END IF;

    IF NOT public.is_admin(v_actor_id)
       AND NOT public.is_authorized_for_class(v_actor_id, v_class)
       AND NOT public.user_classes_overlap_managed(v_classes, v_actor_id) THEN
        RAISE EXCEPTION 'Not authorized to manage logs for student in class %', v_class;
    END IF;

    INSERT INTO public.user_room_data (user_id, coins, virtual_coins, daily_counts, morning_status, last_morning_update)
    VALUES (p_student_id, 0, 0, '{}'::jsonb, 'todo', p_log_date - 1)
    ON CONFLICT (user_id) DO NOTHING;

    PERFORM 1
    FROM public.user_room_data
    WHERE user_id = p_student_id
    FOR UPDATE;

    SELECT coins_awarded, handbook_written
    INTO   v_current_awarded, v_current_handbook
    FROM   public.morning_duty_logs
    WHERE  student_id = p_student_id AND log_date = p_log_date;

    -- If the duty log claims coins were awarded but no active homework
    -- Progress Log row exists for the day, the claim is stale.
    v_day_start := (p_log_date::timestamp AT TIME ZONE 'Asia/Hong_Kong');
    IF COALESCE(v_current_awarded, 0) > 0 THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.student_records sr
            WHERE sr.student_id = p_student_id
              AND COALESCE(sr.is_reverted, FALSE) = FALSE
              AND sr.created_at >= v_day_start
              AND sr.created_at < v_day_start + INTERVAL '1 day'
              AND (
                  sr.message LIKE '完成班務（交齊功課）%'
                  OR sr.message LIKE '完成班務（欠功課）%'
                  OR sr.message LIKE '完成班務（寫手冊）%'
                  OR sr.message LIKE '功課:%'
              )
        ) INTO v_has_homework_record;

        IF NOT v_has_homework_record THEN
            v_current_awarded := 0;
        END IF;
    END IF;

    IF p_event_type IS NOT NULL THEN
        PERFORM set_config('app.morning_duty_event_type', p_event_type, true);
    END IF;

    IF p_status = 'submitted' THEN
        v_target_coins := 20;
        v_reason       := '完成班務（交齊功課）';
    ELSIF p_status = 'missing' THEN
        IF v_current_handbook THEN
            v_target_coins := 20;
            v_reason       := '完成班務（寫手冊）';
        ELSE
            v_target_coins := 10;
            v_reason       := '完成班務（欠功課）';
            IF p_missing_items IS NOT NULL AND p_missing_items <> '{}'::jsonb THEN
                SELECT string_agg(subj || ' (' || items || ')', ', ' ORDER BY subj)
                INTO v_parts
                FROM (
                    SELECT e.key AS subj,
                           string_agg(nullif(btrim(t.elem), ''), ', ' ORDER BY t.ord) AS items
                    FROM jsonb_each(p_missing_items) AS e(key, value)
                    CROSS JOIN LATERAL jsonb_array_elements_text(e.value)
                      WITH ORDINALITY AS t(elem, ord)
                    WHERE jsonb_typeof(e.value) = 'array'
                    GROUP BY e.key
                ) s
                WHERE items IS NOT NULL AND items <> '';
                IF v_parts IS NOT NULL AND length(v_parts) > 0 THEN
                    v_reason := '功課: ' || v_parts;
                END IF;
            END IF;
        END IF;
    ELSE
        v_target_coins := 0;
        v_reason       := 'Class Dashboard Revert';
    END IF;

    v_delta := v_target_coins - COALESCE(v_current_awarded, 0);

    IF v_delta != 0 THEN
        PERFORM set_config('app.coin_internal_award', 'morning_duty', true);
        PERFORM public.increment_room_coins(
            p_student_id, v_delta, v_reason, v_actor_id, NULL, false
        );
    END IF;

    INSERT INTO public.morning_duty_logs (
        log_date, student_id, class, status, set_by,
        snapshot_0830, snapshot_0835,
        reminded, made_up, made_up_at, notes,
        missing_items, coins_awarded, updated_at
    )
    VALUES (
        p_log_date, p_student_id, v_class, p_status, p_set_by,
        p_snapshot_0830, p_snapshot_0835,
        COALESCE(p_reminded, false), COALESCE(p_made_up, false),
        p_made_up_at, p_notes,
        CASE WHEN p_status = 'missing' THEN p_missing_items ELSE NULL END,
        v_target_coins, now()
    )
    ON CONFLICT (log_date, student_id) DO UPDATE SET
        status       = EXCLUDED.status,
        set_by       = EXCLUDED.set_by,
        snapshot_0830  = COALESCE(EXCLUDED.snapshot_0830,  morning_duty_logs.snapshot_0830),
        snapshot_0835  = COALESCE(EXCLUDED.snapshot_0835,  morning_duty_logs.snapshot_0835),
        reminded       = COALESCE(EXCLUDED.reminded,       morning_duty_logs.reminded),
        made_up        = COALESCE(EXCLUDED.made_up,        morning_duty_logs.made_up),
        made_up_at     = COALESCE(EXCLUDED.made_up_at,     morning_duty_logs.made_up_at),
        notes          = COALESCE(EXCLUDED.notes,          morning_duty_logs.notes),
        missing_items  = CASE
                             WHEN EXCLUDED.status = 'missing' THEN EXCLUDED.missing_items
                             ELSE NULL
                         END,
        coins_awarded  = EXCLUDED.coins_awarded,
        handbook_written    = CASE
                                  WHEN EXCLUDED.status != 'missing' THEN false
                                  ELSE morning_duty_logs.handbook_written
                              END,
        handbook_written_at = CASE
                                  WHEN EXCLUDED.status != 'missing' THEN NULL
                                  ELSE morning_duty_logs.handbook_written_at
                              END,
        updated_at = now();

    SELECT missing_items INTO v_final_missing_items
    FROM public.morning_duty_logs
    WHERE log_date = p_log_date AND student_id = p_student_id;

    DELETE FROM public.english_submissions es
    USING public.english_materials em
    WHERE es.material_id = em.id
      AND es.student_id = p_student_id
      AND es.record_date = p_log_date
      AND em.subject = 'English';

    IF v_final_missing_items ? '英文' THEN
        FOR v_item_name IN SELECT jsonb_array_elements_text(v_final_missing_items->'英文') LOOP
            SELECT id INTO v_material_id FROM public.english_materials WHERE name = v_item_name AND subject = 'English' AND is_active = true;
            IF FOUND THEN
                INSERT INTO public.english_submissions (student_id, material_id, record_date, class, status)
                VALUES (p_student_id, v_material_id, p_log_date, v_class, 'missing');
            END IF;
        END LOOP;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

NOTIFY pgrst, 'reload schema';
