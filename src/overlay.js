// Injected into every recorded page (context.addInitScript).
// Draws a cursor (desktop) or a finger dot (mobile) and a click ripple.
// It never changes the site: every element is pointer-events:none on top.
;(() => {
  if (window.__reel) return
  const state = { x: -100, y: -100, el: null, mode: 'pointer', visible: false }

  const POINTER_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">' +
    '<path d="M6 3 L6 22 L11 17.5 L14.5 25 L18 23.5 L14.5 16 L21 16 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'

  function ensure() {
    if (state.el && state.el.isConnected) return state.el
    const el = document.createElement('div')
    el.setAttribute('data-reel-overlay', '')
    const finger = state.mode === 'finger'
    Object.assign(el.style, {
      position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none',
      width: finger ? '36px' : '28px', height: finger ? '36px' : '28px',
      marginLeft: finger ? '-18px' : '-6px', marginTop: finger ? '-18px' : '-3px',
      transform: `translate(${state.x}px, ${state.y}px)`, opacity: state.visible ? '1' : '0',
      transition: 'opacity 180ms', willChange: 'transform'
    })
    if (finger) {
      Object.assign(el.style, {
        borderRadius: '50%', background: 'rgba(255,255,255,.6)',
        border: '2px solid rgba(17,17,17,.55)', boxShadow: '0 2px 10px rgba(0,0,0,.25)'
      })
    } else {
      el.innerHTML = POINTER_SVG
      el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,.35))'
    }
    ;(document.body || document.documentElement).appendChild(el)
    state.el = el
    return el
  }

  function ripple(x, y, color) {
    const r = document.createElement('div')
    Object.assign(r.style, {
      position: 'fixed', left: `${x}px`, top: `${y}px`, width: '18px', height: '18px',
      marginLeft: '-9px', marginTop: '-9px', borderRadius: '50%',
      border: `3px solid ${color}`, zIndex: '2147483646', pointerEvents: 'none'
    })
    ;(document.body || document.documentElement).appendChild(r)
    r.animate(
      [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(4)', opacity: 0 }],
      { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)' }
    ).onfinish = () => r.remove()
  }

  // No scrollbars in the video.
  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync('html{scrollbar-width:none}::-webkit-scrollbar{display:none}')
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  } catch {}

  window.__reel = {
    accent: 'rgba(249,115,22,.9)',
    setMode(mode) {
      if (mode === state.mode) return
      state.mode = mode
      state.el?.remove()
      state.el = null
    },
    /** Puts the cursor at (x, y) right now. The recorder calls this once per frame. */
    place(x, y) {
      state.x = x; state.y = y; state.visible = true
      const el = ensure()
      el.style.opacity = '1'
      el.style.transform = `translate(${x}px, ${y}px)`
    },
    press() {
      const el = ensure()
      el.animate([{ scale: 1 }, { scale: 0.82 }, { scale: 1 }], { duration: 220 })
      ripple(state.x, state.y, this.accent)
    },
    hide() { state.visible = false; if (state.el) state.el.style.opacity = '0' },
    position() { return { x: state.x, y: state.y, visible: state.visible } }
  }
})()
