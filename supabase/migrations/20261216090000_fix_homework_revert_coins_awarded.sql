-- Fix homework overwrite losing coins:
-- revert_homework_record deleted student_records / coin_transactions but left
-- morning_duty_logs.coins_awarded unchanged. upsert_morning_duty_log then
-- computed delta = target - coins_awarded = 0 and skipped re-award.
--
-- Also harden upsert_morning_duty_log to treat a desynced coins_awarded claim
-- (no matching homework student_records today) as 0 so the next submit heals itself.
-- Fix HK "today" lower bound so early-morning HK records are included.

CREATE OR REPLACE FUNCTION public.revert_homework_record(
    p_student_id UUID,
    p_new_reason TEXT DEFAULT 'all'
)
RETURNS VOID AS $$
DECLARE
    today_date_str TEXT;
    today_date DATE;
    today_start TIMESTAMPTZ;
    record_row RECORD;
    v_total_coins_to_revert INTEGER := 0;
    v_remaining_awarded INTEGER := 0;
BEGIN
    today_date := (now() AT TIME ZONE 'Asia/Hong_Kong')::DATE;
    today_date_str := to_char(today_date, 'YYYY-MM-DD');
    -- Midnight Asia/Hong_Kong as timestamptz (not session/UTC midnight).
    today_start := (today_date::timestamp AT TIME ZONE 'Asia/Hong_Kong');

    FOR record_row IN
        SELECT id, coin_amount, message
        FROM public.student_records
        WHERE student_id = p_student_id
          AND (
              (p_new_reason = 'all' OR p_new_reason = '完成班務（交齊功課）') AND (
                  message LIKE '完成班務（交齊功課）%'
                  OR message LIKE '完成班務（欠功課）%'
                  OR message LIKE '完成班務（寫手冊）%'
                  OR message LIKE '功課:%'
              )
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
          AND created_at >= today_start
    LOOP
        v_total_coins_to_revert := v_total_coins_to_revert + COALESCE(record_row.coin_amount, 0);

        DELETE FROM public.coin_transactions
        WHERE user_id = p_student_id
          AND (reason = record_row.message OR reason = regexp_replace(record_row.message, ' \([+-]\d+\)$', ''))
          AND amount = record_row.coin_amount
          AND created_at >= today_start;

        DELETE FROM public.student_records WHERE id = record_row.id;
    END LOOP;

    IF v_total_coins_to_revert != 0 THEN
        UPDATE public.user_room_data
        SET daily_counts = CASE
                WHEN (daily_counts->>'date') = today_date_str THEN
                    jsonb_set(
                        daily_counts,
                        '{real_earned_amount}',
                        to_jsonb(
                            GREATEST(
                                0,
                                COALESCE((daily_counts->>'real_earned_amount')::INTEGER, 0) - v_total_coins_to_revert
                            )
                        )
                    )
                ELSE daily_counts
            END,
            updated_at = NOW()
        WHERE user_id = p_student_id;
    END IF;

    -- Keep duty-log coin claim in sync with remaining homework awards for today.
    SELECT COALESCE(SUM(coin_amount), 0)
    INTO v_remaining_awarded
    FROM public.student_records
    WHERE student_id = p_student_id
      AND created_at >= today_start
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
      AND log_date = today_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop legacy 1-arg overload so all callers use the selective signature above.
DROP FUNCTION IF EXISTS public.revert_homework_record(uuid);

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

    SELECT coins_awarded, handbook_written
    INTO   v_current_awarded, v_current_handbook
    FROM   public.morning_duty_logs
    WHERE  student_id = p_student_id AND log_date = p_log_date;

    -- If the duty log claims coins were awarded but no homework student_record
    -- exists for the day, the claim is stale (typically after a bad overwrite).
    v_day_start := (p_log_date::timestamp AT TIME ZONE 'Asia/Hong_Kong');
    IF COALESCE(v_current_awarded, 0) > 0 THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.student_records sr
            WHERE sr.student_id = p_student_id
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

GRANT EXECUTE ON FUNCTION public.revert_homework_record(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_morning_duty_log(date, uuid, text, text, text, text, boolean, boolean, timestamptz, text, jsonb, text) TO authenticated;
