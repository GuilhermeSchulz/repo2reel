const tasks = [
  { id: 1, title: 'Onboarding checklist', tag: 'feature', col: 'todo', who: 'Ana' },
  { id: 2, title: 'Fix login redirect loop', tag: 'bug', col: 'todo', who: 'Leo' },
  { id: 3, title: 'Dark mode palette', tag: 'design', col: 'todo', who: 'Bia' },
  { id: 4, title: 'Export board to CSV', tag: 'feature', col: 'doing', who: 'You' },
  { id: 5, title: 'Empty state illustrations', tag: 'design', col: 'doing', who: 'Bia' },
  { id: 6, title: 'Keyboard shortcuts', tag: 'feature', col: 'done', who: 'Leo' },
  { id: 7, title: 'Crash on empty title', tag: 'bug', col: 'done', who: 'Ana' }
]
const activity = [
  ['Leo', 'closed', 'Keyboard shortcuts', '2h ago'],
  ['Ana', 'fixed', 'Crash on empty title', '5h ago'],
  ['Bia', 'started', 'Empty state illustrations', 'yesterday'],
  ['You', 'started', 'Export board to CSV', 'yesterday'],
  ['Ana', 'opened', 'Onboarding checklist', '2 days ago']
]
const next = { todo: 'doing', doing: 'done', done: 'done' }
let filter = 'all'
let nextId = 8
const $ = (s) => document.querySelector(s)

function render() {
  for (const col of ['todo', 'doing', 'done']) {
    const ul = $(`.col[data-col=${col}] ul`)
    const items = tasks.filter((t) => t.col === col)
    $(`.col[data-col=${col}] .n`).textContent = items.length
    const keep = new Set(items.map((t) => String(t.id)))
    for (const li of [...ul.children]) if (!keep.has(li.dataset.id)) li.remove()
    for (const t of items) {
      let li = ul.querySelector(`[data-id="${t.id}"]`)
      if (!li) {
        li = document.createElement('li')
        li.className = 'task'
        li.dataset.id = t.id
        li.innerHTML = `<div class="t"></div><div class="meta"><span class="tag"></span><span class="who"></span><span class="move"></span></div>`
        li.addEventListener('click', () => move(t.id))
        ul.appendChild(li)
      }
      li.querySelector('.t').textContent = t.title
      li.querySelector('.tag').className = `tag ${t.tag}`
      li.querySelector('.tag').textContent = t.tag
      li.querySelector('.who').textContent = t.who
      li.querySelector('.move').textContent = col === 'done' ? '✓' : '→'
      li.classList.toggle('hidden', filter !== 'all' && t.tag !== filter)
    }
  }
  $('#count-open').textContent = tasks.filter((t) => t.col !== 'done').length
  $('#count-done').textContent = tasks.filter((t) => t.col === 'done').length
  $('#velocity').textContent = tasks.filter((t) => t.col === 'done').length + 9
  $('.activity').innerHTML = activity.slice(0, 6).map(([who, what, title, when]) =>
    `<li><b>${who}</b> ${what} <span>“${title}”</span><span class="muted" style="margin:0 0 0 auto">${when}</span></li>`).join('')
}

function toast(msg) {
  const el = $('.toast')
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => el.classList.remove('show'), 1800)
}

function move(id) {
  const t = tasks.find((x) => x.id === id)
  if (!t || t.col === 'done') return
  t.col = next[t.col]
  activity.unshift(['You', t.col === 'done' ? 'closed' : 'started', t.title, 'just now'])
  const li = document.querySelector(`[data-id="${id}"]`)
  li?.remove()
  render()
  toast(t.col === 'done' ? `Done: ${t.title} 🎉` : `Moved to In progress`)
}

$('#add').addEventListener('submit', (e) => {
  e.preventDefault()
  const title = $('#new-task').value.trim()
  if (!title) return
  tasks.unshift({ id: nextId++, title, tag: $('#new-tag').value, col: 'todo', who: 'You' })
  activity.unshift(['You', 'opened', title, 'just now'])
  $('#new-task').value = ''
  render()
  toast('Task added')
})

for (const chip of document.querySelectorAll('.chip')) {
  chip.addEventListener('click', () => {
    filter = chip.dataset.filter
    document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip))
    render()
  })
}

const days = [['Mon', 3], ['Tue', 5], ['Wed', 2], ['Thu', 6], ['Fri', 4], ['Sat', 1], ['Sun', 2]]
$('.chart').innerHTML = days.map(([d, n]) => `<div class="bar" style="height:${n * 14 + 10}%"><span>${d}</span></div>`).join('')
render()
