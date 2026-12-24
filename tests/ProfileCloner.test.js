import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ProfileCloner } from '../src/main/ProfileCloner.js';

let root, src, dest;

function put(rel, text = 'x') {
  const p = path.join(src, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cloner-test-'));
  src = path.join(root, 'src');
  dest = path.join(root, 'dest');
  put('prefs.js');
  put('cookies.sqlite');
  put('extensions/claimer.xpi');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('ProfileCloner', () => {
  it('copies the login cookies and extensions', async () => {
    await new ProfileCloner({ sourcePath: src, destPath: dest }).clone();
    expect(fs.existsSync(path.join(dest, 'cookies.sqlite'))).toBe(true);
    expect(fs.existsSync(path.join(dest, 'extensions', 'claimer.xpi'))).toBe(true);
  });

  // An older bundled Firefox cannot open a newer Firefox's site storage:
  // localStorage then throws on every page and Twitch never builds a player.
  it('leaves out the version-locked site storage and the disk cache', async () => {
    put('storage.sqlite');
    put('storage.sqlite-wal');
    put('storage/default/https+++www.twitch.tv/ls/data.sqlite');
    put('cache2/entries/AAAA');
    await new ProfileCloner({ sourcePath: src, destPath: dest }).clone();
    for (const f of ['storage.sqlite', 'storage.sqlite-wal', 'storage', 'cache2']) {
      expect(fs.existsSync(path.join(dest, f)), f).toBe(false);
    }
  });

  it('only skips those names at the top of the profile', async () => {
    put('extension-data/storage/settings.json');
    await new ProfileCloner({ sourcePath: src, destPath: dest }).clone();
    expect(fs.existsSync(path.join(dest, 'extension-data', 'storage', 'settings.json'))).toBe(true);
  });

  // The mixer mute only lands once a sound has already started.
  it('turns the lurker browser output volume to zero', async () => {
    await new ProfileCloner({ sourcePath: src, destPath: dest }).clone();
    const prefs = fs.readFileSync(path.join(dest, 'user.js'), 'utf8');
    expect(prefs).toContain('user_pref("media.volume_scale", "0.0");');
  });
});
