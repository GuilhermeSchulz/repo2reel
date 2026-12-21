import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const CONFIG_NAMES = ['reel.config.mjs', 'reel.config.js', 'reel.config.json']

export const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 }, scale: 1.5 },
  mobile: { viewport: { width: 390, height: 844 }, scale: 2 }
}

export const ALL_FORMATS = ['4x5', '9x16', '1x1', '16x9', 'gif', 'screen']

/** Finds and loads the config file. */
export async function loadConfig(file, overrides = {}) {
  const found = file
    ? path.resolve(file)
    : CONFIG_NAMES.map((n) => path.resolve(n)).find((p) => existsSync(p))
  if (!found || !existsSync(found)) {
    throw new Error('No reel.config.mjs found. Run `npx repo2reel init` first, or pass --config <file>.')
  }
  const raw = found.endsWith('.json')
    ? JSON.parse(readFileSync(found, 'utf8'))
    : (await import(pathToFileURL(found).href + `?t=${Date.now()}`)).default
  return normalize(raw, path.dirname(found), overrides)
}

export function normalize(raw, root, overrides = {}) {
  const cfg = { ...raw, ...stripUndefined(overrides) }
  const device = cfg.device === 'mobile' ? 'mobile' : 'desktop'
  const preset = DEVICES[device]
  const pkg = readPkg(root)
  const app = { ...(cfg.app ?? {}) }
  if (!app.url && !app.serve) throw new Error('Config needs app.url (or app.serve for a static folder).')
  if (app.serve) app.serve = path.resolve(root, app.serve)
  app.cwd = path.resolve(root, app.cwd ?? '.')
  const brand = {
    title: pkg?.name ?? path.basename(root),
    tagline: pkg?.description ?? '',
    url: '',
    accent: '#f97316',
    background: ['#0f172a', '#312e81'],
    text: '#ffffff',
    ...(cfg.brand ?? {})
  }
  const scenes = (cfg.scenes ?? []).map((s, i) => ({ name: s.name ?? `scene-${i + 1}`, url: '/', steps: [], ...s }))
  if (!scenes.length) throw new Error('Config has no scenes. Add at least one scene with steps.')
  for (const s of scenes) {
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(s.name)) throw new Error(`Scene name "${s.name}" must be letters, numbers, - or _.`)
  }
  const formats = (cfg.formats ?? ['4x5', '9x16', '1x1', '16x9', 'gif']).filter((f) => ALL_FORMATS.includes(f))
  return {
    root,
    device,
    viewport: cfg.viewport ?? preset.viewport,
    scale: Number(cfg.scale ?? preset.scale),
    fps: Number(cfg.fps ?? 60),
    slow: Number(cfg.slow ?? 2),
    quality: Number(cfg.quality ?? 88),
    colorScheme: cfg.colorScheme ?? 'light',
    locale: cfg.locale,
    out: path.resolve(root, cfg.out ?? 'reel'),
    app: { readyTimeout: 120_000, ...app },
    browser: cfg.browser ?? {},
    brand,
    formats,
    intro: cfg.intro !== false,
    outro: cfg.outro !== false,
    transition: cfg.transition ?? 'smoothleft',
    setup: cfg.setup,
    scenes
  }
}

function readPkg(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  } catch {
    return null
  }
}

function stripUndefined(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
}
