import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('supabase client singletons', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('does not emit "Multiple GoTrueClient" warning when primary + maestro + core clients are all imported fresh', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const [{ supabase }, { maestroClient }, { coreClient }] = await Promise.all([
      import('../client'),
      import('../maestro-client'),
      import('../core-client'),
    ]);

    expect(supabase).toBeDefined();
    expect(maestroClient).toBeDefined();
    expect(coreClient).toBeDefined();

    const combined = warnSpy.mock.calls
      .map((args) => args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
      .join('\n');

    expect(combined).not.toMatch(/Multiple GoTrueClient/i);

    warnSpy.mockRestore();
  });

  it('secondary clients are configured in accessToken mode (no GoTrueClient)', async () => {
    const { maestroClient } = await import('../maestro-client');
    const { coreClient } = await import('../core-client');

    // supabase-js throws this exact error on any .auth.* property access when
    // the client was created with an `accessToken` option. Seeing the error
    // is direct proof that each secondary client is NOT running its own
    // GoTrueClient and is instead borrowing the primary client's JWT.
    expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      () => (maestroClient.auth as any).persistSession,
    ).toThrow(/configured with the accessToken option/i);
    expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      () => (coreClient.auth as any).persistSession,
    ).toThrow(/configured with the accessToken option/i);
  });
});
