import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BrowserController } from '../src/main/BrowserController.js';

const TICK = 30000;
let bc, events;

function fakePage(time) {
  return {
    isClosed: () => false,
    url: () => 'https://www.twitch.tv/chan',
    close: vi.fn(async () => {}),
    evaluate: vi.fn(async () => time())
  };
}
function watch(page) {
  bc.context = { pages: () => [page] };
  bc.tabs.set('chan', page);
  bc.startWatchdog();
}

beforeEach(() => {
  vi.useFakeTimers();
  bc = new BrowserController({ profilePath: 'x', nircmdPath: 'x' });
  events = [];
  bc.on('tab-stalled', ch => events.push(ch));
});
afterEach(() => { bc.stopWatchdog(); vi.useRealTimers(); });

describe('watchdog', () => {
  it('leaves a playing tab alone', async () => {
    let t = 0;
    const page = fakePage(() => (t += 30));
    watch(page);
    await vi.advanceTimersByTimeAsync(TICK * 20);
    expect(events).toEqual([]);
    expect(page.close).not.toHaveBeenCalled();
  });

  it('closes a tab whose video has been frozen for the stall limit', async () => {
    const page = fakePage(() => 343);
    watch(page);
    await vi.advanceTimersByTimeAsync(bc.stallLimitMs - TICK);
    expect(events).toEqual([]);
    await vi.advanceTimersByTimeAsync(TICK * 3);
    expect(events).toEqual(['chan']);
    expect(page.close).toHaveBeenCalled();
    expect(bc.openChannels()).toEqual([]);
  });

  it('forgives a short freeze that recovers', async () => {
    let t = 100;
    const page = fakePage(() => t);
    watch(page);
    await vi.advanceTimersByTimeAsync(bc.stallLimitMs - TICK);
    t = 130;
    await vi.advanceTimersByTimeAsync(bc.stallLimitMs - TICK);
    expect(events).toEqual([]);
  });

  it('closes a tab that lost its player', async () => {
    watch(fakePage(() => null));
    await vi.advanceTimersByTimeAsync(TICK);
    expect(events).toEqual(['chan']);
  });

  it('does not judge a tab that is still opening', async () => {
    const page = fakePage(() => null);
    page._lurkerOpening = true;
    watch(page);
    await vi.advanceTimersByTimeAsync(TICK * 2);
    expect(events).toEqual([]);
  });
});
