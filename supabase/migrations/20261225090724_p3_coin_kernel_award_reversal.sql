-- P3 unified coin kernel for awards, penalties, and reversals.
-- Does not rewrite existing balances, toilet writer, weekly settlement, shop, house, or archive.
-- Toilet and weekly writers stay on their current P4/P5 path.

CREATE OR REPLACE FUNCTION public.coin_homework_family(p_reason TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_reason LIKE '完成班務（交齊功課）%' THEN 'master'
    WHEN p_reason LIKE '完成班務（欠功課）%' OR p_reason LIKE '功課:%' THEN 'homework'
    WHEN p_reason LIKE '完成班務（寫手冊）%' THEN 'handbook'
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.coin_is_duty_correction_reason(p_reason TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    public.coin_homework_family(p_reason) IS NOT NULL
    OR p_reason = 'Class Dashboard Revert',
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.coin_caller_can_mutate()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF current_user = 'postgres' AND v_uid IS NULL THEN
    RETURN TRUE;
  END IF;

  IF auth.role() = 'service_role' THEN
    RETURN TRUE;
  END IF;

  IF current_setting('app.coin_internal_award', TRUE) = 'assignment' THEN
    RETURN TRUE;
  END IF;

  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_admin(v_uid) THEN
    RETURN TRUE;
  END IF;

  SELECT role INTO v_role FROM public.users WHERE id = v_uid;
  RETURN v_role IN ('admin', 'class_staff');
END;
$$;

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

  IF p_idempotency_key IS NOT NULL THEN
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
  IF p_operation_class = 'award' AND v_family IS NOT NULL THEN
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
END;
$$;

REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO postgres;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO service_role;

DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer);
DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid);
DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid, uuid, boolean, text);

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

