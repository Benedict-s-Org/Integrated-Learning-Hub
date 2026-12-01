import { supabase } from '@/lib/supabase';

export const MULTIPLE_LOGIN_MATCHES = 'MULTIPLE_MATCHES';

export const MULTIPLE_LOGIN_MATCHES_MESSAGE =
  'More than one account uses this name. Please enter your full email address (including the part after @).';

/**
 * Resolve a username / email local-part to a full email via SECURITY DEFINER RPC.
 * - Input with `@` is returned as-is (trimmed, lowercased by the RPC).
 * - Exactly one DB match → full email
 * - Multiple matches → MULTIPLE_MATCHES
 * - No match → null (caller should proceed with generic auth failure)
 */
export async function resolveLoginEmail(
  loginInput: string,
): Promise<{ email: string | null; multipleMatches: boolean; error: Error | null }> {
  const trimmed = loginInput.trim();
  if (!trimmed) {
    return { email: null, multipleMatches: false, error: null };
  }

  // Fast path: already looks like an email — skip RPC round-trip.
  if (trimmed.includes('@')) {
    return { email: trimmed.toLowerCase(), multipleMatches: false, error: null };
  }

  try {
    const { data, error } = await supabase.rpc('resolve_login_email', {
      login_input: trimmed,
    });

    if (error) {
      return { email: null, multipleMatches: false, error: error as Error };
    }

    if (data === MULTIPLE_LOGIN_MATCHES) {
      return { email: null, multipleMatches: true, error: null };
    }

    if (typeof data === 'string' && data.length > 0) {
      return { email: data, multipleMatches: false, error: null };
    }

    // No match: return null so sign-in can fail with a generic message.
    return { email: null, multipleMatches: false, error: null };
  } catch (err) {
    return { email: null, multipleMatches: false, error: err as Error };
  }
}
