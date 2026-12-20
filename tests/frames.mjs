import { chromium } from 'playwright'
import { preview } from 'vite'
const s = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const phone of [true, false]) {
    const p = await b.newPage({
      hasTouch: phone,
      viewport: phone ? { width: 844, height: 390 } : { width: 1366, height: 768 },
    })
    await p.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype
      let calls = 0,
        tris = 0
      const results = (window.samples = [])
      for (const [name, j, k] of [
        ['drawElements', 1],
        ['drawElementsInstanced', 1, 4],
        ['drawArrays', 2],
        ['drawArraysInstanced', 2, 3],
      ]) {
        const f = gl[name]
        gl[name] = function (...args) {
          calls++
          tris += (args[j] * (k ? args[k] : 1)) / 3
          return f.apply(this, args)
        }
      }
      function loop(now) {
        if (calls) results.push([now, calls, tris])
        calls = tris = 0
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    })
    await p.goto(s.resolvedUrls.local[0])
    await p.locator('[data-act="new"]').click()
    await p.fill('#seed', 'shapla-1822')
    await p.locator('[data-act="begin"]').click()
    await p.waitForSelector('[data-name="Place sign"]')
    const bytes = await p.evaluate(() =>
      [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].reduce(
        (sum, item) => sum + item.encodedBodySize,
        0,
      ),
    )
    console.log('Initial page resources', bytes, 'bytes')
    await p.waitForTimeout(2600)
    await p.keyboard.down('ArrowUp')
    await p.waitForTimeout(5500)
    await p.keyboard.up('ArrowUp')
    const result = await p.evaluate(() => {
      const frames = window.samples.slice(4),
        c = document.querySelector('canvas').getContext('webgl2'),
        ext = c.getExtension('WEBGL_debug_renderer_info')
      return {
        draws: Math.max(...frames.map((f) => f[1])),
        triangles: Math.round(Math.max(...frames.map((f) => f[2]))),
        fps: Math.round(((frames.length - 1) * 1000) / (frames.at(-1)[0] - frames[0][0])),
        renderer: ext && c.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      }
    })
    console.log(phone ? 'touch' : 'desktop', result)
    await p.close()
  }
} finally {
  await b.close()
  await s.close()
}