CREATE OR REPLACE FUNCTION public.increment_room_coins(
  target_user_id UUID,
  amount INTEGER,
  log_reason TEXT,
  log_admin_id UUID,
  p_batch_id UUID,
  p_skip_daily_count BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.increment_room_coins(target_user_id, amount, log_reason, log_admin_id, p_batch_id, p_skip_daily_count, NULL, NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_room_coins(
  target_user_id UUID,
  amount INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.increment_room_coins(target_user_id, amount, 'Gift', auth.uid(), NULL, FALSE, NULL, NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_room_coins(
  target_user_id UUID,
  amount INTEGER,
  log_reason TEXT,
  log_admin_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.increment_room_coins(target_user_id, amount, log_reason, log_admin_id, NULL, FALSE, NULL, NULL);
END;
$$;

DROP FUNCTION IF EXISTS public.revert_student_record(uuid);
DROP FUNCTION IF EXISTS public.revert_homework_record(uuid);
DROP FUNCTION IF EXISTS public.revert_homework_record(uuid, text);

CREATE OR REPLACE FUNCTION public.revert_student_record(
  p_record_id UUID,
  p_operation_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_student_id UUID;
BEGIN
  IF NOT public.coin_caller_can_mutate() THEN
    RAISE EXCEPTION 'Not authorized to change coins';
  END IF;

  SELECT student_id INTO v_student_id
  FROM public.student_records
  WHERE id = p_record_id;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Record not found';
  END IF;

  PERFORM public.apply_coin_operation(
    v_student_id,
    'reversal',
    0,
    'reversal',
    auth.uid(),
    p_operation_id,
    'reversal:' || p_record_id::text,
    NULL,
    TRUE,
    NULL,
    p_record_id,
    NULL
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.revert_homework_record(
  p_student_id UUID,
  p_new_reason TEXT DEFAULT 'all'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Hong_Kong')::DATE;
  v_row RECORD;
  v_remaining_awarded INTEGER := 0;
BEGIN
  IF NOT public.coin_caller_can_mutate() THEN
    RAISE EXCEPTION 'Not authorized to change coins';
  END IF;

  FOR v_row IN
    SELECT id
    FROM public.student_records
    WHERE student_id = p_student_id
      AND COALESCE(is_reverted, FALSE) = FALSE
      AND created_at >= (v_today::timestamp AT TIME ZONE 'Asia/Hong_Kong')
      AND (
        ((p_new_reason = 'all' OR p_new_reason = '完成班務（交齊功課）') AND (
          message LIKE '完成班務（交齊功課）%'
          OR message LIKE '完成班務（欠功課）%'
          OR message LIKE '完成班務（寫手冊）%'
          OR message LIKE '功課:%'
        ))
        OR
        ((p_new_reason = '完成班務（欠功課）' OR p_new_reason LIKE '功課:%') AND (
          message LIKE '完成班務（交齊功課）%'
          OR message LIKE '完成班務（欠功課）%'
          OR message LIKE '功課:%'
        ))
        OR
        (p_new_reason = '完成班務（寫手冊）' AND (
          message LIKE '完成班務（交齊功課）%'
          OR message LIKE '完成班務（寫手冊）%'
        ))
      )
  LOOP
    PERFORM public.revert_student_record(v_row.id, NULL);
  END LOOP;

  -- Keep the duty-log coin claim aligned with remaining active homework awards.
  -- Soft-reverted Progress Log rows stay in place, so they must not count.
  SELECT COALESCE(SUM(coin_amount), 0)
  INTO v_remaining_awarded
  FROM public.student_records
  WHERE student_id = p_student_id
    AND COALESCE(is_reverted, FALSE) = FALSE
    AND created_at >= (v_today::timestamp AT TIME ZONE 'Asia/Hong_Kong')
    AND (
      message LIKE '完成班務（交齊功課）%'
      OR message LIKE '完成班務（欠功課）%'
      OR message LIKE '完成班務（寫手冊）%'
      OR message LIKE '功課:%'
    );

  UPDATE public.morning_duty_logs
  SET coins_awarded = v_remaining_awarded,
      updated_at = now()
  WHERE student_id = p_student_id
    AND log_date = v_today;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_student_record_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_assignment_complete(
  p_assignment_id uuid,
  p_assignment_type text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_reward_coins integer := 5;
  v_title text;
  v_hub public.assignments%ROWTYPE;
  v_type text;
  v_legacy_id uuid;
  v_legacy_table text;
  v_updated boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_hub
  FROM public.assignments a
  WHERE a.id = p_assignment_id
    AND a.assigned_to_user_id = v_user_id;

  IF FOUND THEN
    v_type := v_hub.exercise_type;
    v_legacy_id := v_hub.legacy_id;
    v_legacy_table := v_hub.legacy_table;
    v_title := v_hub.title;
    v_reward_coins := COALESCE(v_hub.reward_coins, 5);

    IF v_type IN ('srs', 'study_plan') THEN
      RETURN false;
    END IF;

    IF v_hub.status = 'completed' THEN
      RETURN false;
    END IF;

    IF v_type = 'offline_manual' THEN
      UPDATE public.assignments
      SET status = 'completed', completed_at = now()
      WHERE id = v_hub.id AND status = 'pending';
      RETURN FOUND;
    END IF;

    IF v_hub.reward_coins IS NULL THEN
      IF v_type = 'spelling' THEN
        SELECT COALESCE(p.reward_coins, 5), p.title
        INTO v_reward_coins, v_title
        FROM public.spelling_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'proofreading' THEN
        SELECT COALESCE(p.reward_coins, 5), p.title
        INTO v_reward_coins, v_title
        FROM public.proofreading_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'reading' THEN
        SELECT COALESCE(p.reward_coins, 10), p.title
        INTO v_reward_coins, v_title
        FROM public.reading_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'memorization' THEN
        v_reward_coins := 5;
        SELECT sc.title INTO v_title FROM public.saved_contents sc WHERE sc.id = v_hub.exercise_id;
      ELSIF v_type = 'learning_system' THEN
        v_reward_coins := COALESCE(v_hub.reward_coins, 5);
      END IF;
    END IF;

    UPDATE public.assignments
    SET status = 'completed', completed_at = now()
    WHERE id = v_hub.id AND status = 'pending';
    IF NOT FOUND THEN
      RETURN false;
    END IF;

    PERFORM public.assignments_set_sync_origin('hub');

    IF v_legacy_table = 'practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'memorization_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.memorization_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'proofreading_practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.proofreading_practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'reading_practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.reading_practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'learning_system_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.learning_system_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND completed = false;
    END IF;

    PERFORM set_config('app.coin_internal_award', 'assignment', true);
    PERFORM public.increment_room_coins(
      v_user_id,
      COALESCE(v_reward_coins, 5),
      CASE
        WHEN v_type = 'learning_system' THEN
          'Completed Learning System: ' || COALESCE(v_title, 'practice')
        ELSE
          '完成' || v_type || ': ' || COALESCE(v_title, '')
      END,
      NULL,
      NULL,
      FALSE
    );
    RETURN true;
  END IF;

  v_type := CASE
    WHEN p_assignment_type = 'spaced_repetition' THEN 'srs'
    ELSE p_assignment_type
  END;

  IF v_type IN ('srs', 'study_plan') THEN
    RETURN false;
  END IF;

  IF v_type = 'spelling' THEN
    SELECT p.title, COALESCE(p.reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.practice_assignments a
    JOIN public.spelling_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'memorization' THEN
    SELECT COALESCE(sc.title, 'Untitled'), 5
    INTO v_title, v_reward_coins
    FROM public.memorization_assignments a
    LEFT JOIN public.saved_contents sc ON sc.id = a.content_id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.memorization_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'proofreading' THEN
    SELECT p.title, COALESCE(p.reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.proofreading_practice_assignments a
    JOIN public.proofreading_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.proofreading_practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'reading' THEN
    SELECT p.title, COALESCE(p.reward_coins, 10)
    INTO v_title, v_reward_coins
    FROM public.reading_practice_assignments a
    JOIN public.reading_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.reading_practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'learning_system' THEN
    SELECT title, COALESCE(reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.learning_system_assignments
    WHERE id = p_assignment_id AND user_id = v_user_id;

    UPDATE public.learning_system_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND completed = false;
    v_updated := FOUND;

  ELSIF v_type = 'offline_manual' THEN
    RETURN false;

  ELSE
    RAISE EXCEPTION 'Invalid assignment type: %', p_assignment_type;
  END IF;

  IF v_updated THEN
    PERFORM set_config('app.coin_internal_award', 'assignment', true);
    PERFORM public.increment_room_coins(
      v_user_id,
      COALESCE(v_reward_coins, 5),
      CASE
        WHEN v_type = 'learning_system' THEN
          'Completed Learning System: ' || COALESCE(v_title, 'practice')
        ELSE
          '完成' || v_type || ': ' || COALESCE(v_title, '')
      END,
      NULL,
      NULL,
      FALSE
    );
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.revert_student_record(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_student_record(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.revert_homework_record(UUID, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_homework_record(UUID, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_assignment_complete(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text, UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.revert_student_record(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.revert_student_record(UUID, UUID) FROM anon;

NOTIFY pgrst, 'reload schema';
