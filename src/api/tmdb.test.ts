import { describe, it, expect, vi, afterEach } from 'vitest';
import { sanitizeTMDBKey, validateTMDBKey } from './tmdb';

describe('tmdb key helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sanitizes whitespace and disallowed characters from keys', () => {
    expect(sanitizeTMDBKey('  abc_123.def-456 \n')).toBe('abc_123.def-456');
    expect(sanitizeTMDBKey('abc?bad=1&foo')).toBe('abcbad1foo');
  });

  it('validates v3 API keys via query param and v4 Read Access Tokens via Bearer header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const v3Result = await validateTMDBKey('v3apikey123');
    expect(v3Result.valid).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.themoviedb.org/3/authentication?api_key=v3apikey123');

    const v4Token = 'eyJhbGciOiJIUzI1NiJ9.payload.sig';
    const v4Result = await validateTMDBKey(v4Token);
    expect(v4Result.valid).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.themoviedb.org/3/authentication');
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({
      Authorization: `Bearer ${v4Token}`,
    });
  });

  it('returns invalid error on 401 responses without saving', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await validateTMDBKey('bad-key');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Invalid TMDB');
  });
});
