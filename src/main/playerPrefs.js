/**
 * Runs inside every Twitch page before its own scripts (via addInitScript), so
 * the player starts at the lowest quality with no menu clicks.
 *
 * Playwright serializes this function: it must not use anything outside itself.
 */
function seedPlayerPrefs() {
  try {
    localStorage.setItem('video-quality', '{"default":"160p30"}');
    // Twitch's "always use highest quality" setting overrides video-quality, and
    // would stream every lurked channel at 1080p.
    localStorage.setItem('video-quality-highest-available', 'false');
    localStorage.setItem('video-muted', '{"default":false}');
  } catch { /* private/storage disabled — fine */ }
}

module.exports = { seedPlayerPrefs };
