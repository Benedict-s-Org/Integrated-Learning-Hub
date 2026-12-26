import { supabase } from '@/integrations/supabase/client';
import { getHKTodayString } from '@/utils/dateUtils';

interface AwardResult {
    success: boolean;
    error?: any;
    virtualAwarded?: boolean;
}

/**
 * Centrally managed service for awarding coins and logging events.
 */
export const coinService = {
    // Track the last batch ID per session for Undo
    _lastBatchId: null as string | null,

    /**
     * Award coins to a student and log the record.
     * Handles positive rewards, negative consequences, and 'Answering Questions' virtual logic.
     */
    async awardCoins(params: {
        userId: string;
        amount: number;
        reason: string;
        type: 'reward' | 'consequence' | 'neutral';
        adminId?: string;
        batchId?: string;
        skipDailyCount?: boolean;
    }): Promise<AwardResult> {
        const { userId, amount, reason, type, adminId, batchId, skipDailyCount } = params;

        if (!userId) {
            return { success: false, error: 'User ID is required' };
        }

        // If a batchId is provided, track it as the most recent action
        if (batchId) {
            this._lastBatchId = batchId;
        }

        // Pass catalog/button kind so amount === 0 does not fall through to RPC's
        // amount-only inference (which previously forced negative).
        const kind: 'reward' | 'consequence' | 'neutral' =
            type === 'reward' || type === 'consequence' || type === 'neutral'
                ? type
                : amount < 0
                    ? 'consequence'
                    : amount > 0
                        ? 'reward'
                        : 'neutral';

        try {
            // Updated to only call RPC as the RPC now handles student_records logging
            const { error: rpcError } = await supabase.rpc('increment_room_coins' as any, {
                target_user_id: userId,
                amount: amount,
                log_reason: reason,
                log_admin_id: adminId,
                p_batch_id: batchId,
                p_skip_daily_count: skipDailyCount,
                p_kind: kind,
                p_operation_id: crypto.randomUUID()
            });

            if (rpcError) {
                console.error('RPC Error awarding coins:', {
                    error: rpcError,
                    params: { userId, amount, reason, type: kind, adminId, batchId, skipDailyCount }
                });
                return { success: false, error: rpcError };
            }

            return { success: true };
        } catch (err) {
            console.error('Unexpected error in awardCoins:', err);
            return { success: false, error: err };
        }
    },

    /**
     * Revert a specific student record by ID.
     */
    async revertRecord(recordId: string): Promise<AwardResult> {
        try {
            const { error } = await supabase.rpc('revert_student_record' as any, {
                p_record_id: recordId,
                p_operation_id: crypto.randomUUID()
            });

            if (error) throw error;
            return { success: true };
        } catch (err) {
            console.error('Failed to revert student record:', err);
            return { success: false, error: err };
        }
    },

    /**
     * Revert multiple student records in bulk.
     */
    async bulkRevertRecords(recordIds: string[]): Promise<AwardResult> {
        try {
            // Process them sequentially to ensure balances are updated correctly
            // Alternatively, we could create a bulk RPC if performance is an issue
            for (const id of recordIds) {
                const { error } = await supabase.rpc('revert_student_record' as any, {
                    p_record_id: id,
                    p_operation_id: crypto.randomUUID()
                });
                if (error) throw error;
            }
            return { success: true };
        } catch (err) {
            console.error('Failed to bulk revert student records:', err);
            return { success: false, error: err };
        }
    },

    /**
     * Cleanup old reverted records (30-day retention).
     */
    async cleanupOldRecords(): Promise<void> {
        try {
            await supabase.rpc('cleanup_old_reverted_records' as any);
        } catch (err) {
            console.error('Failed to cleanup old records:', err);
        }
    },

    /**
     * Revert the most recent batch of transactions.
     */
    async revertLastAction(): Promise<AwardResult> {
        let batchToRevert = this._lastBatchId;

        // If memory is empty (e.g. after refresh), try to fetch the latest batch from DB
        if (!batchToRevert) {
            try {
                const { data } = await supabase
                    .from('coin_transactions' as any)
                    .select('batch_id')
                    .not('batch_id', 'is', null)
                    .order('created_at', { ascending: false })
                    .limit(1);

                if (data && (data as any[]).length > 0) {
                    batchToRevert = (data as any[])[0].batch_id;
                }
            } catch (err) {
                console.error('Failed to fetch latest batch_id from DB:', err);
            }
        }

        if (!batchToRevert) {
            return { success: false, error: { message: 'No action to undo or no recent transactions found.' } };
        }

        try {
            const { error } = await supabase.rpc('revert_coin_batch' as any, {
                p_batch_id: batchToRevert
            });

            if (error) throw error;

            // Clear the last batch ID after successful revert
            this._lastBatchId = null;
            return { success: true };
        } catch (err) {
            console.error('Failed to revert coin batch:', err);
            return { success: false, error: err };
        }
    },

    /**
     * Specialized logic for 'Answering Questions' (+10 coins).
     * Handles the 3-time daily limit for real coins vs virtual coins.
     */
    async awardAnsweringQuestion(userId: string): Promise<AwardResult> {
        try {
            // 1. Check daily count
            const today = getHKTodayString();
            const { data: roomData } = await supabase
                .from('user_room_data' as any)
                .select('daily_counts')
                .eq('user_id', userId)
                .maybeSingle();

            const dailyCounts = (roomData as any)?.daily_counts;
            const currentRealCount = (dailyCounts?.date === today) ? (dailyCounts?.real_earned_count || 0) : 0;

            if (currentRealCount >= 3) {
                return this.awardCoins({
                    userId,
                    amount: 10,
                    reason: '回答問題',
                    type: 'reward'
                });
            }

            return this.awardCoins({
                userId,
                amount: 10,
                reason: '回答問題',
                type: 'reward'
            });
        } catch (err) {
            return { success: false, error: err };
        }
    },

    /**
     * Deduct 20 toilet coins from the user's specific toilet_coins balance.
     * Logs the transaction and student record.
     */
    async deductToiletCoins(userId: string): Promise<AwardResult> {
        try {
            const { error: rpcError } = await supabase.rpc('deduct_toilet_coins' as any, {
                p_user_id: userId,
                p_amount: 20,
                p_operation_id: crypto.randomUUID()
            });

            if (rpcError) {
                console.error('RPC Error deducting toilet coins:', { error: rpcError, userId });
                return { success: false, error: rpcError };
            }

            return { success: true };
        } catch (err) {
            console.error('Unexpected error in deductToiletCoins:', err);
            return { success: false, error: err };
        }
    }
};
