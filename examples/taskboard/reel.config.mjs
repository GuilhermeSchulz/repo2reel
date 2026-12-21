// Example config: records the bundled Taskboard app.
// Run from the repo root: npx repo2reel --config examples/taskboard/reel.config.mjs
export default {
  app: { serve: './app' },
  device: 'desktop',
  out: './reel',
  brand: {
    title: 'Taskboard',
    tagline: 'A tiny kanban board, recorded by repo2reel',
    url: 'github.com/you/taskboard',
    accent: '#6366f1',
    background: ['#1e1b4b', '#4338ca']
  },
  scenes: [
    {
      name: 'add-task',
      caption: 'Add a task in one line',
      steps: [
        { wait: 600 },
        { type: 'Ship the landing page', into: '#new-task' },
        { select: '#new-tag', value: 'feature' },
        { press: 'Enter', after: 1200 },
        { caption: 'Move it forward with one click' },
        { click: { text: 'Ship the landing page' }, after: 1000 },
        { click: { text: 'Export board to CSV' }, after: 1400 }
      ]
    },
    {
      name: 'filters',
      caption: 'Filter the board by tag',
      steps: [
        { wait: 500 },
        { click: { role: 'button', name: 'Bugs' }, after: 900 },
        { click: { role: 'button', name: 'Design' }, after: 900 },
        { click: { role: 'button', name: 'All' }, after: 700 }
      ]
    },
    {
      name: 'insights',
      caption: 'See how the sprint is going',
      steps: [
        { wait: 500 },
        { scroll: '#stats', after: 800 },
        { caption: 'Every change shows up in the activity feed' },
        { scroll: 'bottom', after: 1200 },
        { scroll: 'top' }
      ]
    }
  ]
}
