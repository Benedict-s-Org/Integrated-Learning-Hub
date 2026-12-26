-- P5 weekly toilet settlement.
-- Credits remaining allowance once per pupil per settled school week.
-- Keeps Sunday 00:00 Hong Kong cron, the existing holiday formula, and P4 toilet rules.
-- Does not implement retrospective holiday correction.

CREATE OR REPLACE FUNCTION public.coin_settled_school_week_start(
  p_at TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS DATE
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXTRACT(ISODOW FROM (p_at AT TIME ZONE 'Asia/Hong_Kong')) >= 6
      THEN (date_trunc('week', (p_at AT TIME ZONE 'Asia/Hong_Kong')))::date
    ELSE ((date_trunc('week', (p_at AT TIME ZONE 'Asia/Hong_Kong')))::date - 7)
  END;
$$;

CREATE OR REPLACE FUNCTION public.coin_weekly_holiday_count(
  p_week_start DATE
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_holiday_mode TEXT;
  v_manual_holidays JSONB;
  v_holiday_count INTEGER := 0;
  v_fri_date DATE := p_week_start + 4;
BEGIN
  SELECT value INTO v_holiday_mode FROM public.system_config WHERE key = 'holiday_mode';
  SELECT COALESCE(value::jsonb, '[]'::jsonb) INTO v_manual_holidays FROM public.system_config WHERE key = 'manual_holiday_dates';

  IF v_holiday_mode = 'true' THEN
    RETURN 5;
  END IF;

  SELECT COUNT(*) INTO v_holiday_count
  FROM generate_series(p_week_start, v_fri_date, '1 day'::interval) AS d
  WHERE v_manual_holidays ? d::date::text;

  RETURN COALESCE(v_holiday_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.coin_weekly_holiday_count(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) TO postgres;
GRANT EXECUTE ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.coin_weekly_holiday_count(DATE) TO postgres;
GRANT EXECUTE ON FUNCTION public.coin_weekly_holiday_count(DATE) TO service_role;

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
  v_toilet_before INTEGER;
  v_toilet_after INTEGER;
  v_toilet_amount INTEGER;
  v_journal_requested INTEGER;
  v_journal_amount INTEGER;
  v_is_lesson_toilet BOOLEAN := FALSE;
  v_week_start DATE;
  v_holiday_count INTEGER;
  v_weekly_key TEXT;
  v_allowance INTEGER;
  v_credit INTEGER;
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

  IF p_operation_class = 'weekly_bonus' THEN
    v_week_start := public.coin_settled_school_week_start(clock_timestamp());
    v_weekly_key := 'weekly_bonus:' || to_char(v_week_start, 'YYYY-MM-DD') || ':' || p_student_id::text;
    SELECT * INTO v_existing
    FROM public.coin_transactions
    WHERE idempotency_key = v_weekly_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'replayed', TRUE,
        'operation_id', v_existing.operation_id,
        'applied_amount', v_existing.applied_amount,
        'balance_after', v_existing.balance_after
      );
    END IF;
  ELSIF p_idempotency_key IS NOT NULL AND p_operation_class IS DISTINCT FROM 'reversal' THEN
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

    SELECT operation_id, applied_amount, operation_class, requested_amount, amount
    INTO v_original_operation_id, v_original_applied, v_original_class, v_journal_requested, v_journal_amount
    FROM public.coin_transactions
    WHERE student_record_id = p_record_id
      AND COALESCE(operation_class, '') <> 'reversal'
    ORDER BY created_at DESC
    LIMIT 1;

    v_original_virtual := COALESCE(v_record.is_virtual, FALSE);
    IF v_original_virtual THEN
      v_original_applied := COALESCE(v_record.coin_amount, 0);
    ELSE
      v_original_applied := COALESCE(v_original_applied, v_record.coin_amount, 0);
    END IF;

    v_is_lesson_toilet := COALESCE(v_record.message, '') NOT LIKE '%Recess%'
      AND (
        v_original_class = 'toilet_allowance'
        OR COALESCE(v_record.message, '') LIKE 'Toilet/Break (剩餘:%'
        OR COALESCE(v_record.message, '') = 'Toilet/Break'
        OR (
          COALESCE(v_record.message, '') LIKE 'Toilet/Break%'
          AND COALESCE(v_record.coin_amount, 0) <> 0
        )
      );

    IF v_is_lesson_toilet THEN
      v_allowance_restore := GREATEST(
        ABS(COALESCE(v_journal_requested, 0)),
        ABS(COALESCE(v_record.requested_amount, 0)),
        ABS(COALESCE(v_record.coin_amount, 0)),
        ABS(COALESCE(v_journal_amount, 0))
      );
      IF v_allowance_restore = 0 THEN
        v_allowance_restore := 20;
      END IF;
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


  IF p_operation_class = 'toilet_allowance' THEN
    v_toilet_amount := ABS(COALESCE(p_requested_amount, 20));
    IF v_toilet_amount <= 0 THEN
      RAISE EXCEPTION 'Toilet allowance amount is required';
    END IF;

    v_toilet_before := COALESCE(v_room.toilet_coins, 100);
    IF v_toilet_before < v_toilet_amount THEN
      RAISE EXCEPTION 'Insufficient toilet allowance';
    END IF;

    IF v_room.last_lesson_toilet_at IS NOT NULL
       AND v_room.last_lesson_toilet_at > (clock_timestamp() - INTERVAL '180 seconds') THEN
      RAISE EXCEPTION 'Toilet/Break cooldown active';
    END IF;

    v_toilet_after := v_toilet_before - v_toilet_amount;
    UPDATE public.user_room_data
    SET toilet_coins = v_toilet_after,
        last_lesson_toilet_at = clock_timestamp(),
        updated_at = NOW()
    WHERE user_id = p_student_id;

    INSERT INTO public.student_records (
      student_id, type, message, coin_amount, created_by, is_virtual, operation_id, requested_amount
    ) VALUES (
      p_student_id,
      'neutral',
      'Toilet/Break (剩餘: ' || v_toilet_after || ')',
      0,
      p_actor_id,
      FALSE,
      v_operation_id,
      -v_toilet_amount
    ) RETURNING id INTO v_new_record_id;

    INSERT INTO public.coin_transactions (
      user_id, amount, reason, created_by, batch_id,
      operation_id, idempotency_key, operation_class,
      requested_amount, applied_amount, balance_before, balance_after,
      student_record_id
    ) VALUES (
      p_student_id,
      0,
      'Toilet/Break',
      p_actor_id,
      p_batch_id,
      v_operation_id,
      p_idempotency_key,
      'toilet_allowance',
      -v_toilet_amount,
      0,
      v_balance_before,
      v_balance_before,
      v_new_record_id
    );

    IF p_actor_id IS NOT NULL THEN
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
        p_actor_id, v_actor_role, v_audit_class, 'Toilet/Break'
      );
    END IF;

    RETURN jsonb_build_object(
      'replayed', FALSE,
      'operation_id', v_operation_id,
      'applied_amount', 0,
      'requested_amount', -v_toilet_amount,
      'balance_before', v_balance_before,
      'balance_after', v_balance_before,
      'toilet_before', v_toilet_before,
      'toilet_after', v_toilet_after,
      'student_record_id', v_new_record_id
    );
  END IF;

  IF p_operation_class = 'weekly_bonus' THEN
    v_week_start := public.coin_settled_school_week_start(clock_timestamp());
    v_holiday_count := public.coin_weekly_holiday_count(v_week_start);
    v_weekly_key := 'weekly_bonus:' || to_char(v_week_start, 'YYYY-MM-DD') || ':' || p_student_id::text;
    v_allowance := COALESCE(v_room.toilet_coins, 100);
    v_credit := GREATEST(0, v_allowance - (v_holiday_count * 20));
    v_balance_after := v_balance_before + v_credit;

    UPDATE public.user_room_data
    SET coins = v_balance_after,
        toilet_coins = 100,
        updated_at = NOW()
    WHERE user_id = p_student_id;

    IF v_credit > 0 THEN
      INSERT INTO public.student_records (
        student_id, type, message, coin_amount, created_by, is_virtual, operation_id, requested_amount
      ) VALUES (
        p_student_id,
        'positive',
        'Weekly Toilet/Break Bonus (+' || v_credit || ')',
        v_credit,
        p_actor_id,
        FALSE,
        v_operation_id,
        v_credit
      ) RETURNING id INTO v_new_record_id;
    END IF;

    INSERT INTO public.coin_transactions (
      user_id, amount, reason, created_by, batch_id,
      operation_id, idempotency_key, operation_class,
      requested_amount, applied_amount, balance_before, balance_after,
      student_record_id, week_start, allowance_at_settlement, holiday_count_used, credited_amount
    ) VALUES (
      p_student_id,
      v_credit,
      'Weekly Toilet/Break Transfer',
      p_actor_id,
      p_batch_id,
      v_operation_id,
      v_weekly_key,
      'weekly_bonus',
      v_credit,
      v_credit,
      v_balance_before,
      v_balance_after,
      v_new_record_id,
      v_week_start,
      v_allowance,
      v_holiday_count,
      v_credit
    );

    RETURN jsonb_build_object(
      'replayed', FALSE,
      'operation_id', v_operation_id,
      'applied_amount', v_credit,
      'requested_amount', v_credit,
      'balance_before', v_balance_before,
      'balance_after', v_balance_after,
      'week_start', v_week_start,
      'allowance_at_settlement', v_allowance,
      'holiday_count_used', v_holiday_count,
      'credited_amount', v_credit,
      'student_record_id', v_new_record_id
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
    IF p_operation_class = 'weekly_bonus' THEN
      v_week_start := public.coin_settled_school_week_start(clock_timestamp());
      v_weekly_key := 'weekly_bonus:' || to_char(v_week_start, 'YYYY-MM-DD') || ':' || p_student_id::text;
      SELECT * INTO v_existing
      FROM public.coin_transactions
      WHERE idempotency_key = v_weekly_key;
      IF FOUND THEN
        RETURN jsonb_build_object(
          'replayed', TRUE,
          'operation_id', v_existing.operation_id,
          'applied_amount', v_existing.applied_amount,
          'balance_after', v_existing.balance_after
        );
      END IF;
    ELSIF p_idempotency_key IS NOT NULL THEN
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
    RAISE;
END;
$$;


REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO postgres;
GRANT EXECUTE ON FUNCTION public.apply_coin_operation(UUID, TEXT, INTEGER, TEXT, UUID, UUID, TEXT, UUID, BOOLEAN, TEXT, UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.transfer_toilet_coins_weekly()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r RECORD;
  v_batch_id UUID := gen_random_uuid();
  v_week_start DATE := public.coin_settled_school_week_start(clock_timestamp());
BEGIN
  FOR r IN
    SELECT user_id
    FROM public.user_room_data
  LOOP
    PERFORM public.apply_coin_operation(
      r.user_id,
      'weekly_bonus',
      0,
      'Weekly Toilet/Break Bonus',
      NULL,
      gen_random_uuid(),
      'weekly_bonus:' || to_char(v_week_start, 'YYYY-MM-DD') || ':' || r.user_id::text,
      v_batch_id,
      TRUE,
      'reward',
      NULL,
      NULL
    );
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM anon;
REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() TO postgres;
GRANT EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() TO service_role;

NOTIFY pgrst, 'reload schema';
