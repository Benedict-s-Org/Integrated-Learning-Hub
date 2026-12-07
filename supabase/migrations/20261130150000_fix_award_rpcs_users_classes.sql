-- =============================================================================
-- Fix Class Dashboard award / homework RPCs after users.class → users.classes[]
-- Missed dependents: increment_room_coins audit class_id, upsert_morning_duty_log,
-- morning_duty_logs insert trigger, update_student_group_settings.
-- Definition-only (CREATE OR REPLACE); no data mutation.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) increment_room_coins — audit_logs.class_id from classes[1]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.increment_room_coins(
    target_user_id UUID,
    amount INTEGER,
    log_reason TEXT DEFAULT 'Gift',
    log_admin_id UUID DEFAULT auth.uid(),
    p_batch_id UUID DEFAULT NULL,
    p_skip_daily_count BOOLEAN DEFAULT FALSE,
    p_kind TEXT DEFAULT NULL
)
RETURNS VOID AS $$
DECLARE
    today_date_str TEXT;
    status_date DATE;
    current_counts JSONB;
    daily_real_count INTEGER;
    daily_real_amount INTEGER;
    is_answering_question BOOLEAN;
    current_morning_status TEXT;
    current_morning_date DATE;
    new_morning_status TEXT;
    is_virtual BOOLEAN := FALSE;
    final_amount INTEGER;
    display_amount_str TEXT;
    v_new_record_id UUID;
    v_actor_role TEXT;
    v_record_type TEXT;
    v_kind TEXT;
    v_audit_class TEXT;
