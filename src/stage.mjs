import { existsSync } from 'node:fs'
import path from 'node:path'

/** Output canvases. `top` is the caption band above the device, `bottom` the margin below. */
export const LAYOUTS = {
  '4x5': { id: '4x5', W: 1080, H: 1350, top: 250, bottom: 90, side: 56, size: 50 },
  '1x1': { id: '1x1', W: 1080, H: 1080, top: 190, bottom: 60, side: 56, size: 44 },
  '9x16': { id: '9x16', W: 1080, H: 1920, top: 330, bottom: 200, side: 56, size: 58 },
  '16x9': { id: '16x9', W: 1920, H: 1080, top: 170, bottom: 60, side: 120, size: 50 }
}

const even = (n) => Math.round(n / 2) * 2

/**
 * Where the device goes on a canvas.
 * Returns the frame image box (with room for the shadow) and the screen hole inside it.
 */
export function placeDevice(L, device, screenW, screenH) {
  const availW = L.W - 2 * L.side
  const availH = L.H - L.top - L.bottom
  let geo
  if (device === 'mobile') {
    // Phone: bezel around the screen, rounded.
    const h = availH - 24
    const w = (h * screenW) / screenH
    const sw = Math.min(w, availW - 24)
    const sh = (sw * screenH) / screenW
    const bez = Math.round(sw * 0.035)
    geo = { sw: even(sw), sh: even(sh), bezL: bez, bezT: bez, bezR: bez, bezB: bez, radius: Math.round(sw * 0.075) }
  } else {
    // Browser window: title bar on top, thin border.
    const bar = (w) => Math.round(w * 0.034)
    let sw = availW
    let sh = (sw * screenH) / screenW
    if (sh + bar(sw) > availH) {
      sh = availH - bar(availW)
      sw = (sh * screenW) / screenH
    }
    const t = bar(sw)
    geo = { sw: even(sw), sh: even(sh), bezL: 1, bezT: t, bezR: 1, bezB: 1, radius: Math.round(sw * 0.012) }
  }
  const devW = geo.sw + geo.bezL + geo.bezR
  const devH = geo.sh + geo.bezT + geo.bezB
  const pad = Math.round(Math.max(devW, devH) * 0.06) // shadow room
  const blockH = L.top + devH
  const y0 = Math.max(0, Math.round((L.H - L.bottom - blockH) / 2))
  return {
    ...geo,
    pad,
    frameW: even(devW + 2 * pad),
    frameH: even(devH + 2 * pad),
    x: Math.round((L.W - devW) / 2) - pad,
    y: y0 + L.top - pad,
    holeX: pad + geo.bezL,
    holeY: pad + geo.bezT,
    captionTop: y0,
    captionH: L.top
  }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Renders background and device frame PNGs with Chromium (crisp shadows and rounded corners). */
export async function renderStage(browser, { dir, L, device, geo, brand, urlText }) {
  const bg = path.join(dir, `.bg-${L.id}.png`)
  const frame = path.join(dir, `.frame-${L.id}-${device}-${geo.frameW}x${geo.frameH}.png`)
  const mask = path.join(dir, `.mask-${L.id}-${device}-${geo.sw}x${geo.sh}.png`)
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  try {
    if (!existsSync(bg)) {
      const [c0, c1] = brand.background
      await page.setViewportSize({ width: L.W, height: L.H })
      await page.setContent(`<html><body style="margin:0;width:${L.W}px;height:${L.H}px;
        background:radial-gradient(ellipse at 20% 0%, ${c1} 0%, transparent 60%),
        radial-gradient(ellipse at 100% 100%, ${brand.accent}55 0%, transparent 55%),
        linear-gradient(160deg, ${c0}, ${c1})"></body></html>`)
      await page.screenshot({ path: bg })
    }
    if (!existsSync(frame)) {
      await page.setViewportSize({ width: geo.frameW, height: geo.frameH })
      const shadow = `0 ${Math.round(geo.pad * 0.35)}px ${Math.round(geo.pad * 0.9)}px rgba(0,0,0,.45)`
      const w = geo.sw + geo.bezL + geo.bezR
      const h = geo.sh + geo.bezT + geo.bezB
      const body = device === 'mobile'
        ? `<div style="position:absolute;left:${geo.pad}px;top:${geo.pad}px;width:${w}px;height:${h}px;box-sizing:border-box;
             border:${geo.bezL}px solid #0b0f19;border-radius:${geo.radius + geo.bezL}px;box-shadow:${shadow},inset 0 0 0 1px #2a3142"></div>`
        : `<div style="position:absolute;left:${geo.pad}px;top:${geo.pad}px;width:${w}px;height:${h}px;box-sizing:border-box;
             border-radius:${geo.radius}px;box-shadow:${shadow};border:1px solid rgba(0,0,0,.25);overflow:hidden">
             <div style="height:${geo.bezT - 1}px;background:linear-gradient(#f3f4f6,#e5e7eb);border-bottom:1px solid #d1d5db;
               display:flex;align-items:center;gap:${Math.round(geo.bezT * 0.22)}px;padding:0 ${Math.round(geo.bezT * 0.5)}px;box-sizing:border-box">
               ${['#ff5f57', '#febc2e', '#28c840'].map((c) => `<span style="width:${Math.round(geo.bezT * 0.3)}px;height:${Math.round(geo.bezT * 0.3)}px;border-radius:50%;background:${c}"></span>`).join('')}
               <div style="margin:0 auto;transform:translateX(-${Math.round(geo.bezT * 0.6)}px);width:46%;height:${Math.round(geo.bezT * 0.56)}px;border-radius:${Math.round(geo.bezT * 0.3)}px;
                 background:#fff;color:#6b7280;font:${Math.round(geo.bezT * 0.34)}px Inter,'Segoe UI',system-ui,sans-serif;display:flex;align-items:center;justify-content:center;
                 white-space:nowrap;overflow:hidden">${esc(urlText)}</div>
             </div>
           </div>`
      await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`)
      await page.screenshot({ path: frame, omitBackground: true })
    }
    if (!existsSync(mask)) {
      // White where the screen shows: rounded like the device's inner corners.
      const r = device === 'mobile' ? `${geo.radius}px` : `0 0 ${geo.radius}px ${geo.radius}px`
      await page.setViewportSize({ width: geo.sw, height: geo.sh })
      await page.setContent(`<html><body style="margin:0;background:#000"><div style="width:${geo.sw}px;height:${geo.sh}px;background:#fff;border-radius:${r}"></div></body></html>`)
      await page.screenshot({ path: mask })
    }
  } finally {
    await page.close()
  }
  return { bg, frame, mask }
}
