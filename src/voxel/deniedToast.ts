/** Phase 4 §2 `lc:denied` copy + 1s per-code toast dedupe. */

import sharedMessagesJson from '../../shared/voxel/messages.json';

type MessagesFile = {
  schema: number;
  denied: Record<string, string>;
};

const messagesFile = sharedMessagesJson as MessagesFile;

export const DENIED_MESSAGES: Record<string, string> = { ...messagesFile.denied };

export function deniedMessageForCode(code: string, fallback?: string): string {
  return DENIED_MESSAGES[code] ?? fallback ?? 'Protected';
}

export type LcDeniedPayload = {
  type?: string;
  code?: string;
  message?: string;
  pos?: [number, number, number];
  /** Authoritative voxel id at `pos` (for local prediction revert). */
  prev?: number;
};

export class DeniedToastGate {
  private lastShown = new Map<string, number>();

  /** Returns true when a toast for this code should be shown. */
  allow(code: string, nowMs: number, windowMs = 1000): boolean {
    const prev = this.lastShown.get(code);
    if (prev != null && nowMs - prev < windowMs) {
      return false;
    }
    this.lastShown.set(code, nowMs);
    return true;
  }

  reset(): void {
    this.lastShown.clear();
  }
}