BEGIN
    today_date_str := to_char(now() AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD');
    status_date := (now() AT TIME ZONE 'Asia/Hong_Kong')::DATE;
    is_answering_question := log_reason LIKE '%回答問題%';
    final_amount := amount;
    v_kind := lower(coalesce(p_kind, ''));

    display_amount_str := CASE
        WHEN amount > 0 THEN '+' || amount::TEXT
        WHEN amount < 0 THEN amount::TEXT
        ELSE '0'
    END;

    -- Prefer explicit catalog kind; otherwise infer from amount.
    -- amount = 0 with no kind defaults to consequence (negative).
    v_record_type := CASE
        WHEN v_kind = 'consequence' THEN 'negative'
        WHEN v_kind = 'reward' THEN 'positive'
        WHEN amount < 0 THEN 'negative'
        WHEN amount > 0 THEN 'positive'
        ELSE 'negative'
    END;

    v_actor_role := CASE WHEN public.is_admin(log_admin_id) THEN 'admin' ELSE 'class_staff' END;

    SELECT NULLIF(btrim(classes[1]), '')
    INTO v_audit_class
    FROM public.users
    WHERE id = target_user_id;

    INSERT INTO public.user_room_data (user_id, coins, virtual_coins, daily_counts, morning_status, last_morning_update)
    VALUES (target_user_id, 0, 0, '{}'::jsonb, 'todo', status_date - INTERVAL '1 day')
    ON CONFLICT (user_id) DO NOTHING;

    SELECT daily_counts, morning_status, last_morning_update
    INTO current_counts, current_morning_status, current_morning_date
    FROM public.user_room_data
    WHERE user_id = target_user_id;

    IF current_morning_date < status_date THEN
        new_morning_status := 'todo';
    ELSE
        new_morning_status := current_morning_status;
    END IF;

    IF log_reason = '完成班務（交齊功課）' THEN
        new_morning_status := 'completed';
    ELSIF log_reason = '完成班務（欠功課）' OR log_reason LIKE '功課:%' THEN
        new_morning_status := 'review';
    ELSIF log_reason = '完成班務（寫手冊）' THEN
        new_morning_status := 'completed';
    ELSIF log_reason LIKE '%缺席%' OR log_reason ILIKE '%absent%' THEN
        new_morning_status := 'absent';
    END IF;

    IF (current_counts->>'date') = today_date_str THEN
        daily_real_count := COALESCE((current_counts->>'real_earned_count')::INTEGER, (current_counts->>'count')::INTEGER, 0);
        daily_real_amount := COALESCE((current_counts->>'real_earned_amount')::INTEGER, (current_counts->>'real_earned')::INTEGER, 0);
    ELSE
        daily_real_count := 0;
        daily_real_amount := 0;
    END IF;

    IF NOT p_skip_daily_count THEN
        IF amount > 0 THEN
            IF is_answering_question THEN
                IF daily_real_count < 3 THEN
                    daily_real_count := daily_real_count + 1;
                    daily_real_amount := daily_real_amount + amount;
                ELSE
                    is_virtual := TRUE;
                END IF;
            ELSE
                daily_real_amount := daily_real_amount + amount;
            END IF;
        ELSIF amount < 0 THEN
            daily_real_amount := GREATEST(0, daily_real_amount + amount);
            IF is_answering_question THEN
                daily_real_count := GREATEST(0, daily_real_count - 1);
            END IF;
        END IF;
    END IF;

    IF is_virtual THEN
        UPDATE public.user_room_data
        SET virtual_coins = COALESCE(virtual_coins, 0) + final_amount,
            daily_counts = jsonb_build_object(
                'date', today_date_str,
                'real_earned_count', daily_real_count,
                'real_earned_amount', daily_real_amount
            ),
            morning_status = new_morning_status,
            last_morning_update = status_date,
            updated_at = NOW()
        WHERE user_id = target_user_id;
    ELSE
        UPDATE public.user_room_data
        SET coins = COALESCE(coins, 0) + final_amount,
            daily_counts = jsonb_build_object(
                'date', today_date_str,
                'real_earned_count', daily_real_count,
                'real_earned_amount', daily_real_amount
            ),
            morning_status = new_morning_status,
            last_morning_update = status_date,
            updated_at = NOW()
        WHERE user_id = target_user_id;
    END IF;

    INSERT INTO public.coin_transactions (user_id, amount, reason, created_by, batch_id)
    VALUES (
        target_user_id,
        final_amount,
        CASE WHEN is_virtual THEN log_reason || ' (Virtual)' ELSE log_reason END,
        log_admin_id,
        p_batch_id
    );

    INSERT INTO public.student_records (student_id, type, message, coin_amount, created_by, is_virtual)
    VALUES (
        target_user_id,
        v_record_type,
        log_reason || ' (' || display_amount_str || ')',
        final_amount,
        log_admin_id,
        is_virtual
    ) RETURNING id INTO v_new_record_id;

    INSERT INTO public.audit_logs (
        entity_table, entity_id, action,
        old_data, new_data,
        actor_user_id, actor_role, class_id, reason
    ) VALUES (
        'student_records', v_new_record_id, 'create',
        NULL, row_to_json((SELECT r FROM public.student_records r WHERE id = v_new_record_id)),
        log_admin_id, v_actor_role, v_audit_class, 'Class Dashboard Award'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_room_coins(UUID, integer, text, UUID, UUID, boolean, text) TO service_role;

-- -----------------------------------------------------------------------------
-- 2) upsert_morning_duty_log — resolve class from classes[] / existing log
-- -----------------------------------------------------------------------------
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
BEGIN
    SELECT COALESCE(classes, '{}'::text[])
    INTO v_classes
    FROM public.users
    WHERE id = p_student_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;

    -- Prefer existing duty-log class for the day (already scoped to a class roster).
    SELECT mdl.class
    INTO v_class
    FROM public.morning_duty_logs mdl
    WHERE mdl.student_id = p_student_id
      AND mdl.log_date = p_log_date;

    -- Else prefer a class the actor is authorized to manage.
    IF v_class IS NULL OR btrim(v_class) = '' THEN
        SELECT c
        INTO v_class
        FROM unnest(v_classes) AS c
        WHERE public.is_admin(v_actor_id)
           OR public.is_authorized_for_class(v_actor_id, c)
        ORDER BY c
        LIMIT 1;
    END IF;

    -- Fallback: first membership.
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

    SELECT coins_awarded, handbook_written
    INTO   v_current_awarded, v_current_handbook
    FROM   public.morning_duty_logs
    WHERE  student_id = p_student_id AND log_date = p_log_date;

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

-- -----------------------------------------------------------------------------
-- 3) trg_morning_duty_logs_before_insert — fill class from classes[1]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_morning_duty_logs_before_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.class IS NULL OR btrim(NEW.class) = '' THEN
        SELECT NULLIF(btrim(classes[1]), '')
        INTO NEW.class
        FROM public.users
        WHERE id = NEW.student_id;
    END IF;
    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4) update_student_group_settings — authorize via classes[]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_student_group_settings(
    p_student_id uuid,
    p_group_no integer,
    p_is_group_leader boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_classes text[];
    v_class text;
    v_actor_id uuid := auth.uid();
BEGIN
    SELECT COALESCE(classes, '{}'::text[])
    INTO v_classes
    FROM public.users
    WHERE id = p_student_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student not found';
    END IF;

    SELECT c
    INTO v_class
    FROM unnest(v_classes) AS c
    WHERE public.is_admin(v_actor_id)
       OR public.is_authorized_for_class(v_actor_id, c)
    ORDER BY c
    LIMIT 1;

    IF v_class IS NULL THEN
        v_class := NULLIF(btrim(v_classes[1]), '');
    END IF;

    IF NOT public.is_admin(v_actor_id)
       AND NOT public.is_authorized_for_class(v_actor_id, COALESCE(v_class, ''))
       AND NOT public.user_classes_overlap_managed(v_classes, v_actor_id) THEN
        RAISE EXCEPTION 'Not authorized to manage student group settings for class %', COALESCE(v_class, '(none)');
    END IF;

    UPDATE public.users
    SET group_no = p_group_no,
        is_group_leader = p_is_group_leader,
        updated_at = now()
    WHERE id = p_student_id;
END;
$$;
