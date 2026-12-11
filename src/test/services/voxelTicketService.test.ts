import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => invokeMock(...args),
    },
  },
}));

import {
  fetchVoxelTicket,
  VoxelTicketError,
} from '@/services/voxelTicketService';

describe('voxelTicketService', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('invokes voxelize-ticket and returns ticket payload', async () => {
    invokeMock.mockResolvedValue({
      data: {
        ticket: 'eyJhbGciOiJFZERTQSJ9.ticket',
        wsUrl: 'wss://play.example/vx/ws/',
        world: 'lc-mvp',
        expiresAt: '2026-12-11T00:01:00.000Z',
      },
      error: null,
    });

    const result = await fetchVoxelTicket();

    expect(invokeMock).toHaveBeenCalledWith('voxelize-ticket');
    expect(result).toEqual({
      ticket: 'eyJhbGciOiJFZERTQSJ9.ticket',
      wsUrl: 'wss://play.example/vx/ws/',
      world: 'lc-mvp',
      expiresAt: '2026-12-11T00:01:00.000Z',
    });
  });

  it('maps 401 responses to VoxelTicketError status 401', async () => {
    const response = new Response(JSON.stringify({ error: 'invalid_session' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
    invokeMock.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('Edge Function returned a non-2xx status code'), {
        name: 'FunctionsHttpError',
        context: response,
      }),
      response,
    });

    await expect(fetchVoxelTicket()).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(VoxelTicketError);
      expect(err).toMatchObject({ status: 401 });
      return true;
    });
  });

  it('maps 403 responses to VoxelTicketError status 403', async () => {
    const response = new Response(JSON.stringify({ error: 'no_access' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
    invokeMock.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('Edge Function returned a non-2xx status code'), {
        name: 'FunctionsHttpError',
        context: response,
      }),
      response,
    });

    await expect(fetchVoxelTicket()).rejects.toMatchObject({
      status: 403,
    });
  });

  it('maps 429 responses with Retry-After to status 429 and retryAfter', async () => {
    const response = new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '12',
      },
    });
    invokeMock.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('Edge Function returned a non-2xx status code'), {
        name: 'FunctionsHttpError',
        context: response,
      }),
      response,
    });

    await expect(fetchVoxelTicket()).rejects.toMatchObject({
      status: 429,
      retryAfter: 12,
    });
  });

  it('maps fetch failures to network VoxelTicketError', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('Failed to send a request to the Edge Function'), {
        name: 'FunctionsFetchError',
        context: {},
      }),
      response: undefined,
    });

    await expect(fetchVoxelTicket()).rejects.toMatchObject({
      status: 'network',
    });
  });
});
