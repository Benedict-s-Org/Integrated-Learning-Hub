import { supabase } from '@/integrations/supabase/client';

export type VoxelTicketPayload = {
  ticket: string;
  wsUrl: string;
  world: string;
  expiresAt: string;
};

export type VoxelTicketErrorStatus = 401 | 403 | 429 | 'network';

export class VoxelTicketError extends Error {
  readonly status: VoxelTicketErrorStatus;
  readonly retryAfter?: number;
  readonly code?: string;

  constructor(
    status: VoxelTicketErrorStatus,
    message: string,
    options?: { retryAfter?: number; code?: string; cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'VoxelTicketError';
    this.status = status;
    this.retryAfter = options?.retryAfter;
    this.code = options?.code;
  }
}

type InvokeFailure = {
  name?: string;
  message?: string;
  context?: Response | { status?: number; headers?: Headers };
};

function asResponse(
  response: Response | undefined,
  error: InvokeFailure | null,
): Response | undefined {
  if (response) return response;
  const ctx = error?.context;
  if (ctx && typeof (ctx as Response).status === 'number') {
    return ctx as Response;
  }
  return undefined;
}

function parseRetryAfter(response: Response | undefined): number | undefined {
  if (!response?.headers?.get) return undefined;
  const raw = response.headers.get('Retry-After');
  if (!raw) return undefined;
  const seconds = Number.parseInt(raw, 10);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

function mapHttpError(status: number, response: Response | undefined): VoxelTicketError {
  if (status === 401) {
    return new VoxelTicketError(401, 'Your session has expired. Please sign in again.', {
      code: 'invalid_session',
    });
  }
  if (status === 403) {
    return new VoxelTicketError(
      403,
      "You don't have access to the Learning Community yet. Ask your teacher.",
      { code: 'no_access' },
    );
  }
  if (status === 429) {
    const retryAfter = parseRetryAfter(response);
    return new VoxelTicketError(429, 'Too many attempts. Please wait and try again.', {
      code: 'rate_limited',
      retryAfter,
    });
  }
  return new VoxelTicketError('network', `Voxel ticket request failed (${status}).`, {
    code: 'http_error',
  });
}

/**
 * Fetch a short-lived voxelize session ticket from Edge Function `voxelize-ticket`.
 * Maps Edge HTTP failures into typed 401 / 403 / 429 / network errors.
 */
export async function fetchVoxelTicket(): Promise<VoxelTicketPayload> {
  let data: VoxelTicketPayload | null = null;
  let error: InvokeFailure | null = null;
  let response: Response | undefined;

  try {
    const result = await supabase.functions.invoke<VoxelTicketPayload>('voxelize-ticket');
    data = result.data;
    error = result.error as InvokeFailure | null;
    response = result.response;
  } catch (cause) {
    throw new VoxelTicketError('network', 'Network error fetching voxel ticket.', { cause });
  }

  if (error) {
    if (error.name === 'FunctionsFetchError') {
      throw new VoxelTicketError('network', 'Network error fetching voxel ticket.', {
        cause: error,
      });
    }

    const res = asResponse(response, error);
    const status = res?.status;
    if (typeof status === 'number') {
      throw mapHttpError(status, res);
    }

    throw new VoxelTicketError('network', error.message || 'Network error fetching voxel ticket.', {
      cause: error,
    });
  }

  if (
    !data ||
    typeof data.ticket !== 'string' ||
    typeof data.wsUrl !== 'string' ||
    typeof data.world !== 'string' ||
    typeof data.expiresAt !== 'string'
  ) {
    throw new VoxelTicketError('network', 'Invalid voxel ticket response.');
  }

  return {
    ticket: data.ticket,
    wsUrl: data.wsUrl,
    world: data.world,
    expiresAt: data.expiresAt,
  };
}

export const voxelTicketService = {
  fetchTicket: fetchVoxelTicket,
};
