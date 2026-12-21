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

export function findFont(preferred) {
  const candidates = [
    preferred,
    '/usr/share/fonts/opentype/inter/Inter-Bold.otf',
    '/usr/share/fonts/truetype/inter/Inter-Bold.ttf',
    '/Library/Fonts/Inter-Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  ].filter(Boolean)
  for (const f of candidates) if (existsSync(f)) return f
  for (const pattern of ['Inter:bold', 'sans:bold']) {
    try {
      const f = execFileSync('fc-match', ['-f', '%{file}', pattern]).toString().trim()
      if (f && existsSync(f)) return f
    } catch {}
  }
  throw new Error('No bold font found for captions. Set brand.fontFile to a .ttf/.otf file.')
}

/** Escapes text for drawtext inside single quotes of a filtergraph. */
function esc(text) {
  return String(text).replace(/\\/g, '\\\\\\\\').replace(/'/g, '\u2019').replace(/:/g, '\\:').replace(/%/g, '\\%').replace(/,/g, '\\,')
}

function escPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'")
}

function wrap(text, max) {
  const lines = ['']
  for (const word of String(text).split(/\s+/)) {
    const cur = lines[lines.length - 1]
    if (cur && (cur + ' ' + word).length > max) lines.push(word)
    else lines[lines.length - 1] = cur ? `${cur} ${word}` : word
  }
  return lines
}

/** Centered text that slides up as it fades in and fades out at the end. */
function animatedText(rows, { size, top, height, start, end, color = 'white', font }) {
  const lineH = Math.round(size * 1.25)
  const y0 = Math.round(top + (height - rows.length * lineH) / 2)
  const fadeOut = Math.min(0.25, (end - start) / 3)
  const alpha = `min(${easeOut(start, 0.35)}\\,clip((${num(end)}-t)/${num(fadeOut)}\\,0\\,1))`
  return rows.map((row, i) =>
    `drawtext=fontfile='${escPath(font)}':text='${esc(row)}':fontsize=${size}:fontcolor=${color}:` +
    `x=(w-text_w)/2:y=${y0 + i * lineH}+${Math.round(size * 0.5)}*(1-${easeOut(start, 0.35)}):` +
    `alpha='${alpha}':enable='between(t\\,${num(start)}\\,${num(end)})'`)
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
function framed({ screen, captions, L, stage, geo, intro, fps, font, bgColor, out }) {
  const { duration: screenDur } = probe(screen)
  const I = intro ? Number(intro.seconds ?? 1.6) : 0
  const total = I + screenDur
  const chars = Math.round(L.W / (L.size * 0.56))
  const text = []
  if (intro) {
    const titleSize = Math.round(L.size * 1.5)
    const rows = wrap(intro.title, Math.round(L.W / (titleSize * 0.56)))
    const block = rows.length * titleSize * 1.25
    text.push(...animatedText(rows, { size: titleSize, top: (L.H - block) / 2 - L.size, height: block, start: 0.1, end: I + 0.15, font }))
    if (intro.subtitle) {
      text.push(...animatedText([intro.subtitle], { size: Math.round(L.size * 0.75), top: (L.H + block) / 2, height: L.size, start: 0.35, end: I + 0.15, color: 'white@0.85', font }))
    }
  }
  for (const c of captions) {
    const start = I + c.start + (c.start < 0.05 ? 0.25 : 0)
    text.push(...animatedText(wrap(c.text, chars), { size: L.size, top: geo.captionTop, height: geo.captionH, start, end: I + c.end, font }))
  }
  const slide = Math.round(L.H * 0.06)
  const enter = intro
    ? [`[dev0]fade=in:st=0:d=0.45:alpha=1,setpts=PTS+${num(I)}/TB[dev]`,
        `[bg][dev]overlay=x=${geo.x}:y='${geo.y}+${slide}*(1-${easeOut(I, 0.6)})':eval=frame:eof_action=repeat[b]`]
    : [`[dev0]null[dev]`, `[bg][dev]overlay=x=${geo.x}:y=${geo.y}:eof_action=repeat[b]`]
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
    `[b]${text.length ? text.join(',') + ',' : ''}fade=out:st=${num(Math.max(0, total - 0.45))}:d=0.45:color=${bgColor},format=yuv420p[v]`
  ].join(';')
  ff(['-loop', '1', '-framerate', String(fps), '-i', stage.bg, '-loop', '1', '-framerate', String(fps), '-i', stage.frame,
    '-i', stage.mask, '-i', screen, '-filter_complex', graph, '-map', '[v]', '-t', num(total), ...encodeArgs(fps), out])
  return out
}

/** Title card: big title and smaller lines on the brand background. */
function card({ L, stage, lines, seconds, fps, font, out }) {
  const text = []
  const titleSize = Math.round(L.size * 1.6)
  const rows = wrap(lines[0], Math.round(L.W / (titleSize * 0.56)))
  const block = rows.length * titleSize * 1.25
  text.push(...animatedText(rows, { size: titleSize, top: (L.H - block) / 2 - L.size * 0.8, height: block, start: 0.15, end: seconds + 1, font }))
  lines.slice(1).filter(Boolean).forEach((line, i) => {
    const size = Math.round(L.size * 0.75)
    text.push(...animatedText(wrap(line, Math.round(L.W / (size * 0.56))), { size, top: (L.H + block) / 2 + i * size * 1.6, height: size, start: 0.4 + i * 0.2, end: seconds + 1, color: 'white@0.88', font }))
  })
  ff(['-loop', '1', '-framerate', String(fps), '-i', stage.bg, '-vf', `${text.join(',')},format=yuv420p`, '-t', num(seconds), ...encodeArgs(fps), out])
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
  const font = findFont(cfg.brand.fontFile)
  const bgColor = hex(cfg.brand.background[0])
  const layouts = cfg.formats.filter((f) => LAYOUTS[f]).map((f) => LAYOUTS[f])
  const gifFrom = layouts.find((L) => L.id === (cfg.device === 'mobile' ? '1x1' : '16x9')) ?? layouts[0]
  const urlText = cfg.brand.url || new URL(cfg.app.url ?? 'http://localhost').host
  const browser = await launchBrowser(cfg.browser)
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
        files[L.id] = framed({ screen, captions, L, stage, geo, intro, fps: cfg.fps, font, bgColor, out: path.join(cfg.out, `${scene.name}-${L.id}.mp4`) })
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
      if (cfg.intro) parts.push(card({ L, stage, lines: [cfg.brand.title, cfg.brand.tagline], seconds: 2.2, fps: cfg.fps, font, out: path.join(work, `intro-${L.id}.mp4`) }))
      parts.push(...perLayout[L.id])
      if (cfg.outro) parts.push(card({ L, stage, lines: [cfg.brand.title, cfg.brand.url, cfg.brand.cta], seconds: 2.6, fps: cfg.fps, font, out: path.join(work, `outro-${L.id}.mp4`) }))
      if (parts.length < 2) continue
      manifest.reel[L.id] = joinWithTransitions(parts, path.join(cfg.out, `reel-${L.id}.mp4`), cfg.fps, cfg.transition)
    }
    if (cfg.formats.includes('gif') && manifest.reel[gifFrom?.id]) {
      manifest.reel.gif = gif(manifest.reel[gifFrom.id], path.join(cfg.out, 'reel.gif'), gifFrom.id === '16x9' ? 800 : 540)
    }
    if (manifest.reel['4x5']) manifest.reel.duration = probe(manifest.reel['4x5']).duration
    for (const [k, f] of Object.entries(manifest.reel)) if (typeof f === 'string') log(`✓ ${path.relative(process.cwd(), f)}`)
  } finally {
    await browser.close().catch(() => {})
  }
  writeFileSync(path.join(cfg.out, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return manifest
}
