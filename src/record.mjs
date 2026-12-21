import { rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser } from './browser.mjs'
import { Recorder } from './recorder.mjs'
import { startApp } from './server.mjs'

const OVERLAY = path.join(path.dirname(fileURLToPath(import.meta.url)), 'overlay.js')

/** Turns a selector in the config into a Playwright locator. */
export function locate(page, target) {
  if (typeof target === 'string') return page.locator(target).first()
  if (target && typeof target === 'object') {
    const exact = target.exact ?? false
    if (target.role) return page.getByRole(target.role, target.name ? { name: target.name, exact } : {}).first()
    if (target.text) return page.getByText(target.text, { exact }).first()
    if (target.label) return page.getByLabel(target.label, { exact }).first()
    if (target.placeholder) return page.getByPlaceholder(target.placeholder, { exact }).first()
    if (target.testId) return page.getByTestId(target.testId).first()
    if (target.css) return page.locator(target.css).first()
  }
  throw new Error(`Unknown target: ${JSON.stringify(target)}`)
}

const ACTIONS = ['goto', 'caption', 'click', 'tap', 'hover', 'type', 'fill', 'press', 'select', 'scroll', 'wait', 'waitFor', 'run']

/** Runs one declarative step. Each step is an object with one action key. */
export async function runStep(step, ctx) {
  const { page, rec, baseURL } = ctx
  const action = ACTIONS.find((a) => a in step)
  if (!action) throw new Error(`Step has no known action (${ACTIONS.join(', ')}): ${JSON.stringify(step)}`)
  const after = step.after
  switch (action) {
    case 'goto':
      await page.goto(new URL(step.goto, baseURL).href, { waitUntil: 'load' })
      await rec?.restoreCursor()
      await (rec ? rec.wait(after ?? 600) : page.waitForTimeout(300))
      break
    case 'caption':
      rec?.caption(step.caption)
      break
    case 'click':
    case 'tap':
      if (rec) await rec.click(locate(page, step[action]), { after })
      else await locate(page, step[action]).click()
      break
    case 'hover':
      if (rec) await rec.hover(locate(page, step.hover))
      else await locate(page, step.hover).hover()
      break
    case 'type': {
      const target = locate(page, step.into ?? step.in)
      if (rec) await rec.type(target, step.type, { delay: step.delay, after })
      else await target.fill(String(step.type))
      break
    }
    case 'fill':
      await locate(page, step.fill).fill(String(step.with ?? ''))
      break
    case 'press':
      if (rec) await rec.press(step.press, { after })
      else await page.keyboard.press(step.press)
      break
    case 'select':
      if (rec) await rec.select(locate(page, step.select), step.value)
      else await locate(page, step.select).selectOption(step.value)
      break
    case 'scroll': {
      if (!rec) break
      const within = step.within ? locate(page, step.within) : null
      if (step.scroll === 'top') await rec.scrollToTop(step.ms)
      else if (step.scroll === 'bottom') await rec.scroll(1e6, step.ms ?? 1800, within)
      else if (typeof step.scroll === 'number') await rec.scroll(step.scroll, step.ms ?? Math.min(2600, Math.max(900, Math.abs(step.scroll) * 1.4)), within)
      else await rec.reveal(locate(page, step.scroll))
      if (after) await rec.wait(after)
      break
    }
    case 'wait':
      await (rec ? rec.wait(step.wait) : page.waitForTimeout(step.wait))
      break
    case 'waitFor':
      await locate(page, step.waitFor).waitFor({ state: 'visible', timeout: step.timeout ?? 15_000 })
      break
    case 'run':
      await step.run(ctx)
      break
  }
}

/** Records the chosen scenes (all by default). Returns the list of recorded scene names. */
export async function record(cfg, only = [], log = console.log) {
  const scenes = only.length ? cfg.scenes.filter((s) => only.includes(s.name)) : cfg.scenes
  if (!scenes.length) throw new Error(`No scene named ${only.join(', ')}. Scenes: ${cfg.scenes.map((s) => s.name).join(', ')}`)
  const app = await startApp(cfg.app, log)
  const browser = await launchBrowser(cfg.browser)
  try {
    const shared = { baseURL: app.baseURL, browser, cfg }
    if (cfg.setup) {
      log('Running setup()')
      Object.assign(shared, (await cfg.setup(shared)) ?? {})
    }
    for (const scene of scenes) {
      log(`● Recording ${scene.name}`)
      const dir = path.join(cfg.out, '.frames', scene.name)
      rmSync(dir, { recursive: true, force: true })
      const storageState = typeof scene.storageState === 'function' ? await scene.storageState(shared) : scene.storageState
      const context = await browser.newContext({
        viewport: cfg.viewport, deviceScaleFactor: cfg.scale, colorScheme: cfg.colorScheme,
        locale: cfg.locale, baseURL: app.baseURL, storageState, bypassCSP: true, isMobile: false, hasTouch: false
      })
      await context.addInitScript({ path: OVERLAY })
      const page = await context.newPage()
      const ctx = { ...shared, page, context, scene, rec: null }
      for (const step of scene.prepare ?? []) await runStep(step, ctx)
      await page.goto(new URL(scene.url ?? '/', app.baseURL).href, { waitUntil: 'load' })
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      await page.evaluate(() => document.fonts?.ready)
      const rec = new Recorder(page, { dir, name: scene.name, fps: cfg.fps, slow: cfg.slow, quality: cfg.quality, device: cfg.device, log })
      ctx.rec = rec
      await rec.start()
      if (scene.caption) rec.caption(scene.caption)
      for (const step of scene.steps) await runStep(step, ctx)
      await rec.stop()
      await context.close()
    }
    return scenes.map((s) => s.name)
  } finally {
    await browser.close().catch(() => {})
    await app.stop()
  }
}
