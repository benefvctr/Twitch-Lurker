import { describe, it, expect, afterEach } from 'vitest';
import { seedPlayerPrefs } from '../src/main/playerPrefs.js';

function fakeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
afterEach(() => { delete globalThis.localStorage; });

describe('seedPlayerPrefs', () => {
  it('asks for 160p, unmuted', () => {
    globalThis.localStorage = fakeStorage();
    seedPlayerPrefs();
    expect(JSON.parse(localStorage.getItem('video-quality'))).toEqual({ default: '160p30' });
    expect(JSON.parse(localStorage.getItem('video-muted'))).toEqual({ default: false });
  });

  // "Always use highest quality" beats the saved quality and streams 1080p per tab.
  it('turns off "always highest quality"', () => {
    globalThis.localStorage = fakeStorage({ 'video-quality-highest-available': 'true' });
    seedPlayerPrefs();
    expect(localStorage.getItem('video-quality-highest-available')).toBe('false');
  });

  it('survives storage that throws', () => {
    globalThis.localStorage = { setItem() { throw new Error('NS_ERROR_FAILURE'); } };
    expect(() => seedPlayerPrefs()).not.toThrow();
  });
});
