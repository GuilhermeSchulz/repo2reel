#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const here = path.dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8'))

const HELP = `repo2reel ${pkg.version}: turn your app into a demo reel and a post

Usage
  repo2reel [scene...]           record + compose + post (the whole thing)
  repo2reel init                 write a starter reel.config.mjs for this project
  repo2reel record [scene...]    record scenes with Chromium
  repo2reel compose [scene...]   render 4:5, 9:16, 1:1, 16:9, GIF from the recording
  repo2reel post                 write post-brief.md and a draft post
  repo2reel doctor               check Node, ffmpeg and Chromium

Options
  -c, --config <file>   config file (default: reel.config.mjs)
  -o, --out <dir>       output folder (default: reel/)
  -d, --device <d>      desktop | mobile
  -f, --formats <list>  e.g. 4x5,9x16,gif
      --lang <code>     post language: en | pt (default: en)
      --slow <n>        slow motion while recording (default: 2)
      --force           overwrite reel.config.mjs on init
  -h, --help            show this help
  -v, --version         show the version`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    config: { type: 'string', short: 'c' },
    out: { type: 'string', short: 'o' },
    device: { type: 'string', short: 'd' },
    formats: { type: 'string', short: 'f' },
    lang: { type: 'string', default: 'en' },
    slow: { type: 'string' },
    force: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' }
  }
})

if (values.help) { console.log(HELP); process.exit(0) }
if (values.version) { console.log(pkg.version); process.exit(0) }

const COMMANDS = ['init', 'record', 'compose', 'post', 'doctor', 'all']
const command = COMMANDS.includes(positionals[0]) ? positionals.shift() : 'all'
const scenes = positionals

const log = (msg) => console.log(msg)

async function main() {
  if (command === 'init') {
    const { init } = await import('../src/init.mjs')
    const { file, app } = init(process.cwd(), { device: values.device ?? 'desktop', force: values.force })
    log(`✓ Wrote ${path.relative(process.cwd(), file)}`)
    log(app.serve ? `  Serving the static folder ${app.serve}` : `  App: ${app.start || '(already running)'} → ${app.url}`)
    log('  Edit the scenes, then run: npx repo2reel')
    return
  }
  if (command === 'doctor') return doctor()

  const { loadConfig } = await import('../src/config.mjs')
  const cfg = await loadConfig(values.config, {
    device: values.device,
    out: values.out ? path.resolve(values.out) : undefined,
    formats: values.formats?.split(',').map((s) => s.trim()),
    slow: values.slow
  })
  const started = Date.now()
  if (command === 'record' || command === 'all') {
    const { record } = await import('../src/record.mjs')
    await record(cfg, scenes, log)
  }
  if (command === 'compose' || command === 'all') {
    const { compose } = await import('../src/compose.mjs')
    await compose(cfg, scenes, log)
  }
  if (command === 'post' || command === 'all') {
    const { writePost } = await import('../src/post.mjs')
    const { brief, draft } = writePost(cfg, { lang: values.lang })
    log(`✓ ${path.relative(process.cwd(), brief)}`)
    log(`✓ ${path.relative(process.cwd(), draft)}`)
  }
  if (command === 'all') log(`Done in ${Math.round((Date.now() - started) / 1000)} s. Videos in ${path.relative(process.cwd(), cfg.out) || '.'}/`)
}

async function doctor() {
  let ok = true
  const check = async (name, fn) => {
    try {
      const detail = await fn()
      log(`✓ ${name}${detail ? `: ${detail}` : ''}`)
    } catch (e) {
      ok = false
      log(`✗ ${name}: ${e.message.split('\n')[0]}`)
    }
  }
  await check('Node.js', () => {
    const [major, minor] = process.versions.node.split('.').map(Number)
    if (major < 18 || (major === 18 && minor < 17)) throw new Error(`${process.versions.node} (needs 18.17 or newer)`)
    return process.versions.node
  })
  for (const bin of ['ffmpeg', 'ffprobe']) {
    await check(bin, () => execFileSync(bin, ['-version']).toString().split('\n')[0].split(' ').slice(0, 3).join(' '))
  }
  await check('Chromium', async () => {
    const { launchBrowser } = await import('../src/browser.mjs')
    const b = await launchBrowser({})
    const v = b.version()
    await b.close()
    return v
  })
  await check('ffmpeg filters', () => {
    const list = execFileSync('ffmpeg', ['-hide_banner', '-filters']).toString()
    const missing = ['xfade', 'overlay', 'alphamerge', 'fade', 'palettegen'].filter((f) => !new RegExp(`\\s${f}\\s`).test(list))
    if (missing.length) throw new Error(`missing ${missing.join(', ')} (install a fuller ffmpeg build)`)
    return 'xfade, overlay, alphamerge, fade, palettegen'
  })
  if (!ok) process.exitCode = 1
}

main().catch((e) => {
  console.error(`✗ ${e.message}`)
  process.exit(1)
})
