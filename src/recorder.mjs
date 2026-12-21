import { mkdirSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Records one scene as JPEG frames plus a timeline.
 *
 * Two clocks feed one timeline (all times are seconds of the final video):
 *
 * - live: Chrome's own screencast (CDP Page.startScreencast). Used for clicks,
 *   typing and page transitions. The page runs in slow motion (`slow`), so a
 *   slow machine still gets enough frames, and the timeline divides it back.
 * - stepped: for scrolling and cursor moves the recorder sets the exact state
 *   for each output frame, waits for paint and takes a screenshot. Every frame
 *   is exactly 1/fps apart, so scrolling is perfectly smooth even on a weak
 *   CI runner. This is the part screen recorders usually get wrong.
 */
export class Recorder {
  /**
   * @param {import('playwright-core').Page} page
   * @param {{ dir: string, name: string, fps?: number, slow?: number, quality?: number, device?: 'desktop'|'mobile', log?: (msg: string) => void }} opts
   */
  constructor(page, opts) {
    this.page = page
    this.name = opts.name
    this.dir = opts.dir
    this.framesDir = path.join(opts.dir, 'frames')
    mkdirSync(this.framesDir, { recursive: true })
    this.fps = opts.fps ?? 60
    this.slow = opts.slow ?? 2
    this.quality = opts.quality ?? 88
    this.device = opts.device ?? 'desktop'
    this.log = opts.log ?? (() => {})
    /** @type {{ file: string, t: number }[]} */
    this.frames = []
    /** @type {{ t: number, text: string | null }[]} */
    this.captions = []
    this.mode = 'idle'
    this.seg = { t0: 0, real0: 0 }
    this.cursor = null
    this.pending = []
  }

  get viewport() {
    return this.page.viewportSize() ?? { width: 1280, height: 800 }
  }

  /** Current position on the final video's clock, in seconds. */
  now() {
    if (this.mode === 'live') return this.seg.t0 + (Date.now() / 1000 - this.seg.real0) / this.slow
    return this.seg.t0
  }

  async start() {
    this.cdp = await this.page.context().newCDPSession(this.page)
    this.cdp.on('Page.screencastFrame', (frame) => this.onFrame(frame))
    await this.cdp.send('Animation.enable').catch(() => {})
    await this.cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / this.slow }).catch(() => {})
    await this.page.evaluate((mode) => window.__reel?.setMode(mode), this.device === 'mobile' ? 'finger' : 'pointer')
    this.seg = { t0: 0, real0: Date.now() / 1000 }
    this.mode = 'live'
    await this.startScreencast()
    await this.wait(250)
  }

  async startScreencast() {
    const { width, height } = this.viewport
    const dpr = await this.page.evaluate(() => window.devicePixelRatio)
    await this.cdp.send('Page.startScreencast', {
      format: 'jpeg', quality: this.quality,
      maxWidth: Math.round(width * dpr), maxHeight: Math.round(height * dpr), everyNthFrame: 1
    })
  }

  onFrame(frame) {
    this.cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
    const ts = frame.metadata.timestamp ?? Date.now() / 1000
    if (this.mode !== 'live' || ts < this.seg.real0) return
    const t = this.seg.t0 + (ts - this.seg.real0) / this.slow
    this.push(Buffer.from(frame.data, 'base64'), t)
  }

  push(buf, t) {
    const file = `${String(this.frames.length).padStart(6, '0')}.jpg`
    this.frames.push({ file, t })
    this.pending.push(writeFile(path.join(this.framesDir, file), buf))
  }

  /**
   * Stepped capture: calls `set(p)` for p from 0 to 1 over `ms` of final video,
   * one screenshot per output frame.
   * @param {number} ms
   * @param {(p: number) => Promise<void>} set
   */
  async stepped(ms, set) {
    const n = Math.max(2, Math.round((ms / 1000) * this.fps))
    // Start on the output frame grid so no frame is doubled or dropped.
    const t0 = Math.ceil(this.now() * this.fps) / this.fps
    this.mode = 'step'
    await this.cdp.send('Page.stopScreencast').catch(() => {})
    for (let i = 1; i <= n; i++) {
      await set(i / n)
      await this.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: this.quality, optimizeForSpeed: true })
      this.push(Buffer.from(data, 'base64'), t0 + (i - 1) / this.fps)
    }
    this.seg = { t0: t0 + n / this.fps, real0: Date.now() / 1000 }
    this.mode = 'live'
    await this.startScreencast()
  }

  /** Caption shown from now until the next one. `null` clears it. */
  caption(text) {
    this.captions.push({ t: this.now(), text: text || null })
  }

  /** Pause measured on the final video's clock. */
  async wait(ms) {
    await this.page.waitForTimeout(ms * this.slow)
  }

  defaultCursor() {
    const { width, height } = this.viewport
    return { x: Math.round(width * 0.72), y: Math.round(height * 0.82) }
  }

  async placeCursor(x, y) {
    await this.page.evaluate(([px, py]) => window.__reel?.place(px, py), [x, y])
  }

  /** Smooth, slightly curved cursor move to (x, y). */
  async moveCursor(x, y, ms) {
    const from = this.cursor ?? this.defaultCursor()
    const dx = x - from.x
    const dy = y - from.y
    const dist = Math.hypot(dx, dy)
    if (dist < 2) {
      await this.placeCursor(x, y)
      this.cursor = { x, y }
      return
    }
    const duration = ms ?? Math.min(900, Math.max(380, dist * 0.9))
    const bend = Math.min(60, dist * 0.12)
    const nx = -dy / dist
    const ny = dx / dist
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    await this.stepped(duration, async (p) => {
      const e = ease(p)
      const arc = Math.sin(Math.PI * e) * bend
      await this.placeCursor(from.x + dx * e + nx * arc, from.y + dy * e + ny * arc)
    })
    this.cursor = { x, y }
  }

  /** Brings the target into view with a smooth scroll if it is off screen. */
  async reveal(locator) {
    await locator.waitFor({ state: 'visible' })
    const box = await locator.boundingBox()
    if (!box) return
    const { height } = this.viewport
    const margin = 80
    if (box.y >= margin && box.y + box.height <= height - margin) return
    const delta = box.y + box.height / 2 - height / 2
    const before = await this.page.evaluate(() => window.scrollY)
    await this.scroll(delta, Math.min(1400, Math.max(600, Math.abs(delta) * 0.8)))
    const after = await this.page.evaluate(() => window.scrollY)
    // Inside a scroll container the window did not move: fall back to Playwright.
    if (Math.abs(after - before) < 1) await locator.scrollIntoViewIfNeeded()
  }

  async pointAt(locator, ms) {
    await this.reveal(locator)
    const box = await locator.boundingBox()
    if (!box) return null
    const x = box.x + box.width / 2
    const y = box.y + Math.min(box.height / 2, 28)
    await this.moveCursor(x, y, ms)
    return { x, y }
  }

  async hover(locator) {
    await this.pointAt(locator)
    await locator.hover()
    await this.wait(500)
  }

  /** Cursor travels to the target, shows the press and only then really clicks. */
  async click(locator, { after = 700 } = {}) {
    await this.pointAt(locator)
    await this.wait(90)
    await this.page.evaluate(() => window.__reel?.press())
    await this.wait(140)
    await locator.click()
    await this.restoreCursor()
    await this.wait(after)
  }

  /** After a navigation the overlay is new: put the cursor back where it was. */
  async restoreCursor() {
    if (!this.cursor) return
    await this.page.waitForLoadState('domcontentloaded').catch(() => {})
    await this.page.evaluate((mode) => window.__reel?.setMode(mode), this.device === 'mobile' ? 'finger' : 'pointer').catch(() => {})
    await this.placeCursor(this.cursor.x, this.cursor.y).catch(() => {})
  }

  async type(locator, text, { delay = 55, after = 400 } = {}) {
    await this.click(locator, { after: 150 })
    await locator.pressSequentially(String(text), { delay: delay * this.slow })
    await this.wait(after)
  }

  async press(key, { after = 500 } = {}) {
    await this.page.keyboard.press(key)
    await this.restoreCursor()
    await this.wait(after)
  }

  async select(locator, value) {
    await this.pointAt(locator)
    await this.page.evaluate(() => window.__reel?.press())
    await locator.selectOption(value)
    await this.wait(500)
  }

  /** Smooth page scroll by `pixels` (negative goes up), stepped frame by frame. */
  async scroll(pixels, ms = 1400, within = null) {
    const handle = within ? await within.elementHandle() : null
    const { from, to } = await this.page.evaluate(([dy, el]) => {
      const box = el ?? document.scrollingElement ?? document.documentElement
      const max = box.scrollHeight - (el ? el.clientHeight : window.innerHeight)
      const from = el ? el.scrollTop : window.scrollY
      return { from, to: Math.max(0, Math.min(from + dy, max)) }
    }, [pixels, handle])
    if (Math.abs(to - from) < 1) return
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    await this.stepped(ms, async (p) => {
      const y = from + (to - from) * ease(p)
      await this.page.evaluate(([v, el]) => {
        if (el) el.scrollTop = v
        else window.scrollTo({ top: v, behavior: 'instant' })
      }, [y, handle])
    })
    await this.wait(250)
  }

  async scrollToTop(ms = 1000) {
    const y = await this.page.evaluate(() => window.scrollY)
    if (y > 0) await this.scroll(-y, ms)
  }

  async stop() {
    await this.wait(700)
    const end = this.now()
    this.mode = 'idle'
    await this.cdp?.send('Page.stopScreencast').catch(() => {})
    await Promise.all(this.pending)
    const frames = this.frames.filter((f) => f.t <= end).sort((a, b) => a.t - b.t)
    const timeline = {
      name: this.name, fps: this.fps, device: this.device, viewport: this.viewport,
      duration: end, frames, captions: this.captions.filter((c) => c.t <= end)
    }
    writeFileSync(path.join(this.dir, 'timeline.json'), JSON.stringify(timeline, null, 2))
    this.log(`  ${frames.length} frames, ${end.toFixed(1)} s`)
    return timeline
  }
}
