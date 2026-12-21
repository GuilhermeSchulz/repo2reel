---
name: repo2reel
description: Turn a web project into a demo reel and a LinkedIn post. Records the running app with Playwright (smooth 60 fps scrolling, cursor, click ripples), renders 4:5, 9:16, 1:1, 16:9 and a README GIF with captions and transitions, then writes the post from what the video shows. Use when the user wants to show off, launch, share or post a project, make a demo video or GIF of their app, or write a LinkedIn/X post about a repo.
---

# repo2reel

You turn the user's project into (1) short demo videos in every social format and (2) a post that describes exactly what the videos show. The CLI does the recording and rendering. You do the thinking: which flows to show, the captions, and the post.

## Before you start

1. Run `npx repo2reel doctor`. It checks Node 18.17+, ffmpeg and Chromium.
   - No ffmpeg: tell the user how to install it for their OS (`brew install ffmpeg`, `sudo apt install ffmpeg`, `winget install ffmpeg`). Ask before installing anything.
   - No Chromium: suggest `npx playwright install chromium`, or `browser: { channel: 'chrome' }` in the config if Google Chrome is installed. Ask before installing.
2. Find out how the app runs (README, package.json scripts, composer.json, docker compose). If it needs a database, seed data or a login, plan for it (see "Data and login" in [references/scenes.md](references/scenes.md)).

## Workflow

1. **Understand the product.** Read the README and the main pages/routes. List the 2 to 4 moments that make someone want it: the core action, the "aha" result, one thing that looks good. Skip settings, auth screens, empty states and admin pages.
2. **Create the config.** Run `npx repo2reel init` (add `--device mobile` for a mobile-first app). Then edit `reel.config.mjs`:
   - `brand`: real project name, a one-line tagline in the user's words, repository URL, colors that match the app.
   - `scenes`: one scene per moment, 5 to 12 seconds each. Use stable selectors (roles, labels, data-testid) and the step reference in [references/scenes.md](references/scenes.md).
   - Captions: one short benefit per beat, 3 to 7 words, no jargon ("Add a task in one line", not "Task creation modal").
3. **Record and render.** Run `npx repo2reel` (or `record` / `compose` / `post` separately; pass scene names to redo just one). A selector that fails stops the run with the step that broke: fix it and rerun that scene only.
4. **Check the result yourself.** Extract a few stills and look at them before showing the user:
   `ffmpeg -ss 3 -i reel/reel-4x5.mp4 -frames:v 1 /tmp/still.png`
   Look for: blank or loading screens, cut-off captions, the cursor hiding the action, a scene that shows nothing happening. Fix and rerun.
5. **Write the post.** Read `reel/post-brief.md` (facts collected by the CLI) and follow [references/post.md](references/post.md). Write `reel/post.en.md` (and `reel/post.pt.md` or another language if the user writes in it). Only mention what the video shows and what the README says. Never invent users, numbers or results.
6. **Hand it over.** Tell the user which file to upload where (LinkedIn feed: `reel-4x5.mp4`; Reels/Shorts: `reel-9x16.mp4`; README: `reel.gif`) and show the post. Do not post, publish or upload anything yourself unless the user explicitly asks.

## Rules

- Use demo data only. Never record real customer data, personal information, API keys or tokens. If the app shows them, seed fake data or skip that screen.
- Keep the whole reel under about 45 seconds. LinkedIn viewers decide in the first 3.
- Do not change the user's app code to make the demo work without asking. Prefer `prepare` steps, `setup()` or a query string.
- If something cannot be recorded (native app, hardware, paid API), say so and record what can be.
