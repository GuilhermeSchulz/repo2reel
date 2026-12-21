import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalize } from '../src/config.mjs'
import { LAYOUTS, placeDevice } from '../src/stage.mjs'

test('config defaults', () => {
  const cfg = normalize({ app: { url: 'http://localhost:3000' }, scenes: [{ steps: [] }] }, '/tmp/x')
  assert.equal(cfg.device, 'desktop')
  assert.equal(cfg.fps, 60)
  assert.equal(cfg.scenes[0].name, 'scene-1')
  assert.deepEqual(cfg.formats, ['4x5', '9x16', '1x1', '16x9', 'gif'])
})

test('config needs an app and scenes', () => {
  assert.throws(() => normalize({ scenes: [{}] }, '/tmp'), /app\.url/)
  assert.throws(() => normalize({ app: { url: 'http://x' } }, '/tmp'), /no scenes/)
})

test('device fits inside every layout', () => {
  for (const L of Object.values(LAYOUTS)) {
    for (const [device, w, h] of [['desktop', 1920, 1200], ['mobile', 780, 1688]]) {
      const g = placeDevice(L, device, w, h)
      assert.ok(g.x + g.pad >= 0 && g.x + g.frameW - g.pad <= L.W, `${L.id} ${device} width`)
      assert.ok(g.y + g.frameH - g.pad <= L.H, `${L.id} ${device} height`)
      assert.equal(g.sw % 2, 0)
      assert.ok(Math.abs(g.sw / g.sh - w / h) < 0.01)
    }
  }
})
