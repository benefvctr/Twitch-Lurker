import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Coordinator } from '../src/main/Coordinator.js';

let dir, c, open;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coordinator-test-'));
  c = new Coordinator({ configPath: path.join(dir, 'config.json') });
  open = ['keep', 'drop'];
  c.browser = {
    openChannels: () => [...open],
    setWatchedChannels: vi.fn(),
    closeChannel: vi.fn(async ch => { open = open.filter(o => o !== ch); })
  };
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('Coordinator.setChannels', () => {
  it('closes the stream of a removed channel and leaves the others open', async () => {
    await c.setChannels(['Keep']);
    expect(c.browser.closeChannel.mock.calls).toEqual([['drop']]);
    expect(open).toEqual(['keep']);
  });

  it('closes nothing when channels are only added or reordered', async () => {
    await c.setChannels(['new', 'DROP', 'Keep']);
    expect(c.browser.closeChannel).not.toHaveBeenCalled();
  });

  it('works while stopped', async () => {
    c.browser = null;
    await c.setChannels(['keep']);
    expect(c.configStore.read().channels).toEqual(['keep']);
  });
});
