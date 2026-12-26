-- P2 additive coin schema.
-- Adds journal, Progress Log, cooldown, and holiday-start fields only.
-- Does not rewrite balances, replace functions, change grants, or backfill legacy rows.
-- Legacy journal and Progress Log rows keep null operation fields.

ALTER TABLE public.coin_transactions
  ADD COLUMN IF NOT EXISTS operation_id UUID,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS operation_class TEXT,
  ADD COLUMN IF NOT EXISTS requested_amount INTEGER,
  ADD COLUMN IF NOT EXISTS applied_amount INTEGER,
  ADD COLUMN IF NOT EXISTS balance_before INTEGER,
  ADD COLUMN IF NOT EXISTS balance_after INTEGER,
  ADD COLUMN IF NOT EXISTS student_record_id UUID,
  ADD COLUMN IF NOT EXISTS reverses_operation_id UUID,
  ADD COLUMN IF NOT EXISTS week_start DATE,
  ADD COLUMN IF NOT EXISTS allowance_at_settlement INTEGER,
  ADD COLUMN IF NOT EXISTS holiday_count_used INTEGER,
  ADD COLUMN IF NOT EXISTS credited_amount INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'coin_transactions_student_record_id_fkey'
  ) THEN
    ALTER TABLE public.coin_transactions
      ADD CONSTRAINT coin_transactions_student_record_id_fkey
      FOREIGN KEY (student_record_id)
      REFERENCES public.student_records(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS coin_transactions_operation_id_uidx
  ON public.coin_transactions (operation_id)
  WHERE operation_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS coin_transactions_idempotency_key_uidx
  ON public.coin_transactions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.student_records
  ADD COLUMN IF NOT EXISTS operation_id UUID,
  ADD COLUMN IF NOT EXISTS requested_amount INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS student_records_operation_id_uidx
  ON public.student_records (operation_id)
  WHERE operation_id IS NOT NULL;

ALTER TABLE public.user_room_data
  ADD COLUMN IF NOT EXISTS last_lesson_toilet_at TIMESTAMPTZ;

INSERT INTO public.system_config (key, value)
VALUES ('holiday_start_date', '')
ON CONFLICT (key) DO NOTHING;
