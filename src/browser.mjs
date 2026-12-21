import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'

const HINT = `No Chromium found. Any of these works:
  npx playwright install chromium        (downloads Playwright's Chromium)
  REPO2REEL_CHROME=/path/to/chrome       (use a Chrome/Chromium you already have)
  browser: { channel: 'chrome' }         (in reel.config.mjs, uses installed Google Chrome)`

/** Launches Chromium: env var, config, Playwright's own download, then installed Chrome. */
export async function launchBrowser(cfg = {}) {
  const args = [...(cfg.args ?? []), ...splitArgs(process.env.REPO2REEL_CHROME_ARGS)]
  const executablePath = process.env.REPO2REEL_CHROME || cfg.executablePath
  if (executablePath) return chromium.launch({ executablePath, args })
  if (cfg.channel) return chromium.launch({ channel: cfg.channel, args })
  const bundled = safe(() => chromium.executablePath())
  if (bundled && existsSync(bundled)) return chromium.launch({ args })
  for (const channel of ['chrome', 'msedge', 'chromium']) {
    try {
      return await chromium.launch({ channel, args })
    } catch {}
  }
  throw new Error(HINT)
}

function splitArgs(s) {
  return (s ?? '').split(/\s+/).filter(Boolean)
}

function safe(fn) {
  try {
    return fn()
  } catch {
    return null
  }
}
