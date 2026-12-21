<div align="center">

# repo2reel

**Your repo in, a demo reel and a LinkedIn post out.**

An agent skill + CLI that drives your app in a real browser, records it at a buttery 60 fps,
and renders every social format with captions, a device frame and transitions. Then it writes the post.

[![npm](https://img.shields.io/npm/v/repo2reel?color=f97316)](https://www.npmjs.com/package/repo2reel)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Agent Skill](https://img.shields.io/badge/Agent%20Skill-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Cursor-6366f1)](skills/repo2reel/SKILL.md)

<img src="assets/demo.gif" alt="A demo reel of the Taskboard example app, made by repo2reel" width="800">

<sub>Every frame above was recorded and edited by repo2reel from <a href="examples/taskboard/reel.config.mjs">a short config file</a>. No screen recorder, no video editor.</sub>

</div>

## Why

You shipped something. It deserves more than a link and a screenshot.

But a good demo video eats an afternoon: record, re-record because you misclicked, crop, add captions, export four aspect ratios, then stare at an empty LinkedIn box. So most side projects never get shown.

repo2reel does the whole thing from your terminal or your coding agent:

```text
$ npx repo2reel
● Recording add-task    512 frames, 10.5 s
● Recording filters     283 frames, 6.3 s
● Recording insights     99 frames, 5.6 s
✓ reel/reel-4x5.mp4     LinkedIn feed
✓ reel/reel-9x16.mp4    Reels, Shorts, TikTok, Stories
✓ reel/reel-1x1.mp4     square
✓ reel/reel-16x9.mp4    X, YouTube, README
✓ reel/reel.gif         README, PR descriptions
✓ reel/post.en.md       the post, from what the video shows
```

## What you get

<img src="assets/formats.png" alt="The same demo rendered as 4:5, 9:16, 1:1 and 16:9" width="100%">

| | |
|---|---|
| **Every format** | 4:5 for the LinkedIn feed, 9:16 for Reels and Shorts, 1:1, 16:9, and a small GIF for your README. One clip per scene, plus a full reel with an intro card, sliding transitions and an outro. |
| **Smooth for real** | Scrolling and cursor moves are rendered frame by frame at exactly 60 fps, so they stay smooth even on a slow laptop or a CI runner. ([How](#why-it-looks-smooth)) |
| **Looks designed** | Browser window or phone frame with a soft shadow, your brand colors, captions that slide in and fade out, a visible cursor with click ripples. |
| **Writes the post** | `post-brief.md` collects the facts (stack, README, what each scene shows). Your agent turns it into a post that only claims what the video shows. Without an agent you still get a plain draft. |
| **Agent-native** | Ships as an [Agent Skill](skills/repo2reel/SKILL.md). Ask Claude Code, Codex or Cursor to "make a demo reel of this project": it reads your app, picks the moments worth showing, writes the scenes, records, checks the stills and drafts the post. |
| **Works with your stack** | Anything that runs in a browser: React, Vue, Nuxt, Next, Svelte, Laravel, Django, Rails, a static `dist/` folder. Desktop or mobile layout. |

## Quick start

### With your coding agent (recommended)

**Claude Code**

```text
/plugin marketplace add GuilhermeSchulz/repo2reel
/plugin install repo2reel@repo2reel
```

Then: *"Make a demo reel and a LinkedIn post for this project."*

**Codex, Cursor, Gemini CLI, opencode and other agents**

```bash
npx skills add GuilhermeSchulz/repo2reel
```

or copy [`skills/repo2reel`](skills/repo2reel) into your agent's skills folder.

### With the CLI

```bash
npx repo2reel init     # detects how your app runs and writes reel.config.mjs
# edit the scenes (what to click, what to say)
npx repo2reel          # record + compose + post
```

Requirements: Node 18.17+, [ffmpeg](https://ffmpeg.org/download.html), and Chromium (`npx playwright install chromium`, or use your installed Chrome). `npx repo2reel doctor` checks all three.

## The config

```js
// reel.config.mjs
export default {
  app: { url: 'http://localhost:5173', start: 'npm run dev' },
  device: 'desktop', // or 'mobile'
  brand: { title: 'Taskboard', tagline: 'A tiny kanban board', url: 'github.com/you/taskboard',
           accent: '#6366f1', background: ['#1e1b4b', '#4338ca'] },
  scenes: [
    {
      name: 'add-task',
      caption: 'Add a task in one line',
      steps: [
        { type: 'Ship the landing page', into: '#new-task' },
        { press: 'Enter', after: 1200 },
        { caption: 'Move it forward with one click' },
        { click: { text: 'Ship the landing page' } }
      ]
    },
    {
      name: 'insights',
      caption: 'See how the sprint is going',
      steps: [{ scroll: '#stats' }, { scroll: 'bottom' }, { scroll: 'top' }]
    }
  ]
}
```

Steps: `goto`, `click`, `hover`, `type`, `fill`, `press`, `select`, `scroll`, `wait`, `waitFor`, `caption`, and `run` for anything Playwright can do. Seed data with `setup()`, log in with `prepare` or `storageState`. Full reference: [references/scenes.md](skills/repo2reel/references/scenes.md).

## Commands

```text
repo2reel [scene...]           record + compose + post
repo2reel init                 starter config for this project
repo2reel record [scene...]    record only (redo one scene by name)
repo2reel compose [scene...]   render the formats again (change captions or colors without re-recording)
repo2reel post [--lang pt]     post brief + draft
repo2reel doctor               check ffmpeg, Chromium and fonts

Options: --config, --out, --device desktop|mobile, --formats 4x5,9x16,1x1,16x9,gif,screen, --slow
```

## Why it looks smooth

Most browser recorders take whatever frames the browser happens to paint. On a busy machine that is 20 to 30 per second, with gaps, so scrolling stutters.

repo2reel uses two clocks:

- **Stepped** for scrolling and cursor moves: it sets the exact scroll position (or cursor position) for each output frame, waits for the paint, and takes a screenshot. Every frame is exactly 1/60 s apart in the final video, however long it took to capture.
- **Live** for clicks, typing and page transitions: Chrome's own screencast, with the page in slow motion (`slow: 2`) so even a slow machine captures enough frames, then sped back up.

Both feed one timeline, and the composer samples it at exactly 60 fps, so no frame is doubled or dropped.

## How it compares

| | Screen recorder + editor | Demo-video skills | LinkedIn post skills | **repo2reel** |
|---|:-:|:-:|:-:|:-:|
| Records your app automatically | | ✓ | | ✓ |
| Social formats with frame and captions | by hand | | | ✓ |
| Smooth 60 fps scrolling on any machine | depends | varies | | ✓ |
| Writes the post from what the video shows | | | text only | ✓ |
| Re-render without re-recording | | | | ✓ |

## Roadmap

- [ ] Voice-over from the captions (text to speech)
- [ ] Auto zoom on the clicked area
- [ ] GitHub Action: a reel on every pull request
- [ ] Dark/light side-by-side scenes
- [ ] Terminal recordings for CLI projects

Ideas and PRs welcome. If repo2reel made your project look good, a ⭐ helps others find it.

## Credits

Inspired by [Pagecast](https://github.com/mcpware/pagecast) and [Clipwise](https://github.com/kwakseongjae/clipwise) (both MIT). Built on [Playwright](https://playwright.dev) and [ffmpeg](https://ffmpeg.org).

## License

[MIT](LICENSE)
