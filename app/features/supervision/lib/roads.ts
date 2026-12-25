import type { Point } from './cityNodes'

export interface RoadPath { points: [number, number][]; at: number[]; length: number }

/** Tracé avec des virages arrondis, et la distance parcourue à chaque point. */
export function buildPath(corners: readonly Point[], radius = 1.5): RoadPath {
  const points: [number, number][] = [[...corners[0]!]]
  for (let i = 1; i < corners.length - 1; i++) {
    const p = corners[i - 1]!
    const c = corners[i]!
    const n = corners[i + 1]!
    const before = Math.hypot(c[0] - p[0], c[1] - p[1])
    const after = Math.hypot(n[0] - c[0], n[1] - c[1])
    const k = Math.min(radius, before / 2, after / 2)
    const start = [c[0] - (c[0] - p[0]) / before * k, c[1] - (c[1] - p[1]) / before * k] as const
    const end = [c[0] + (n[0] - c[0]) / after * k, c[1] + (n[1] - c[1]) / after * k] as const
    for (let j = 0; j <= 6; j++) {
      const t = j / 6
      const u = 1 - t
      points.push([
        u * u * start[0] + 2 * u * t * c[0] + t * t * end[0],
        u * u * start[1] + 2 * u * t * c[1] + t * t * end[1],
      ])
    }
  }
  points.push([...corners[corners.length - 1]!])
  const at = [0]
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]))
  }
  return { points, at, length: at[at.length - 1]! }
}

/** Décalage vers la voie de droite : aller et retour ne se traversent pas. */
const LANE = 0.62

/** Position et cap à la fraction `progress` (0 à 1) du trajet. */
export function pointOn(path: RoadPath, progress: number): { x: number; z: number; heading: number } {
  const target = Math.max(0, Math.min(1, progress)) * path.length
  let i = 1
  while (i < path.at.length - 1 && path.at[i]! < target) i++
  const a = path.points[i - 1]!
  const b = path.points[i]!
  const span = path.at[i]! - path.at[i - 1]! || 1
  const t = (target - path.at[i - 1]!) / span
  const dx = (b[0] - a[0]) / span
  const dz = (b[1] - a[1]) / span
  return {
    x: a[0] + (b[0] - a[0]) * t - dz * LANE,
    z: a[1] + (b[1] - a[1]) * t + dx * LANE,
    heading: Math.atan2(dx, dz),
  }
}
