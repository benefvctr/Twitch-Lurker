import { describe, it, expect, afterEach } from 'vitest';
import { AudioMuter } from '../src/main/AudioMuter.js';

const NIRCMD = process.execPath; // any file that exists; execFn is faked
let muter;
afterEach(() => muter?.stop());

function make(calls, failFor = []) {
  return new AudioMuter({
    nircmdPath: NIRCMD,
    execFn: (_exe, args, cb) => { calls.push(args); cb(failFor.includes(args[1]) ? new Error('gone') : null); }
  });
}

describe('AudioMuter', () => {
  // Firefox on Windows is a launcher process plus the real browser process. Only
  // the browser owns the audio session, so muting just one of them can miss it.
  it('mutes every lurker process, not just the first', async () => {
    const calls = [];
    muter = make(calls);
    await muter.start([111, 222]);
    expect(calls).toEqual([['muteappvolume', '/111', '1'], ['muteappvolume', '/222', '1']]);
  });

  it('still mutes the rest when one process fails', async () => {
    const calls = [];
    muter = make(calls, ['/111']);
    await muter.start([111, 222]).catch(() => {});
    expect(calls.map(c => c[1])).toEqual(['/111', '/222']);
  });
});
