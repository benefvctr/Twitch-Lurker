const { EventEmitter } = require('events');
const { parseLiveState } = require('./liveParser.js');

class LiveDetector extends EventEmitter {
  constructor(channels, opts = {}) {
    super();
    this.channels = [...channels];
    this.intervalSec = opts.intervalSec ?? 60;
    this.jitterSec = opts.jitterSec ?? 10;
    this.fetchFn = opts.fetchFn ?? globalThis.fetch;
    this.state = new Map();   // channel -> 'live' | 'offline' | 'unknown'
    this.timers = new Map();
    this._failCounts = new Map(); // channel -> consecutive failure count
    this._lastUpdated = new Map(); // channel -> timestamp (ms) of last successful poll
    this._running = false;
    this._run = 0; // goes up on every stop, so checks from an earlier run can tell they are stale
  }

  start() {
    if (this._running) return;
    this._running = true;
    for (const ch of this.channels) {
      this.state.set(ch, 'unknown');
      this._failCounts.set(ch, 0);
      this._scheduleNext(ch, 0);
    }
  }

  stop() {
    this._running = false;
    this._run++;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  setChannels(channels) {
    const wasRunning = this._running;
    this.stop();
    this.channels = [...channels];
    this._failCounts.clear();
    this.state.clear();
    // NICE 1: clear _lastUpdated to prevent stale timestamps leaking into new channel set
    this._lastUpdated.clear();
    if (wasRunning) this.start();
  }

  getState(channel) {
    return this.state.get(channel) ?? 'unknown';
  }

  getLastUpdated(channel) {
    return this._lastUpdated.get(channel) ?? null;
  }

  _scheduleNext(channel, delayMs) {
    const t = setTimeout(() => this._tick(channel), delayMs);
    this.timers.set(channel, t);
  }

  async _tick(channel) {
    if (!this._running) return;
    // The list can change while a check is in flight. Without this, a late answer
    // for a removed channel would reopen it and keep polling it.
    const run = this._run;
    try {
      const res = await this.fetchFn(`https://www.twitch.tv/${channel}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      if (run !== this._run) return;
      const next = parseLiveState(html);
      const prev = this.state.get(channel);
      // Reset failure count on success
      this._failCounts.set(channel, 0);
      // Track last successful poll timestamp
      this._lastUpdated.set(channel, Date.now());
      // Emit 'polled' on every successful tick (whether state changed or not)
      this.emit('polled', channel);
      if (prev !== next) {
        this.state.set(channel, next);
        if (prev === 'unknown') {
          // Initial state: emit online once if live, but skip offline emit (no transition)
          if (next === 'live') this.emit('online', channel);
        } else {
          this.emit(next === 'live' ? 'online' : 'offline', channel);
        }
      }
    } catch (e) {
      if (run !== this._run) return;
      // Only emit 'error' if there are listeners — bare EventEmitter throws on unhandled 'error'
      if (this.listenerCount('error') > 0) {
        this.emit('error', { channel, error: e });
      }
      // Track consecutive failures; after 5, reset state to 'unknown'
      const fails = (this._failCounts.get(channel) ?? 0) + 1;
      this._failCounts.set(channel, fails);
      if (fails >= 5 && this.state.get(channel) !== 'unknown') {
        this.state.set(channel, 'unknown');
        // Emit a neutral 'state-reset' for observability; does not trigger tab open/close
        if (this.listenerCount('state-reset') > 0) {
          this.emit('state-reset', { channel, failCount: fails });
        }
      }
    }

    if (!this._running) return;
    const jitter = (Math.random() * 2 - 1) * this.jitterSec * 1000;
    const delay = Math.max(1000, this.intervalSec * 1000 + jitter);
    this._scheduleNext(channel, delay);
  }
}

module.exports = { LiveDetector };
