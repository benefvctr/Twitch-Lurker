const { execFile } = require('child_process');
const fs = require('fs');

// Mutes the Windows audio sessions belonging to the given PIDs. Pass every lurker
// Firefox process: on Windows it is a launcher plus the real browser, and only the
// browser owns the audio session.
// Re-applies mute periodically because Firefox sometimes recreates audio sessions
// when starting/stopping playback.
class AudioMuter {
  constructor(opts = {}) {
    this.targetPids = [];
    this._timer = null;
    this.execFn = opts.execFn ?? execFile;
    this.intervalMs = opts.intervalMs ?? 5000;
    this.nircmdPath = opts.nircmdPath;
  }

  async start(pids) {
    this.targetPids = [...pids];
    if (!fs.existsSync(this.nircmdPath)) {
      throw new Error(`nircmd.exe not found at ${this.nircmdPath}. Download from nirsoft.net/utils/nircmd.html and place there.`);
    }
    // Keep re-applying even if the first try fails.
    this._timer = setInterval(() => this._applyMute().catch(() => {}), this.intervalMs);
    await this._applyMute();
  }

  stop() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    this.targetPids = [];
  }

  async _applyMute() {
    const results = await Promise.allSettled(this.targetPids.map(pid => this._mutePid(pid)));
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length > 0 && failed.length === results.length) throw failed[0].reason;
  }

  _mutePid(pid) {
    return new Promise((resolve, reject) => {
      // nircmd muteappvolume /<pid> 1 — the /<pid> form selects the audio session
      // by process ID. Verified working on this machine (exit code 0).
      this.execFn(this.nircmdPath, ['muteappvolume', `/${pid}`, '1'], (err) => {
        if (err) reject(err); else resolve();
      });
    });
  }
}

module.exports = { AudioMuter };
