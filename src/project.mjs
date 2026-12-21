import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const read = (f) => { try { return readFileSync(f, 'utf8') } catch { return null } }
const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return null } }

/** Facts about the project that a post or a config can use. Never guesses numbers. */
export function inspectProject(root) {
  const pkg = json(path.join(root, 'package.json'))
  const composer = json(path.join(root, 'composer.json'))
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) }
  const has = (d) => d in deps
  const stack = []
  const add = (cond, name) => { if (cond && !stack.includes(name)) stack.push(name) }
  add(has('next'), 'Next.js'); add(has('nuxt'), 'Nuxt'); add(has('vue') && !has('nuxt'), 'Vue')
  add(has('react') && !has('next'), 'React'); add(has('svelte') || has('@sveltejs/kit'), 'Svelte')
  add(has('astro'), 'Astro'); add(has('@angular/core'), 'Angular'); add(has('solid-js'), 'Solid')
  add(has('express'), 'Express'); add(has('fastify'), 'Fastify'); add(has('@nestjs/core'), 'NestJS')
  add(has('tailwindcss'), 'Tailwind CSS'); add(has('typescript'), 'TypeScript'); add(has('prisma') || has('@prisma/client'), 'Prisma')
  add(has('electron'), 'Electron'); add(has('three'), 'three.js'); add(has('vite') && !stack.length, 'Vite')
  add(composer?.require?.['laravel/framework'], 'Laravel'); add(composer, 'PHP')
  add(existsSync(path.join(root, 'pyproject.toml')) || existsSync(path.join(root, 'requirements.txt')), 'Python')
  const py = (read(path.join(root, 'pyproject.toml')) ?? '') + (read(path.join(root, 'requirements.txt')) ?? '')
  add(/fastapi/i.test(py), 'FastAPI'); add(/django/i.test(py), 'Django'); add(/flask/i.test(py), 'Flask')
  add(existsSync(path.join(root, 'go.mod')), 'Go'); add(existsSync(path.join(root, 'Cargo.toml')), 'Rust')
  add(existsSync(path.join(root, 'project.godot')), 'Godot')

  const readme = ['README.md', 'readme.md', 'README.MD', 'Readme.md'].map((f) => read(path.join(root, f))).find(Boolean) ?? ''
  const summary = readme
    .replace(/```[\s\S]*?```/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim())
    .find((p) => p && !p.startsWith('#') && !p.startsWith('[!') && p.length > 40) ?? ''

  let repoUrl = typeof pkg?.repository === 'string' ? pkg.repository : pkg?.repository?.url ?? ''
  if (!repoUrl) {
    try { repoUrl = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch {}
  }
  repoUrl = repoUrl.replace(/^git\+/, '').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '')
  if (/:\/\/[^@/]+@/.test(repoUrl)) repoUrl = repoUrl.replace(/:\/\/[^@/]+@/, '://') // never leak tokens

  return {
    name: pkg?.name ?? composer?.name?.split('/').pop() ?? path.basename(root),
    description: pkg?.description ?? composer?.description ?? '',
    summary: summary.slice(0, 700),
    stack,
    repoUrl,
    pkg,
    composer
  }
}

/** Best guess of how to run the app locally, for `init`. */
export function guessApp(root, info = inspectProject(root)) {
  const scripts = info.pkg?.scripts ?? {}
  const deps = { ...(info.pkg?.dependencies ?? {}), ...(info.pkg?.devDependencies ?? {}) }
  const pm = existsSync(path.join(root, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(path.join(root, 'yarn.lock')) ? 'yarn' : existsSync(path.join(root, 'bun.lockb')) || existsSync(path.join(root, 'bun.lock')) ? 'bun' : 'npm'
  const run = (s) => (pm === 'npm' ? `npm run ${s}` : `${pm} ${s}`)
  const ports = [['next', 3000], ['nuxt', 3000], ['@remix-run/dev', 3000], ['react-scripts', 3000], ['astro', 4321], ['@angular/core', 4200], ['gatsby', 8000], ['@vue/cli-service', 8080], ['@sveltejs/kit', 5173], ['vite', 5173]]
  if (scripts.dev || scripts.start) {
    const port = ports.find(([d]) => d in deps)?.[1] ?? 3000
    return { start: run(scripts.dev ? 'dev' : 'start'), url: `http://localhost:${port}` }
  }
  if (info.composer?.require?.['laravel/framework']) return { start: 'php artisan serve', url: 'http://127.0.0.1:8000' }
  if (existsSync(path.join(root, 'manage.py'))) return { start: 'python manage.py runserver', url: 'http://127.0.0.1:8000' }
  for (const dir of ['dist', 'build', 'public', '.']) {
    if (existsSync(path.join(root, dir, 'index.html'))) return { serve: `./${dir === '.' ? '' : dir}`.replace(/\/$/, '') || '.' }
  }
  return { url: 'http://localhost:3000', start: '' }
}
