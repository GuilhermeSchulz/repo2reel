import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { guessApp, inspectProject } from './project.mjs'

/** Writes a starter reel.config.mjs for the project in `root`. */
export function init(root, { device = 'desktop', force = false } = {}) {
  const file = path.join(root, 'reel.config.mjs')
  if (existsSync(file) && !force) throw new Error('reel.config.mjs already exists (use --force to overwrite).')
  const info = inspectProject(root)
  const app = guessApp(root, info)
  const q = (s) => JSON.stringify(s ?? '')
  const appLines = app.serve
    ? `    serve: ${q(app.serve)}           // static folder, served by repo2reel`
    : [`    url: ${q(app.url)},`, `    start: ${q(app.start)},   // command that starts your app (leave empty if it is already running)`].join('\n')
  const content = `// repo2reel config: https://github.com/GuilhermeSchulz/repo2reel
// Scenes are short (5 to 15 s). Each step is an object with one action:
//   { goto: '/path' }  { click: 'css or text=Label' }  { click: { role: 'button', name: 'Save' } }
//   { type: 'hello', into: '#input' }  { press: 'Enter' }  { select: '#tag', value: 'bug' }
//   { scroll: 600 }  { scroll: '#section' }  { scroll: 'bottom' }  { scroll: 'top' }
//   { hover: '.card' }  { wait: 800 }  { waitFor: '.loaded' }  { caption: 'Text on screen' }
//   { run: async ({ page, rec }) => { ... } }
export default {
  app: {
${appLines}
  },
  device: ${q(device)},           // 'desktop' (browser window) or 'mobile' (phone)
  brand: {
    title: ${q(info.name)},
    tagline: ${q(info.description)},
    url: ${q(info.repoUrl.replace(/^https?:\/\//, ''))},
    accent: '#f97316',
    background: ['#0f172a', '#312e81']
  },
  formats: ['4x5', '9x16', '1x1', '16x9', 'gif'],
  scenes: [
    {
      name: 'tour',
      title: 'A quick tour',     // optional title card before the scene
      caption: 'What it does in one line',
      url: '/',
      steps: [
        { wait: 800 },
        { scroll: 600 },
        { caption: 'The next thing worth showing' },
        { scroll: 'top' }
      ]
    }
  ]
}
`
  writeFileSync(file, content)
  const gi = path.join(root, '.gitignore')
  const ignore = '\n# repo2reel working files\nreel/.frames/\nreel/.work/\n'
  if (existsSync(gi) && !readFileSync(gi, 'utf8').includes('reel/.frames')) appendFileSync(gi, ignore)
  return { file, app, info }
}
