import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { launchBrowser } from './browser.mjs'
import { LAYOUTS, placeDevice, renderStage } from './stage.mjs'

const num = (x) => Number(x).toFixed(3)
// Ease-out from 0 to 1 between `start` and `start + dur`, as an ffmpeg expression.
const easeOut = (start, dur) => `(1-pow(1-clip((t-${num(start)})/${num(dur)}\\,0\\,1)\\,3))`

export function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
}

export function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file]).toString()
  const j = JSON.parse(out)
  return { w: j.streams[0].width, h: j.streams[0].height, duration: Number(j.format.duration) }
}

const FONT_STACK = 'Inter, "SF Pro Display", -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/**
 * Draws text as transparent PNGs with Chromium. ffmpeg's drawtext filter is
 * missing from some builds (Homebrew's, for one), and the browser gives real
 * typography: any font, emoji, accents, proper wrapping.
 */
class TextRenderer {
  constructor(browser, dir, brand) {
    this.browser = browser
    this.dir = dir
    this.family = (brand.font ?? FONT_STACK).replace(/"/g, "'")
    this.color = brand.text ?? '#ffffff'
    this.n = 0
  }

  async render({ W, text, size, side = 60, opacity = 1 }) {
    if (!this.page) this.page = await this.browser.newPage({ deviceScaleFactor: 1, viewport: { width: W, height: 400 } })
    await this.page.setViewportSize({ width: W, height: 400 })
    const pad = Math.round(size * 0.25)
    await this.page.setContent(`<html><body style="margin:0;background:transparent">
      <div id="t" style="width:${W}px;box-sizing:border-box;padding:${pad}px ${side}px;text-align:center;
        color:${this.color};opacity:${opacity};font:700 ${size}px/1.25 ${this.family};letter-spacing:-0.01em;
        text-shadow:0 2px 14px rgba(0,0,0,.28);overflow-wrap:break-word">${html(text)}</div></body></html>`)
    await this.page.evaluate(() => document.fonts?.ready)
    const file = path.join(this.dir, `.text-${process.pid}-${this.n++}.png`)
    const box = await this.page.locator('#t').boundingBox()
    await this.page.locator('#t').screenshot({ path: file, omitBackground: true })
    return { file, h: Math.round(box.height) }
  }

  async close() {
    await this.page?.close().catch(() => {})
  }
}

/**
 * Lays text images over the label `from`: each one fades in sliding up a little,
 * and fades out at its end. Returns the extra ffmpeg inputs and filters.
 */
function textLayers(blocks, { firstInput, from, to, fps }) {
  const inputs = []
  const filters = []
  let cur = from
  blocks.forEach((b, i) => {
    const s = b.start
    const e = b.end
    const fo = Math.max(0.05, Math.min(0.25, (e - s) / 3))
    const y = Math.round(b.top + (b.height - b.h) / 2)
    const slide = Math.round(b.size * 0.5)
    inputs.push('-loop', '1', '-framerate', String(fps), '-i', b.file)
    const next = i === blocks.length - 1 ? to : `tx${i}`
    filters.push(`[${firstInput + i}:v]format=rgba,fade=t=in:st=${num(s)}:d=0.35:alpha=1,fade=t=out:st=${num(e - fo)}:d=${num(fo)}:alpha=1[tl${i}]`)
    filters.push(`[${cur}][tl${i}]overlay=x=0:y='${y}+${slide}*(1-${easeOut(s, 0.35)})':eval=frame:enable='between(t\\,${num(s)}\\,${num(e)})'[${next}]`)
    cur = next
  })
  if (!blocks.length) filters.push(`[${from}]null[${to}]`)
  return { inputs, filters }
}

function encodeArgs(fps) {
  return ['-r', String(fps), '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
}

/**
 * Screen-only video at exactly `fps`: output frame i shows the newest captured
 * frame at time i/fps. No frame is doubled by rounding, and long still parts
 * simply repeat the same image.
 */
function screenVideo(sceneDir, timeline, out, fps) {
  const frames = timeline.frames
  if (!frames.length) throw new Error(`${timeline.name}: no frames were recorded`)
  const seq = path.join(sceneDir, 'seq')
  rmSync(seq, { recursive: true, force: true })
  mkdirSync(seq)
  const count = Math.max(1, Math.round(timeline.duration * fps))
  let j = 0
  for (let i = 0; i < count; i++) {
    const at = i / fps + 1e-6
    while (j + 1 < frames.length && frames[j + 1].t <= at) j++
    const src = path.join(sceneDir, 'frames', frames[j].file)
    const dst = path.join(seq, `${String(i).padStart(6, '0')}.jpg`)
    try { linkSync(src, dst) } catch { copyFileSync(src, dst) }
  }
  ff(['-framerate', String(fps), '-i', path.join(seq, '%06d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', ...encodeArgs(fps), out])
  rmSync(seq, { recursive: true, force: true })
  return timeline.captions.map((c, i, all) => ({
    text: c.text,
    start: Math.max(0, c.t),
    end: i + 1 < all.length ? all[i + 1].t : timeline.duration
  })).filter((c) => c.text && c.end - c.start > 0.2)
}

/** Device frame on the brand background, captions above, optional title intro. */
async function framed({ screen, captions, L, stage, geo, intro, fps, text, bgColor, out }) {
  const { duration: screenDur } = probe(screen)
  const I = intro ? Number(intro.seconds ?? 1.6) : 0
  const total = I + screenDur
  const blocks = []
  if (intro) {
    const size = Math.round(L.size * 1.5)
    const t = await text.render({ W: L.W, text: intro.title, size, side: L.side })
    blocks.push({ ...t, size, top: (L.H - t.h) / 2 - L.size, height: t.h, start: 0.1, end: I + 0.15 })
    if (intro.subtitle) {
      const sub = Math.round(L.size * 0.75)
      const u = await text.render({ W: L.W, text: intro.subtitle, size: sub, side: L.side, opacity: 0.85 })
      blocks.push({ ...u, size: sub, top: (L.H + t.h) / 2 - L.size * 0.6, height: u.h, start: 0.35, end: I + 0.15 })
    }
  }
  for (const c of captions) {
    const start = I + c.start + (c.start < 0.05 ? 0.25 : 0)
    const t = await text.render({ W: L.W, text: c.text, size: L.size, side: L.side })
    blocks.push({ ...t, size: L.size, top: geo.captionTop, height: geo.captionH, start, end: I + c.end })
  }
  const slide = Math.round(L.H * 0.06)
  const enter = intro
    ? [`[dev0]fade=in:st=0:d=0.45:alpha=1,setpts=PTS+${num(I)}/TB[dev]`,
        `[bg][dev]overlay=x=${geo.x}:y='${geo.y}+${slide}*(1-${easeOut(I, 0.6)})':eval=frame:eof_action=repeat[b]`]
    : [`[dev0]null[dev]`, `[bg][dev]overlay=x=${geo.x}:y=${geo.y}:eof_action=repeat[b]`]
  const layers = textLayers(blocks, { firstInput: 4, from: 'b', to: 'bt', fps })
  const graph = [
    `[3:v]scale=${geo.sw}:${geo.sh},format=rgba[s]`,
    `[2:v]format=gray,scale=${geo.sw}:${geo.sh}[m]`,
    `[s][m]alphamerge[sm]`,
    `color=c=black@0.0:s=${geo.frameW}x${geo.frameH}:r=${fps}:d=${num(screenDur)},format=rgba[cv]`,
    `[cv][sm]overlay=${geo.holeX}:${geo.holeY}:format=auto[d0]`,
    `[1:v]format=rgba[fr]`,
    `[d0][fr]overlay=0:0:format=auto[dev0]`,
    `[0:v]trim=duration=${num(total)},setpts=PTS-STARTPTS[bg]`,
    ...enter,
    ...layers.filters,
    `[bt]fade=out:st=${num(Math.max(0, total - 0.45))}:d=0.45:color=${bgColor},format=yuv420p[v]`
  ].join(';')
  ff(['-loop', '1', '-framerate', String(fps), '-i', stage.bg, '-loop', '1', '-framerate', String(fps), '-i', stage.frame,
    '-i', stage.mask, '-i', screen, ...layers.inputs, '-filter_complex', graph, '-map', '[v]', '-t', num(total), ...encodeArgs(fps), out])
  return out
}

/** Title card: big title and smaller lines on the brand background. */
async function card({ L, stage, lines, seconds, fps, text, out }) {
  const size = Math.round(L.size * 1.6)
  const title = await text.render({ W: L.W, text: lines[0], size, side: L.side })
  const blocks = [{ ...title, size, top: (L.H - title.h) / 2 - L.size * 0.8, height: title.h, start: 0.15, end: seconds + 1 }]
  let y = (L.H + title.h) / 2 - L.size * 0.6
  for (const [i, line] of lines.slice(1).filter(Boolean).entries()) {
    const sub = Math.round(L.size * 0.75)
    const t = await text.render({ W: L.W, text: line, size: sub, side: L.side, opacity: 0.88 })
    blocks.push({ ...t, size: sub, top: y, height: t.h, start: 0.4 + i * 0.2, end: seconds + 1 })
    y += t.h
  }
  const layers = textLayers(blocks, { firstInput: 1, from: 'bg', to: 'bt', fps })
  const graph = [`[0:v]trim=duration=${num(seconds)},setpts=PTS-STARTPTS[bg]`, ...layers.filters, `[bt]format=yuv420p[v]`].join(';')
  ff(['-loop', '1', '-framerate', String(fps), '-i', stage.bg, ...layers.inputs, '-filter_complex', graph, '-map', '[v]', '-t', num(seconds), ...encodeArgs(fps), out])
  return out
}

/** Joins clips with a short slide between them. */
function joinWithTransitions(files, out, fps, transition) {
  if (files.length === 1) { copyFileSync(files[0], out); return out }
  if (transition === 'none') {
    const list = `${out}.txt`
    writeFileSync(list, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'))
    ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out])
    rmSync(list)
    return out
  }
  const dur = 0.5
  const lens = files.map((f) => probe(f).duration)
  const parts = []
  let prev = '[0:v]'
  let offset = 0
  for (let i = 1; i < files.length; i++) {
    offset += lens[i - 1] - dur
    const label = i === files.length - 1 ? '[v]' : `[x${i}]`
    parts.push(`${prev}[${i}:v]xfade=transition=${transition}:duration=${dur}:offset=${num(offset)}${label}`)
    prev = label
  }
  ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', parts.join(';'), '-map', '[v]', ...encodeArgs(fps), out])
  return out
}

export function gif(src, out, width = 720, fps = 15) {
  const palette = `${out}.palette.png`
  const filters = `fps=${fps},scale=${width}:-1:flags=lanczos`
  ff(['-i', src, '-vf', `${filters},palettegen=stats_mode=diff`, palette])
  ff(['-i', src, '-i', palette, '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, out])
  rmSync(palette, { force: true })
  return out
}

function hex(c) {
  return '0x' + String(c).replace('#', '').slice(0, 6)
}

/** Builds every format from what `record` captured. Returns the manifest. */
export async function compose(cfg, only = [], log = console.log) {
  const framesRoot = path.join(cfg.out, '.frames')
  const work = path.join(cfg.out, '.work')
  mkdirSync(work, { recursive: true })
  const scenes = cfg.scenes
    .filter((s) => !only.length || only.includes(s.name))
    .filter((s) => existsSync(path.join(framesRoot, s.name, 'timeline.json')))
  if (!scenes.length) throw new Error(`Nothing recorded in ${framesRoot}. Run \`repo2reel record\` first.`)
  const bgColor = hex(cfg.brand.background[0])
  const layouts = cfg.formats.filter((f) => LAYOUTS[f]).map((f) => LAYOUTS[f])
  const gifFrom = layouts.find((L) => L.id === (cfg.device === 'mobile' ? '1x1' : '16x9')) ?? layouts[0]
  const urlText = cfg.brand.url || new URL(cfg.app.url ?? 'http://localhost').host
  const browser = await launchBrowser(cfg.browser)
  const text = new TextRenderer(browser, work, cfg.brand)
  const manifest = { brand: cfg.brand, device: cfg.device, out: cfg.out, scenes: [], reel: {} }
  const perLayout = Object.fromEntries(layouts.map((L) => [L.id, []]))
  try {
    for (const scene of scenes) {
      const dir = path.join(framesRoot, scene.name)
      const timeline = JSON.parse(readFileSync(path.join(dir, 'timeline.json'), 'utf8'))
      const screen = path.join(work, `${scene.name}-screen.mp4`)
      const captions = screenVideo(dir, timeline, screen, cfg.fps)
      const files = {}
      if (cfg.formats.includes('screen')) copyFileSync(screen, (files.screen = path.join(cfg.out, `${scene.name}-screen.mp4`)))
      const { w, h } = probe(screen)
      // The frame follows how the scene was recorded, even if the config changed since.
      const device = timeline.device ?? cfg.device
      const intro = scene.title ? { title: scene.title, subtitle: scene.subtitle ?? cfg.brand.title } : null
      for (const L of layouts) {
        const geo = placeDevice(L, device, w, h)
        const stage = await renderStage(browser, { dir: work, L, device, geo, brand: cfg.brand, urlText })
        files[L.id] = await framed({ screen, captions, L, stage, geo, intro, fps: cfg.fps, text, bgColor, out: path.join(cfg.out, `${scene.name}-${L.id}.mp4`) })
        perLayout[L.id].push(files[L.id])
      }
      if (cfg.formats.includes('gif') && gifFrom) files.gif = gif(files[gifFrom.id], path.join(cfg.out, `${scene.name}.gif`), gifFrom.id === '16x9' ? 800 : 540)
      const duration = probe(files[layouts[0]?.id] ?? screen).duration
      manifest.scenes.push({ name: scene.name, title: scene.title ?? null, captions: captions.map((c) => c.text), duration, files })
      log(`✓ ${scene.name} (${duration.toFixed(1)} s)`)
    }

    // The full reel: brand intro, every scene with a slide between, outro.
    for (const L of layouts) {
      const stage = await renderStage(browser, { dir: work, L, device: cfg.device, geo: placeDevice(L, cfg.device, 100, 100), brand: cfg.brand, urlText })
      const parts = []
      if (cfg.intro) parts.push(await card({ L, stage, lines: [cfg.brand.title, cfg.brand.tagline], seconds: 2.2, fps: cfg.fps, text, out: path.join(work, `intro-${L.id}.mp4`) }))
      parts.push(...perLayout[L.id])
      if (cfg.outro) parts.push(await card({ L, stage, lines: [cfg.brand.title, cfg.brand.url, cfg.brand.cta], seconds: 2.6, fps: cfg.fps, text, out: path.join(work, `outro-${L.id}.mp4`) }))
      if (parts.length < 2) continue
      manifest.reel[L.id] = joinWithTransitions(parts, path.join(cfg.out, `reel-${L.id}.mp4`), cfg.fps, cfg.transition)
    }
    if (cfg.formats.includes('gif') && manifest.reel[gifFrom?.id]) {
      manifest.reel.gif = gif(manifest.reel[gifFrom.id], path.join(cfg.out, 'reel.gif'), gifFrom.id === '16x9' ? 800 : 540)
    }
    if (manifest.reel['4x5']) manifest.reel.duration = probe(manifest.reel['4x5']).duration
    for (const [k, f] of Object.entries(manifest.reel)) if (typeof f === 'string') log(`✓ ${path.relative(process.cwd(), f)}`)
  } finally {
    await text.close()
    await browser.close().catch(() => {})
  }
  writeFileSync(path.join(cfg.out, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return manifest
}
