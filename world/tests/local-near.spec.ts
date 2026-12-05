/**
 * local-near: looking down on foot with a headset's field of view.
 *
 * On a Quest 3 (2026-11-26, toming) the bottom edge of the view showed the background, fixed
 * to the view, when looking at the feet: the engine cut away the ground nearer than its near
 * plane (1 m outside the cockpit), and a headset sees far enough down for the ground at the
 * edge to come nearer than that.  A desktop window does not (about 35 deg below the axis), so
 * this widens the camera to a headset's 110 deg (?ysfxfov=110), pitches down and counts, in
 * the bottom quarter of the picture, pixels that are neither the apron's grey nor the grass.
 */
import { expect, test } from '@playwright/test'
import { waitForBeacon, watchBeacon } from './helpers'

test('looking down with a headset-wide view: the ground reaches the bottom edge', async ({ page }) => {
  test.setTimeout(180_000)
  await watchBeacon(page)
  await page.goto('http://localhost:5173/?ysfxfov=110')
  await waitForBeacon(page, (x) => !!x.net && x.net.ready && !!x.lobby && x.lobby[0] > 10 && x.load?.stage === 'ready', 120_000, 'ready')
  await page.mouse.click(640, 360)
  await page.waitForTimeout(500)
  // Pitch down about 60 degrees (the host turns 0.115 deg per pixel), in small steps.
  for (let i = 0; i < 26; i++) { await page.mouse.move(640, 360 + (i + 1) * 20, { steps: 2 }); await page.waitForTimeout(30) }
  await page.waitForTimeout(800)
  const b = await waitForBeacon(page, (x) => !!x.cam, 5_000, 'cam')
  const q = b.cam!.quat
  // y of the camera's forward (-z) axis, from its quaternion [x, y, z, w]
  const fwdY = -2 * (q[1] * q[2] - q[3] * q[0])
  const pitch = Math.asin(Math.max(-1, Math.min(1, fwdY)))
  const probe = await waitForBeacon(page, (x) => /手前-奥/.test(x.gauge?.probe ?? ''), 20_000, 'probe').then((x) => x.gauge.probe).catch(() => '(this engine does not report its near and far planes)')
  const shot = process.env.YSFX_SHOT ?? test.info().outputPath('near.png')
  const png = await page.screenshot({ path: shot })
  // Count in the bottom quarter, on the page itself (a canvas decodes the PNG).
  const share = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0)
    const y0 = Math.floor(img.height * 0.75), d = g.getImageData(0, y0, img.width, img.height - y0).data
    let odd = 0, n = 0
    for (let i = 0; i < d.length; i += 16) { // every fourth pixel
      const r = d[i], gg = d[i + 1], bb = d[i + 2]; n++
      const grey = Math.abs(r - gg) < 18 && Math.abs(gg - bb) < 18
      const grass = gg > r + 20 && gg > bb + 10
      if (!grey && !grass) odd++
    }
    return odd / n
  }, png.toString('base64'))
  console.log(`[near] pitch ${(pitch * 180 / Math.PI).toFixed(0)} deg eye ${b.ground?.cam?.toFixed(2)} m above the ground; bottom quarter neither grey nor grass: ${(share * 100).toFixed(1)}%; ${probe}`)
  expect(pitch * 180 / Math.PI).toBeLessThan(-30)
  if (process.env.YSFX_NEAR_EXPECT_GAP !== '1') expect(share).toBeLessThan(0.02)
})
