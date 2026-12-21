# Writing scenes

A scene is one short clip: the page opens at `url`, recording starts, the steps run, recording stops.

```js
// reel.config.mjs
export default {
  app: { url: 'http://localhost:5173', start: 'npm run dev' }, // or { serve: './dist' } for a static build
  device: 'desktop',            // 'desktop' = browser window, 'mobile' = phone frame
  brand: { title: 'Taskboard', tagline: 'A tiny kanban board', url: 'github.com/you/taskboard',
           accent: '#6366f1', background: ['#1e1b4b', '#4338ca'], cta: 'Star it on GitHub' },
  formats: ['4x5', '9x16', '1x1', '16x9', 'gif'],    // also 'screen' (no frame)
  scenes: [
    {
      name: 'add-task',            // file names: add-task-4x5.mp4 ...
      title: 'Plan your sprint',   // optional title card before the clip
      caption: 'Add a task in one line',
      url: '/board',
      prepare: [{ click: 'text=Accept cookies' }],  // runs before recording starts
      steps: [
        { type: 'Ship the landing page', into: '#new-task' },
        { press: 'Enter', after: 1200 },
        { caption: 'Move it forward with one click' },
        { click: { text: 'Ship the landing page' } }
      ]
    }
  ]
}
```

## Steps

| Step | What it does |
|---|---|
| `{ goto: '/path' }` | Navigates (relative to `app.url`) |
| `{ click: target }` / `{ tap: target }` | Cursor glides to the target, shows a ripple, clicks |
| `{ hover: target }` | Cursor glides and hovers |
| `{ type: 'text', into: target }` | Clicks the field and types like a person |
| `{ fill: target, with: 'text' }` | Fills instantly (no typing animation) |
| `{ press: 'Enter' }` | Presses a key |
| `{ select: target, value: 'bug' }` | Picks an option in a `<select>` |
| `{ scroll: 600 }` / `{ scroll: -300 }` | Smooth scroll by pixels (60 fps, frame by frame) |
| `{ scroll: target }` | Smooth scroll until the target is centered |
| `{ scroll: 'bottom' }` / `{ scroll: 'top' }` | Smooth scroll to the end / start |
| `{ scroll: 400, within: '.list' }` | Scroll inside a scrollable element |
| `{ wait: 800 }` | Pause (milliseconds of final video) |
| `{ waitFor: target }` | Wait until something is visible (not shown as a pause) |
| `{ caption: 'Text' }` / `{ caption: null }` | Change or clear the caption from here on |
| `{ run: async ({ page, rec, baseURL }) => {} }` | Anything else, with the Playwright page and the recorder |

Most steps accept `after: ms` (pause after the action) and scroll accepts `ms` (duration).

## Targets

- A string is a Playwright selector: `'#id'`, `'.class'`, `'text=Save'`, `'[data-testid=card]'`, `'role=button[name="Save"]'`.
- Or an object: `{ role: 'button', name: 'Save' }`, `{ text: 'Paçoca' }`, `{ label: 'Email' }`, `{ placeholder: 'Search' }`, `{ testId: 'pet-card' }`. Add `exact: true` to match exactly.
- The first match is used. Prefer roles, labels and test ids over CSS classes that change.

## Data and login

- **Seed data:** `setup: async ({ baseURL, browser }) => { ... }` runs once before all scenes. Call your API with `fetch`, or run a seed command with `child_process`. Whatever it returns is passed to every step's `run` and to `storageState`.
- **Logged in scenes:** set `storageState` on the scene, either a path to a Playwright storage file or a function `async (shared) => state`. Or log in inside `prepare`, which runs before the recording starts.
- **Mobile apps:** `device: 'mobile'` uses a 390x844 viewport. Responsive web apps look like a phone app inside the frame.

## Pacing

- 5 to 12 seconds per scene, 2 to 4 scenes. The reel adds an intro card, slides between scenes and an outro card.
- One caption per idea. A caption needs at least about 1.5 s on screen to be read.
- `slow: 2` (default) records the page in slow motion and speeds it back up, so weak machines still get 60 fps. Use `slow: 1` if the app has JavaScript timers that look wrong.

## Troubleshooting

- **Selector timeout:** the error names the step. Open the page, find a stable selector, rerun only that scene: `npx repo2reel record add-task && npx repo2reel compose`.
- **Blank first frames:** add `{ waitFor: '.content' }` as the first step, or put it in `prepare`.
- **Text too small in 4:5 or 9:16 with desktop:** use `viewport: { width: 1100, height: 760 }` or record a `mobile` version too (`--device mobile --out reel-mobile`).
- **Fonts:** captions are drawn by the browser in Inter if installed, else the system's bold sans-serif. Set `brand.font` to any installed font family, e.g. `brand: { font: '"Poppins", sans-serif' }`.
