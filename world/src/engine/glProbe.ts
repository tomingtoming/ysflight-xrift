/**
 * glProbe — reads back, from the context itself, state that decides whether
 * things near the ground are hidden by it: the depth buffer the engine draws
 * into, and the z-offset uniforms of every engine program.
 *
 * Why: on a Quest 3 the kiosk's preview aircraft sinks into the apron when
 * seen from above, more the higher the viewer (2026-11-15); a desktop GPU
 * does not show it, in a flat window or in an emulated XR session.  One
 * candidate is a z-offset that belongs to the point-sprite program (runway
 * lights, -0.01) ending up on a program that draws the ground: Emscripten
 * numbers uniform locations in the driver's own order, per program.
 *
 * Also the near and far planes the scene was drawn with (2026-12-05: the
 * walking view's near plane went from 1 m to 0.3 m in VR; a depth problem
 * that scales with distance squared over near would get about three times
 * worse, so the panel shows which one a photo was taken with).
 *
 * Every read is a synchronous round trip, so this runs once in a few
 * seconds, right after an engine draw while the engine's target is bound.
 */
import type { YsflightModule } from './types'

interface GlRuntime { programs: Array<WebGLProgram | null> }

export function probeGl(m: YsflightModule, gl: WebGL2RenderingContext): string {
  const parts: string[] = []
  try {
    parts.push(`深度 ${gl.getParameter(gl.DEPTH_BITS)}bit x${gl.getParameter(gl.SAMPLES)}`)
    const rt = (m as unknown as { GL?: GlRuntime }).GL
    const off: string[] = []
    let n = 0
    rt?.programs.forEach((p, id) => {
      if (!p) return
      const lu = gl.getUniformLocation(p, 'useZOffset')
      const lz = gl.getUniformLocation(p, 'zOffset')
      if (!lu && !lz) return
      n++
      const use = lu ? !!gl.getUniform(p, lu) : false
      const z = lz ? (gl.getUniform(p, lz) as number) : 0
      if (use || z !== 0) off.push(`${id}:${use ? '' : '('}${z.toPrecision(1)}${use ? '' : ')'}`)
    })
    parts.push(`Zずらし ${off.length}/${n}${off.length ? ' ' + off.join(' ') : ''}`)
    // The near and far planes the scene was drawn with, as the engine says (not the programs'
    // projection uniforms: those hold whichever pass drew last, a 0.1 m one on 2026-12-05).
    const sp = m._FsVrScenePlanesPointer?.()
    if (sp) parts.push(`手前-奥 ${+m.HEAPF32[sp >> 2].toPrecision(2)}-${Math.round(m.HEAPF32[(sp >> 2) + 1])}`)
  } catch (e) {
    parts.push(`probe failed: ${String(e).slice(0, 60)}`)
  }
  return parts.join('  ')
}
