-- Hard guard: coins / virtual_coins may only change inside postgres-owned
-- SECURITY DEFINER award/deduct RPCs (or direct SQL as postgres).
-- Blocks login sync, room saves, Edge Function upserts, and client UPDATEs.

CREATE OR REPLACE FUNCTION public.enforce_coin_balance_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND (
       NEW.coins IS DISTINCT FROM OLD.coins
       OR NEW.virtual_coins IS DISTINCT FROM OLD.virtual_coins
     )
     AND current_user IS DISTINCT FROM 'postgres'
  THEN
    RAISE EXCEPTION
      'Coin balances are immutable outside award/deduct RPCs (attempted by %, user_id=%)',
      current_user,
      OLD.user_id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_room_data_protect_coins ON public.user_room_data;

CREATE TRIGGER trg_user_room_data_protect_coins
  BEFORE UPDATE ON public.user_room_data
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_coin_balance_guard();

COMMENT ON FUNCTION public.enforce_coin_balance_guard() IS
  'Rejects non-RPC rewrites of user_room_data.coins / virtual_coins. '
  'Legitimate mutations must run as SECURITY DEFINER owned by postgres '
  '(increment_room_coins, revert_*, transfer_*, archive_class, etc.).';
