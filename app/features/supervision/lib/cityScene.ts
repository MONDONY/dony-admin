/* eslint-disable no-unused-vars -- la règle compte les paramètres des types de fonction */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CITY_NODES, CITY_ROADS, roadOf, type NodeId, type NodeTone } from './cityNodes'
import { buildPath, pointOn, type RoadPath } from './roads'
import type { Leg } from './exchangePath'
import type { ServiceId } from '@/features/supervision/types/index'

/**
 * La ville en 3D. Elle ne sait rien du serveur : on lui donne la couleur de chaque bâtiment
 * (`setTones`) et les appels observés (`drive`), elle dessine. Couleurs unies, sans dégradé.
 */
export interface CityOptions {
  dark: boolean
  /** Faux si la personne demande moins de mouvement : ni camionnettes, ni caméra animée. */
  motion: boolean
  onSelect: (_id: NodeId) => void
  /** Remplacé dans les tests, où WebGL n'existe pas. */
  createRenderer?: (_canvas: HTMLCanvasElement) => CityRenderer
}

export type CityRenderer = Pick<THREE.WebGLRenderer, 'setSize' | 'setPixelRatio' | 'render' | 'dispose'>
export interface ScreenPoint { x: number; y: number; visible: boolean }

const DAY = {
  sky: 0xdbe6ff, ground: 0xdbe6ff, block: 0xecf2ff, line: 0xffffff, road: 0xb9cbfa, wall: 0xffffff,
  side: 0xcfdcfb, glass: 0x3d72ff, leaf: 0x3fae7c, trunk: 0x9a6b48, above: 0xffffff, below: 0xb9c9f5, ambient: 0.56, sun: 0.52,
}
const NIGHT: typeof DAY = {
  sky: 0x0b1530, ground: 0x0f1b3b, block: 0x15244c, line: 0x3a549c, road: 0x20346a, wall: 0xb9c6ea,
  side: 0x7f92c9, glass: 0x6f92ff, leaf: 0x2b7d5c, trunk: 0x6e4a31, above: 0xbccbff, below: 0x1a2a5c, ambient: 0.6, sun: 0.46,
}
type Themed = Exclude<keyof typeof DAY, 'sky' | 'above' | 'below' | 'ambient' | 'sun'>

const PLATE: Record<'day' | 'night', Record<NodeTone, number>> = {
  day: { ok: 0xffffff, warn: 0xf7d998, bad: 0xf09aa5, idle: 0xc9d2e6 },
  night: { ok: 0x1d2f60, warn: 0x6b4d12, bad: 0x7a1c2c, idle: 0x2b3142 },
}
const BLUE = 0x0b5fff
const PALE = 0x8ea9e8
const PALE_GOLD = 0xf7d998
const BLUE_DEEP = 0x083cab
const INK = 0x041d54
const TERRA = 0xd96a3a
const TERRA_LIGHT = 0xea9468
const RED = 0xdb2f45
const GOLD = 0xf5b52e
const AMBER = 0xe8a23b
const CARDBOARD = 0xe0b07a

const FLOOR = 0.35
const SPEED = 10
/** Au-delà, les camionnettes se chevauchent et ne disent rien de plus. */
export const MAX_VANS_PER_SERVICE = 4
export const MAX_VANS = 28
/** Milieu de la ville : la rangée du fond et la colonne de droite la décalent. */
const HOME_CENTER = new THREE.Vector3(4.5, 0, -6)
const HOME_DIRECTION = new THREE.Vector3(0.3, 0.84, 1).normalize()

interface VanLeg {
  path: RoadPath
  color: number
  /** Étape déduite : la camionnette y est à demi transparente. */
  ghost: boolean
  /** L'échange a échoué au bout de ce tronçon. */
  fails: boolean
  bell: boolean
}

interface Van {
  group: THREE.Group
  body: THREE.MeshLambertMaterial
  legs: VanLeg[]
  /** Camionnette du serveur, qui part quand celle-ci est arrivée. */
  relay: VanLeg[]
  scale: number
  leg: number
  progress: number
  delay: number
  hold: number
}

interface Building {
  group: THREE.Group
  plate: THREE.MeshLambertMaterial
  outline: THREE.LineBasicMaterial
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  tone: NodeTone
  size: number
}

type Draw = (_g: CanvasRenderingContext2D, _w: number, _h: number) => void

export function createCity(canvas: HTMLCanvasElement, options: CityOptions) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 600)
  const renderer = options.createRenderer?.(canvas) ?? defaultRenderer(canvas)
  // Téléphone : un peu moins de points et d'ombres, pour la batterie et la fluidité.
  const small = window.innerWidth < 640
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2))

  const themed = {} as Record<Themed, THREE.MeshLambertMaterial>
  for (const key of ['ground', 'block', 'line', 'road', 'wall', 'side', 'glass', 'leaf', 'trunk'] as Themed[]) {
    themed[key] = new THREE.MeshLambertMaterial({ color: DAY[key] })
  }
  const plain = new Map<number, THREE.MeshLambertMaterial>()
  const paint = (c: number | Themed) => {
    if (typeof c === 'string') return themed[c]
    let material = plain.get(c)
    if (!material) plain.set(c, material = new THREE.MeshLambertMaterial({ color: c }))
    return material
  }

  const ambient = new THREE.HemisphereLight()
  const sun = new THREE.DirectionalLight(0xffffff)
  sun.position.set(-30, 58, 34)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.05
  Object.assign(sun.shadow.camera, { left: -60, right: 62, top: 56, bottom: -46, near: 5, far: 170 })
  scene.add(ambient, sun, sun.target)

  /* ---- formes de base ---- */
  const cubeGeometry = new THREE.BoxGeometry(1, 1, 1)
  function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent: THREE.Object3D, shadow = true): T {
    o.position.set(x, y, z)
    o.castShadow = shadow
    o.receiveShadow = true
    parent.add(o)
    return o
  }
  function box(parent: THREE.Object3D, w: number, h: number, d: number, c: number | Themed | THREE.Material, x: number, y: number, z: number, shadow = true) {
    const m = new THREE.Mesh(cubeGeometry, c instanceof THREE.Material ? c : paint(c))
    m.scale.set(w, h, d)
    return place(m, x, y + h / 2, z, parent, shadow)
  }
  const cylinder = (parent: THREE.Object3D, top: number, bottom: number, h: number, c: number | Themed, x: number, y: number, z: number, sides = 28) =>
    place(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), paint(c)), x, y + h / 2, z, parent)
  function rounded(w: number, h: number, r: number) {
    const s = new THREE.Shape()
    const x = -w / 2
    const y = -h / 2
    s.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
    s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
    s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
    s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
    return s
  }
  const extrude = (shape: THREE.Shape, depth: number, c: number | Themed | THREE.Material) =>
    new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }), c instanceof THREE.Material ? c : paint(c))
  function slab(parent: THREE.Object3D, w: number, d: number, h: number, r: number, c: number | Themed | THREE.Material, x: number, y: number, z: number, shadow = true) {
    const m = extrude(rounded(w, d, r), h, c)
    m.rotation.x = -Math.PI / 2
    return place(m, x, y, z, parent, shadow)
  }
  function prism(parent: THREE.Object3D, points: [number, number][], depth: number, c: number | Themed, x: number, y: number, z: number) {
    return place(extrude(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), depth, c), x, y, z, parent)
  }
  function picture(w: number, h: number, draw: Draw) {
    const source = document.createElement('canvas')
    source.width = w
    source.height = h
    const g = source.getContext('2d')
    if (g) draw(g, w, h)
    const texture = new THREE.CanvasTexture(source)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }
  function sticker(parent: THREE.Object3D, w: number, h: number, texture: THREE.Texture, x: number, y: number, z: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true }))
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  const pill = (g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number, r: number) => {
    g.fillStyle = c
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  const write = (label: string, size: number, background?: string) => picture(512, 128, (g, w, h) => {
    if (background) pill(g, background, 0, 0, w, h, 28)
    g.fillStyle = '#fff'
    g.font = `800 ${size}px "Hanken Grotesk", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(label, w / 2, h / 2 + 4)
  })

  /* ---- sol et routes ---- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), paint('ground'))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  slab(scene, 30, 13, 0.06, 1.4, 'block', 0.4, 0, 0, false)
  slab(scene, 24.5, 9.4, 0.06, 1.4, 'block', -2.2, 0, 17, false)

  const paths: Record<string, { out: RoadPath; back: RoadPath }> = {}
  const dashes = new Set<string>()
  for (const [id, corners] of Object.entries(CITY_ROADS)) {
    const out = buildPath(corners)
    paths[id] = { out, back: buildPath([...corners].reverse()) }
    out.points.forEach((p, i) => {
      const joint = new THREE.Mesh(new THREE.CircleGeometry(1.35, 20), paint('road'))
      joint.rotation.x = -Math.PI / 2
      place(joint, p[0], 0.088, p[1], scene, false)
      const q = out.points[i + 1]
      if (!q) return
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.05, 2.7), paint('road'))
      lane.rotation.set(-Math.PI / 2, 0, -Math.atan2(q[1] - p[1], q[0] - p[0]))
      place(lane, (p[0] + q[0]) / 2, 0.09, (p[1] + q[1]) / 2, scene, false)
    })
    for (let i = 1; i < corners.length; i++) {
      const [a, b] = [corners[i - 1]!, corners[i]!]
      const flat = a[1] === b[1]
      const [from, to] = flat ? [Math.min(a[0], b[0]), Math.max(a[0], b[0])] : [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
      // Clé par position : deux routes qui se recouvrent ne dessinent pas deux fois les tirets.
      for (let v = Math.ceil((from + 1.4) / 2) * 2; v < to - 1.3; v += 2) dashes.add(flat ? `${v},${a[1]},1` : `${a[0]},${v},0`)
    }
  }
  const dummy = new THREE.Object3D()
  const dashGeometry = new THREE.PlaneGeometry(1, 0.13).rotateX(-Math.PI / 2)
  const dashMesh = new THREE.InstancedMesh(dashGeometry, paint('line'), dashes.size)
  ;[...dashes].forEach((key, i) => {
    const [x, z, flat] = key.split(',').map(Number)
    dummy.position.set(x!, 0.11, z!)
    dummy.rotation.y = flat ? 0 : Math.PI / 2
    dummy.updateMatrix()
    dashMesh.setMatrixAt(i, dummy.matrix)
  })
  scene.add(dashMesh)

  /* ---- bâtiments ---- */
  const buildings = {} as Record<NodeId, Building>
  const moving: ((_dt: number, _t: number) => void)[] = []
  for (const n of CITY_NODES) {
    const group = new THREE.Group()
    group.position.set(n.x, 0, n.z)
    group.userData.node = n.id
    scene.add(group)
    const plate = new THREE.MeshLambertMaterial({ color: PLATE.day.idle })
    slab(group, n.w, n.d, FLOOR, 0.9, plate, 0, 0, 0, false)
    const outline = new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0 })
    group.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(rounded(n.w + 0.7, n.d + 0.7, 1.2).getPoints(8).map(p => new THREE.Vector3(p.x, 0.2, p.y))),
      outline,
    ))
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 56),
      new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.4
    group.add(ring)
    buildings[n.id] = { group, plate, outline, ring, tone: 'idle', size: Math.max(n.w, n.d) * 0.62 }
  }
  const at = (id: NodeId) => buildings[id].group
  const working = (id: NodeId) => buildings[id].tone !== 'bad'

  function phone(id: 'APP' | 'SENDER_APP' | 'TRAVELER_APP', title: string, rows: string[]) {
    const g = at(id)
    slab(g, 5, 2.6, 0.4, 0.7, BLUE, 0, FLOOR, -0.1)
    const s = new THREE.Group()
    s.position.y = FLOOR
    s.rotation.set(-0.08, 0.42, 0)
    g.add(s)
    place(extrude(rounded(3.7, 7, 0.6), 0.42, INK), 0, 4, -0.2, s)
    const screen = picture(360, 680, (c, w, h) => {
      c.fillStyle = '#FAFAF8'
      c.fillRect(0, 0, w, h)
      pill(c, '#0B5FFF', 0, 0, w, 112, 0)
      c.fillStyle = '#fff'
      c.font = '800 32px "Plus Jakarta Sans", sans-serif'
      c.fillText(title, 26, 78)
      rows.forEach((row, i) => {
        pill(c, i ? '#F2F1ED' : '#D6E1FF', 20, 140 + i * 118, w - 40, 102, 18)
        c.fillStyle = '#041D54'
        c.font = '700 25px "Plus Jakarta Sans", sans-serif'
        c.fillText(row, 40, 200 + i * 118)
      })
      pill(c, '#0B5FFF', 40, h - 84, w - 80, 56, 28)
    })
    sticker(s, 3.36, 6.6, screen, 0, 4, 0.24)
  }
  phone('APP', 'Yadony', ['Accueil', 'Recherche', 'Messages'])
  phone('SENDER_APP', 'Paris vers Dakar', ['Trajets', 'Mes colis', 'Messages'])
  phone('TRAVELER_APP', 'Mes trajets', ['Demandes', 'Colis à remettre', 'Messages'])

  {
    const s = new THREE.Group()
    s.position.y = FLOOR
    s.rotation.y = 0.42
    at('WEB').add(s)
    cylinder(s, 1.3, 1.3, 0.16, 'side', 0, 0, -0.4)
    box(s, 0.5, 1.4, 0.3, 'side', 0, 0, -0.6)
    box(s, 5.4, 3.6, 0.3, INK, 0, 1.1, -0.3)
    sticker(s, 5.1, 3.3, picture(520, 340, (c, w, h) => {
      c.fillStyle = '#FAFAF8'
      c.fillRect(0, 0, w, h)
      pill(c, '#0B5FFF', 0, 0, w, 54, 0)
      pill(c, '#041D54', 0, 54, 120, h - 54, 0)
      for (let i = 0; i < 5; i++) pill(c, i ? '#083CAB' : '#6F92FF', 18, 80 + i * 44, 84, 16, 8)
      for (let i = 0; i < 8; i++) pill(c, i === 6 ? '#D96A3A' : '#0B5FFF', 150 + i * 44, h - 56 - (i * 37) % 130, 28, 30 + (i * 37) % 130, 5)
    }), 0, 2.9, -0.13)
    box(s, 3.2, 0.14, 1, 'wall', 0, 0, 1.5)
  }

  {
    const g = at('ENTRANCE')
    for (const z of [-2.3, 2.3]) {
      box(g, 1.3, 3.7, 0.9, BLUE, 0, FLOOR, z)
      box(g, 1.5, 0.3, 1.1, INK, 0, FLOOR + 3.7, z)
    }
    box(g, 1, 0.8, 5.4, BLUE_DEEP, 0, FLOOR + 4, 0)
    const bar = new THREE.Group()
    bar.position.set(1.1, FLOOR + 1.2, -1.8)
    g.add(bar)
    for (let i = 0; i < 6; i++) box(bar, 0.16, 0.22, 0.56, i % 2 ? 0xffffff : TERRA, 0, 0, 0.3 + i * 0.56)
    moving.push((dt) => {
      const open = working('ENTRANCE') && vans.some(v => v.delay <= 0 && Math.abs(v.group.position.x + 11) < 3.5 && Math.abs(v.group.position.z) < 2)
      bar.rotation.x += ((open ? -1.25 : 0) - bar.rotation.x) * Math.min(1, dt * 7)
    })
  }

  {
    const g = at('SERVER')
    const z = -1.9
    box(g, 11.4, 4, 5, 'wall', 0, FLOOR, z)
    for (let x = -5.2; x < 5.4; x += 0.8) box(g, 0.14, 3.4, 0.06, 'side', x, FLOOR + 0.5, z + 2.52, false)
    box(g, 11.6, 0.5, 5.2, INK, 0, FLOOR, z)
    for (const x of [-5.75, 5.75]) box(g, 0.26, 4.1, 5.3, BLUE, x, FLOOR, z)
    for (let i = 0; i < 4; i++) prism(g, [[0, 0], [2.9, 0], [2.9, 0.35], [0, 1.7]], 5.6, i % 2 ? BLUE : 0x2a6fff, -5.8 + i * 2.9, FLOOR + 4, z - 2.8)
    for (const x of [-4.1, 4.1]) {
      box(g, 2.2, 2.7, 0.2, BLUE, x, FLOOR, z + 2.52)
      box(g, 1.8, 2.4, 0.24, 0x3d72ff, x, FLOOR, z + 2.54)
    }
    sticker(g, 4.6, 1.15, write('Yadony', 70, '#0B5FFF'), 0, FLOOR + 3.1, z + 2.62)
    slab(g, 11.4, 3.3, 0.14, 0.4, 'side', 0, FLOOR, 2.9, false)
    const count = 66
    const lights = new THREE.InstancedMesh(cubeGeometry, new THREE.MeshBasicMaterial(), count)
    const seeds: number[] = []
    dummy.rotation.set(0, 0, 0)
    for (let r = 0; r < 6; r++) {
      const x = -4.5 + r * 1.8
      box(g, 1.35, 2.5, 1.5, INK, x, FLOOR + 0.14, 2.9)
      box(g, 1.37, 0.12, 1.52, BLUE, x, FLOOR + 2.6, 2.9)
      for (let i = 0; i < 11; i++) {
        dummy.position.set(x - 0.3 + (i % 3) * 0.3, FLOOR + 0.5 + Math.floor(i / 3) * 0.52, 3.68)
        dummy.scale.set(0.17, 0.13, 0.05)
        dummy.updateMatrix()
        lights.setMatrixAt(seeds.length, dummy.matrix)
        seeds.push((seeds.length * 0.618) % 1 * 9)
      }
    }
    dummy.scale.set(1, 1, 1)
    g.add(lights)
    const color = new THREE.Color()
    let last = -1
    const blink = (_dt: number, t: number) => {
      if (last >= 0 && t - last < 0.12) return
      last = t
      seeds.forEach((s, i) => {
        const v = Math.sin(t * (2 + s * 0.5) + s * 7)
        if (working('SERVER')) color.setHex(v > 0.2 ? 0x7fd4ff : v > -0.4 ? BLUE : 0x0c3a94)
        else color.setHex(v > 0.3 ? RED : 0x4a1220)
        lights.setColorAt(i, color)
      })
      if (lights.instanceColor) lights.instanceColor.needsUpdate = true
    }
    blink(0, 0)
    moving.push(blink)
  }

  {
    const g = at('DATABASE')
    for (let i = 0; i < 3; i++) {
      cylinder(g, 2.75, 2.75, 1.35, 'wall', 0, FLOOR + 0.15 + i * 1.6, 0, 44)
      cylinder(g, 2.86, 2.86, 0.32, i === 2 ? TERRA : BLUE, 0, FLOOR + 0.15 + i * 1.6, 0, 44)
      for (let j = 0; j < 4; j++) {
        const a = 0.35 + j * 0.2
        box(g, 0.22, 0.22, 0.12, BLUE, Math.sin(a) * 2.76, FLOOR + 0.85 + i * 1.6, Math.cos(a) * 2.76, false).rotation.y = a
      }
    }
    cylinder(g, 2.5, 2.5, 0.12, BLUE, 0, FLOOR + 4.7, 0, 44)
  }

  /** Boîte aux lettres : corps à toit rond, fente et enveloppe. */
  const envelope = picture(170, 110, (c) => {
    pill(c, '#fff', 4, 4, 162, 102, 12)
    c.strokeStyle = '#0B5FFF'
    c.lineWidth = 7
    c.beginPath()
    c.moveTo(12, 14)
    c.lineTo(85, 66)
    c.lineTo(158, 14)
    c.stroke()
  })
  {
    const g = at('MESSAGING')
    const dome = (r: number) => new THREE.Shape().absarc(0, 0, r, 0, Math.PI, false)
    box(g, 3.7, 1.7, 4.6, TERRA, 0, FLOOR + 0.5, 0)
    place(extrude(dome(1.85), 4.6, TERRA), 0, FLOOR + 2.2, -2.3, g)
    place(extrude(dome(1.55), 0.12, TERRA_LIGHT), 0, FLOOR + 2.2, 2.3, g)
    box(g, 3.1, 1.5, 0.12, TERRA_LIGHT, 0, FLOOR + 0.7, 2.36, false)
    box(g, 2.1, 0.26, 0.1, 0x48200d, 0, FLOOR + 2.75, 2.42, false)
    sticker(g, 1.7, 1.1, envelope, 0, FLOOR + 1.6, 2.46)
    for (const [x, z] of [[-1.3, -1.7], [1.3, -1.7], [-1.3, 1.7], [1.3, 1.7]] as const) box(g, 0.4, 0.5, 0.4, INK, x, FLOOR, z)
    box(g, 0.14, 1.7, 0.22, BLUE, 1.95, FLOOR + 2.1, 0.6)
    box(g, 0.14, 0.6, 0.9, BLUE, 1.95, FLOOR + 3.3, 0.9)
  }

  {
    const g = at('MESSAGE_FUNCTION')
    box(g, 4.6, 2.6, 4, 'wall', 0, FLOOR, -0.2)
    box(g, 5, 0.36, 4.4, TERRA, 0, FLOOR + 2.6, -0.2)
    box(g, 1.5, 1.9, 0.14, TERRA, -1.1, FLOOR, 1.86)
    box(g, 1.3, 1, 0.12, 0x3d72ff, 1.1, FLOOR + 0.9, 1.84)
    box(g, 0.5, 0.8, 0.5, INK, 0, FLOOR + 2.9, -0.2)
    const teeth = 9
    const gear = new THREE.Shape(Array.from({ length: teeth * 4 }, (_, i) => {
      const a = i / (teeth * 4) * Math.PI * 2
      const r = i % 4 < 2 ? 1.4 : 1.08
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
    }))
    gear.holes.push(new THREE.Path().absarc(0, 0, 0.5, 0, Math.PI * 2, true))
    const wheel = new THREE.Group()
    wheel.position.set(0, FLOOR + 4.35, -0.2)
    g.add(wheel)
    place(extrude(gear, 0.5, GOLD), 0, 0, -0.25, wheel)
    moving.push((dt) => { if (working('MESSAGE_FUNCTION')) wheel.rotation.z -= dt * 0.6 })
  }

  {
    const g = at('STRIPE')
    for (let i = 0; i < 3; i++) box(g, 7.4 - i * 0.5, 0.24, 5 - i * 0.5, i % 2 ? 'side' : 'wall', 0, FLOOR + i * 0.24, 0)
    box(g, 5.2, 2.7, 2.8, BLUE, 0, FLOOR + 0.72, -0.5)
    for (let i = 0; i < 5; i++) cylinder(g, 0.27, 0.31, 2.7, 'wall', -2.5 + i * 1.25, FLOOR + 0.72, 1.5, 18)
    box(g, 6.2, 0.45, 4.3, 'wall', 0, FLOOR + 3.42, 0)
    prism(g, [[-3.2, 0], [3.2, 0], [0, 1.5]], 4.4, BLUE_DEEP, 0, FLOOR + 3.87, -2.2)
    sticker(g, 2.4, 0.6, write('Stripe', 92), 0, FLOOR + 4.4, 2.23)
  }

  {
    const g = at('MOBILE_MONEY')
    box(g, 4.8, 1.3, 2.6, 'wall', 0, FLOOR, 0)
    box(g, 5.1, 0.2, 2.9, BLUE, 0, FLOOR + 1.3, 0)
    for (const x of [-2.2, 2.2]) box(g, 0.24, 2, 0.24, INK, x, FLOOR + 1.4, -0.9)
    box(g, 4.8, 2, 0.2, 'side', 0, FLOOR + 1.4, -1.1)
    for (let i = 0; i < 8; i++) box(g, 0.68, 0.14, 3.4, i % 2 ? 0xffffff : TERRA, -2.38 + i * 0.68, FLOOR + 3.3, 0.3).rotation.x = 0.2
    const coin = new THREE.Group()
    coin.position.set(0, FLOOR + 4.7, -0.3)
    g.add(coin)
    for (const [r, h, c] of [[0.95, 0.26, GOLD], [0.62, 0.32, 0xffd36b]] as const) {
      const disc = cylinder(coin, r, r, h, c, 0, -h / 2, 0, 32)
      disc.rotation.x = Math.PI / 2
    }
    moving.push((dt) => { if (working('MOBILE_MONEY')) coin.rotation.y += dt * 1.1 })
  }

  {
    const g = at('IDENTITY')
    box(g, 2.2, 3, 2.4, BLUE_DEEP, -1.8, FLOOR, -0.6)
    box(g, 2.6, 0.3, 2.8, BLUE, -1.8, FLOOR + 3, -0.6)
    box(g, 1.3, 1.2, 0.1, 0x9cc0ff, -1.8, FLOOR + 1.3, 0.62)
    box(g, 0.24, 1.4, 0.24, INK, 1.3, FLOOR, 0)
    const card = new THREE.Group()
    card.position.set(1.3, FLOOR + 1.3, 0)
    card.rotation.y = 0.18
    g.add(card)
    box(card, 3.6, 2.3, 0.2, 'wall', 0, 0, 0)
    sticker(card, 3.4, 2.1, picture(340, 210, (c, w, h) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, w, h)
      pill(c, '#0B5FFF', 0, 0, w, 40, 0)
      pill(c, '#D6E1FF', 20, 60, 110, 128, 12)
      pill(c, '#6E3114', 48, 82, 54, 54, 27)
      pill(c, '#D96A3A', 34, 142, 82, 46, 20)
      ;[150, 120, 140, 80].forEach((length, i) => pill(c, '#A8BEFF', 152, 64 + i * 32, length, 15, 7))
    }), 0, 1.15, 0.12)
  }

  {
    const g = at('NOTIFICATIONS')
    cylinder(g, 1.7, 2, 0.7, BLUE, 0, FLOOR, 0, 32)
    cylinder(g, 0.22, 0.34, 3.4, 'wall', 0, FLOOR + 0.7, 0, 16)
    for (const x of [-1.7, 1.7]) box(g, 0.2, 3, 0.2, BLUE, x, FLOOR + 4.4, 0)
    box(g, 3.6, 0.22, 0.22, BLUE, 0, FLOOR + 7.3, 0)
    box(g, 3.6, 0.2, 0.2, BLUE, 0, FLOOR + 4.3, 0)
    const bell = new THREE.Group()
    bell.position.set(0, FLOOR + 7, 0)
    g.add(bell)
    const profile = [[0, 0], [0.28, -0.05], [0.62, -0.4], [0.8, -1], [0.92, -1.7], [1.35, -2.2], [1.35, -2.4], [0, -2.4]] as const
    place(new THREE.Mesh(
      new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 32),
      new THREE.MeshLambertMaterial({ color: GOLD, side: THREE.DoubleSide }),
    ), 0, 0, 0, bell)
    place(new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), paint(TERRA)), 0, -2.5, 0, bell)
    moving.push((_dt, t) => {
      const ringing = vans.some(v => v.legs[v.leg]?.bell && v.progress < 0.4)
      bell.rotation.z = ringing ? Math.sin(t * 22) * 0.26 : bell.rotation.z * 0.9
    })
  }

  {
    const g = at('STORAGE')
    const photos = [['#A8BEFF', '#0B5FFF'], ['#F8DBC8', '#D96A3A'], ['#CFE9DD', '#0C7A54']].map(([sky, hill]) => picture(96, 72, (c) => {
      pill(c, '#fff', 0, 0, 96, 72, 0)
      pill(c, sky!, 7, 7, 82, 58, 0)
      c.fillStyle = hill!
      c.beginPath()
      ;([[7, 65], [36, 30], [56, 52], [68, 40], [89, 65]] as const).forEach(([x, y]) => c.lineTo(x, y))
      c.fill()
    }))
    for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-1.4, 1.2]) box(g, 0.18, 5, 0.18, BLUE, x, FLOOR, z)
    for (const y of [0.2, 1.85, 3.5]) box(g, 7.4, 0.16, 2.8, BLUE, 0, FLOOR + y, -0.1)
    let i = 0
    for (const y of [0.36, 2, 3.65]) {
      for (const x of [-2.4, 0, 2.4]) {
        if (i !== 5) {
          box(g, 1.8, 1.2, 2, i % 4 === 1 ? BLUE_DEEP : CARDBOARD, x, FLOOR + y, -0.1)
          sticker(g, 1.4, 1, photos[i % 3]!, x, FLOOR + y + 0.6, 0.92)
        }
        i++
      }
    }
  }

  {
    const g = at('EMAIL')
    box(g, 4.4, 2.4, 3.2, 'wall', 0, FLOOR, -0.3)
    prism(g, [[-2.6, 0], [2.6, 0], [0, 1.4]], 3.8, BLUE, 0, FLOOR + 2.4, -2.2)
    box(g, 1, 1.6, 0.12, BLUE, -1.3, FLOOR, 1.34)
    sticker(g, 1.9, 1.23, envelope, 0.8, FLOOR + 1.3, 1.34)
  }

  {
    // Codes par téléphone : une bulle de message sur son immeuble.
    const g = at('SMS')
    box(g, 5.4, 2.2, 3.4, 'wall', 0, FLOOR, -0.4)
    box(g, 5.7, 0.3, 3.7, BLUE, 0, FLOOR + 2.2, -0.4)
    box(g, 1.1, 1.6, 0.14, BLUE_DEEP, -1.6, FLOOR, 1.32)
    box(g, 1.8, 0.9, 0.12, 0x9cc0ff, 1, FLOOR + 0.8, 1.32)
    place(extrude(rounded(4.4, 2.3, 0.7), 0.5, BLUE), 0, FLOOR + 4.3, -0.6, g)
    prism(g, [[-0.6, 0], [0.5, 0], [-0.7, -0.9]], 0.5, BLUE, -0.9, FLOOR + 3.2, -0.6)
    for (const x of [-1.2, 0, 1.2]) place(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), paint(0xffffff)), x, FLOOR + 4.3, -0.08, g, false)
  }

  {
    // Assistant : une tête de robot, antenne comprise.
    const g = at('ASSISTANT')
    box(g, 4.6, 0.8, 3.6, BLUE_DEEP, 0, FLOOR, 0)
    place(extrude(rounded(4, 3.2, 0.7), 2.6, 'wall'), 0, FLOOR + 2.6, -1.3, g)
    place(extrude(rounded(3.2, 1.8, 0.5), 0.14, INK), 0, FLOOR + 2.7, 1.3, g, false)
    for (const x of [-0.75, 0.75]) place(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7fd4ff })), x, FLOOR + 2.8, 1.45, g, false)
    for (const x of [-2.2, 2.2]) box(g, 0.4, 1.2, 1.2, BLUE, x, FLOOR + 2, 0)
    cylinder(g, 0.1, 0.1, 1, INK, 0, FLOOR + 4.2, 0, 10)
    place(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), paint(TERRA)), 0, FLOOR + 5.4, 0, g)
  }

  {
    // Petits services réunis : trois kiosques.
    const g = at('OTHER')
    for (const [x, c] of [[-2.7, BLUE], [0, TERRA], [2.7, BLUE_DEEP]] as const) {
      box(g, 2, 1.9, 2.2, 'wall', x, FLOOR, -0.2)
      prism(g, [[-1.25, 0], [1.25, 0], [0, 1]], 2.6, c, x, FLOOR + 1.9, -1.5)
      box(g, 0.8, 1.2, 0.12, c, x, FLOOR, 0.92)
    }
  }

  {
    // Vols : une tour de contrôle et son avion.
    const g = at('FLIGHTS')
    cylinder(g, 0.7, 1, 3.4, 'wall', -1.6, FLOOR, -1, 20)
    cylinder(g, 1.6, 1.1, 1.1, 0x3d72ff, -1.6, FLOOR + 3.4, -1, 8)
    cylinder(g, 1.8, 1.8, 0.25, BLUE_DEEP, -1.6, FLOOR + 4.5, -1, 8)
    const plane = new THREE.Group()
    plane.position.set(1.2, FLOOR + 1.1, 0.8)
    plane.rotation.y = -0.6
    g.add(plane)
    const body = place(new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 2.4, 8, 16), paint(0xffffff)), 0, 0, 0, plane)
    body.rotation.x = Math.PI / 2
    box(plane, 3.6, 0.1, 0.7, BLUE, 0, -0.1, 0)
    box(plane, 1.3, 0.08, 0.4, BLUE, 0, 0.1, -1.3)
    box(plane, 0.1, 0.8, 0.5, TERRA, 0, 0.2, -1.35)
  }

  {
    // Adresses : un repère planté sur un plan de rues.
    const g = at('ADDRESSES')
    slab(g, 5.4, 5, 0.3, 0.4, 'wall', 0, FLOOR, 0)
    for (const x of [-1.2, 1.5]) box(g, 0.4, 0.06, 4.8, 'road', x, FLOOR + 0.3, 0, false)
    for (const z of [-1.4, 1.2]) box(g, 5.2, 0.06, 0.4, 'road', 0, FLOOR + 0.31, z, false)
    const tip = cylinder(g, 1.15, 0.02, 2.2, TERRA, 0.2, FLOOR + 0.4, -0.2, 28)
    tip.castShadow = true
    place(new THREE.Mesh(new THREE.SphereGeometry(1.25, 28, 20), paint(TERRA)), 0.2, FLOOR + 3.1, -0.2, g)
    place(new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), paint(0xffffff)), 0.2, FLOOR + 3.3, 0.75, g, false)
  }

  {
    // Appels : un combiné posé sur son socle.
    const g = at('CALLS')
    box(g, 4.2, 1.6, 3, BLUE_DEEP, 0, FLOOR, 0)
    for (let i = 0; i < 9; i++) box(g, 0.44, 0.14, 0.4, 'wall', -0.7 + (i % 3) * 0.7, FLOOR + 1.6, -0.3 + Math.floor(i / 3) * 0.6, false)
    const handset = new THREE.Group()
    handset.position.set(0, FLOOR + 3.4, -0.9)
    handset.rotation.z = 0.12
    g.add(handset)
    box(handset, 4.4, 0.7, 0.9, BLUE, 0, 0, 0)
    for (const x of [-1.8, 1.8]) box(handset, 0.95, 1, 1.1, BLUE, x, -0.75, 0)
    box(g, 0.5, 1.2, 0.5, INK, 0, FLOOR + 1.6, -1)
  }

  let alarm = false
  {
    const g = at('TOWER')
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as const) box(g, 0.3, 4.4, 0.3, INK, x, FLOOR, z)
    for (const y of [1.4, 2.9]) {
      for (const s of [-1.4, 1.4]) {
        box(g, 2.8, 0.16, 0.16, INK, 0, FLOOR + y, s)
        box(g, 0.16, 0.16, 2.8, INK, s, FLOOR + y, 0)
      }
    }
    box(g, 4, 0.3, 4, BLUE, 0, FLOOR + 4.4, 0)
    box(g, 2.8, 1.7, 2.8, 'wall', 0, FLOOR + 4.7, 0)
    box(g, 2.9, 0.8, 2.9, 0x3d72ff, 0, FLOOR + 5.2, 0)
    cylinder(g, 0.3, 2.6, 1, BLUE_DEEP, 0, FLOOR + 6.4, 0, 4).rotation.y = Math.PI / 4
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshBasicMaterial({ color: 0x9db4e8 }))
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 9, 24, 1, true).translate(0, -4.5, 0).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    )
    for (const m of [lamp, beam]) {
      m.position.set(0, FLOOR + 7.7, 0)
      g.add(m)
    }
    moving.push((_dt, t) => {
      lamp.material.color.setHex(alarm ? RED : 0x9db4e8)
      beam.material.opacity = alarm && options.motion ? 0.35 : 0
      beam.rotation.y = t * 2.4
    })
  }

  /* ---- arbres ---- */
  {
    const spots = [
      [-33, 20], [-20, 21], [-22, 5], [-22, -5], [-40, 0], [-40, 6], [-40, -9], [-33, -20], [-14, -21], [-16, -5], [-3, -21], 
      [27, -13], [27, -21], [40, -12], [40, -20], [27.5, -4], [27.5, 4], [40, 3], [40, -4], [27, 13], [27, 20], [41, 12], [41, 20],
      [13, 13], [13, 21], [6, -36], [19, -35], [33, -31], [-10, -31], [41, -24], [55, -10], [55, 8], [41, 22], [55, 20], [-16, 22], [-14, 12.6], [-42, 14], [-21, 13.8], [-21, -14],
    ] as const
    const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), paint('leaf'), spots.length)
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.17, 1.4, 8), paint('trunk'), spots.length)
    leaves.castShadow = trunks.castShadow = true
    dummy.rotation.set(0, 0, 0)
    spots.forEach(([x, z], i) => {
      const s = 0.8 + (i * 7) % 5 * 0.1
      dummy.position.set(x, 0.7, z)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      trunks.setMatrixAt(i, dummy.matrix)
      dummy.position.y = 1.4 + s * 0.9
      dummy.scale.set(s, s * 1.2, s)
      dummy.updateMatrix()
      leaves.setMatrixAt(i, dummy.matrix)
    })
    scene.add(leaves, trunks)
  }

  /* ---- camionnettes : une par appel observé ---- */
  const vans: Van[] = []
  const wheelGeometry = new THREE.CylinderGeometry(0.21, 0.21, 0.14, 14).rotateZ(Math.PI / 2)

  function addVan(legs: VanLeg[], delay: number, scale = 1.15, relay: VanLeg[] = []) {
    const group = new THREE.Group()
    const body = new THREE.MeshLambertMaterial({ color: legs[0]!.color, transparent: true })
    box(group, 1.02, 0.98, 1.45, body, 0, 0.3, -0.32)
    box(group, 0.98, 0.72, 0.72, 'wall', 0, 0.3, 0.82)
    box(group, 0.9, 0.34, 0.1, INK, 0, 0.62, 1.16, false)
    box(group, 1.06, 0.14, 2.3, INK, 0, 0.2, 0.05)
    for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.8]) place(new THREE.Mesh(wheelGeometry, paint(0x14130f)), x, 0.21, z, group, false)
    group.scale.setScalar(scale)
    group.visible = false
    scene.add(group)
    vans.push({ group, body, legs, relay, scale, leg: 0, progress: 0, delay, hold: 0 })
  }

  /** Dessine les appels d'une lecture, étalés sur `spreadSeconds` pour ne pas partir en paquet. */
  function drive(service: ServiceId, calls: number, failed: boolean, spreadSeconds = 4) {
    if (!options.motion) return
    const count = Math.min(calls, MAX_VANS_PER_SERVICE, Math.max(0, MAX_VANS - vans.length))
    const road = paths[roadOf(service)]!
    const color = roadOf(service).startsWith('SERVER>') ? GOLD : BLUE
    const legs: VanLeg[] = [
      { path: road.out, color, ghost: false, fails: failed, bell: false },
      { path: road.back, color: failed ? RED : color, ghost: false, fails: false, bell: service === 'NOTIFICATIONS' && !failed },
    ]
    for (let i = 0; i < count; i++) addVan(legs, failed ? 0 : (i + Math.random()) * spreadSeconds / count)
  }

  const roadPath = (leg: Leg) => paths[leg.road]![leg.back ? 'back' : 'out']

  /**
   * L'échange, en deux camionnettes : la bleue apporte la demande et s'arrête au serveur ; la jaune en
   * repart vers la base et les services. L'une ou l'autre s'arrête, en rouge, là où il a échoué.
   * `discreet` : lecture d'écran, plus petite et plus pâle, pour que les actions ressortent.
   */
  function travel(legs: Leg[], delay = 0, discreet = false) {
    if (!options.motion || !legs.length || vans.length >= MAX_VANS) return
    const [request, relay] = [false, true].map(side => legs.filter(l => l.relay === side).map((l): VanLeg => ({
      path: roadPath(l), color: side ? (discreet ? PALE_GOLD : GOLD) : (discreet ? PALE : BLUE), ghost: l.deduced, fails: l.fails,
      bell: l.road.startsWith('NOTIFICATIONS>') || (l.back && l.road === 'SERVER>NOTIFICATIONS'),
    })))
    // Chaque échange commence par une demande qui arrive au serveur : la jaune ne part jamais seule.
    addVan(request!, delay, discreet ? 0.8 : undefined, relay)
  }

  /* ---- trajet allumé de l'échange choisi ---- */
  const trail = new THREE.Group()
  const trailMaterials = {
    blue: new THREE.MeshBasicMaterial({ color: BLUE, side: THREE.DoubleSide }),
    gold: new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide }),
    red: new THREE.MeshBasicMaterial({ color: RED, side: THREE.DoubleSide }),
  }
  scene.add(trail)
  /** Ruban posé sur la voie. En pointillés quand l'étape est déduite. */
  function ribbon(path: RoadPath, dashed: boolean) {
    const at: number[] = []
    const faces: number[] = []
    const count = Math.max(1, Math.round(path.length / 0.7))
    for (let i = 0; i <= count; i++) {
      const p = pointOn(path, i / count)
      const [x, z] = [Math.cos(p.heading) * 0.17, -Math.sin(p.heading) * 0.17]
      at.push(p.x + x, 0.13, p.z + z, p.x - x, 0.13, p.z - z)
      if (i > 0 && !(dashed && i % 2)) faces.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    geometry.setIndex(faces)
    return geometry
  }
  function highlight(legs: Leg[]) {
    for (const m of [...trail.children] as THREE.Mesh[]) {
      trail.remove(m)
      m.geometry.dispose()
    }
    for (const l of legs) trail.add(new THREE.Mesh(ribbon(roadPath(l), l.deduced), trailMaterials[l.fails ? 'red' : l.relay ? 'gold' : 'blue']))
  }

  function clear() {
    for (const v of vans.splice(0)) {
      scene.remove(v.group)
      v.body.dispose()
    }
  }

  function moveVans(dt: number) {
    for (let i = vans.length - 1; i >= 0; i--) {
      const v = vans[i]!
      if (v.delay > 0) {
        v.delay -= dt
        continue
      }
      v.group.visible = true
      if (v.hold > 0) {
        v.hold -= dt
        if (v.hold > 0) continue
        v.leg++
        v.progress = 0
      } else {
        v.progress += dt * SPEED / v.legs[v.leg]!.path.length
      }
      const current = v.legs[v.leg]
      if (!current) {
        scene.remove(v.group)
        v.body.dispose()
        vans.splice(i, 1)
        if (v.relay.length) addVan(v.relay, 0, v.scale)
        continue
      }
      if (v.progress >= 1) {
        // Un échec reste arrêté devant le service, en rouge ; sinon une courte pause, puis la suite.
        v.hold = current.fails ? 2.5 : 0.25
        if (current.fails) v.body.color.setHex(RED)
      } else {
        v.body.color.setHex(current.color)
        v.body.opacity = current.ghost ? 0.45 : 1
      }
      const p = pointOn(current.path, v.progress)
      v.group.position.set(p.x, 0.1, p.z)
      v.group.rotation.y = p.heading
    }
  }

  /* ---- caméra ---- */
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.35, minPolarAngle: 0.15,
    minDistance: 16, maxDistance: 280, zoomSpeed: 0.7, screenSpacePanning: false,
    // La molette fait défiler la page ; les boutons + et − rapprochent.
    enableZoom: false,
  })
  // OrbitControls bloque tout geste du doigt sur le dessin : sur un téléphone, on ne pourrait plus faire
  // défiler la page. Un glissé vertical défile, un glissé horizontal tourne la ville.
  canvas.style.touchAction = 'pan-y'
  let goal: { target: THREE.Vector3; position: THREE.Vector3 } | null = null
  let touched = false
  const onStart = () => {
    goal = null
    touched = true
  }
  controls.addEventListener('start', onStart)

  let width = 1
  let height = 1
  function fitDistance() {
    const k = Math.tan(camera.fov * Math.PI / 360)
    return Math.max(51 / (k * width / height), 37 / k)
  }
  function fly(target: THREE.Vector3, direction: THREE.Vector3, distance: number, instant = false) {
    goal = { target: target.clone(), position: target.clone().addScaledVector(direction, distance) }
    if (!instant && options.motion) return
    controls.target.copy(goal.target)
    camera.position.copy(goal.position)
    goal = null
  }
  const direction = () => camera.position.clone().sub(controls.target).normalize()
  const distance = () => camera.position.distanceTo(controls.target)
  const home = (instant = false) => fly(HOME_CENTER, HOME_DIRECTION, fitDistance(), instant)
  function focus(id: NodeId) {
    touched = true
    fly(buildings[id].group.position.clone().setY(2), HOME_DIRECTION, Math.min(fitDistance(), 52))
  }
  function zoom(factor: number) {
    touched = true
    fly(controls.target, direction(), Math.max(18, Math.min(260, distance() * factor)))
  }
  function turn(angle: number) {
    touched = true
    fly(controls.target, direction().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle), distance())
  }
  function resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return
    width = w
    height = h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (!touched) home(true)
  }

  /* ---- choix d'un bâtiment ---- */
  const ray = new THREE.Raycaster()
  let press: [number, number] | null = null
  function pick(e: PointerEvent): NodeId | null {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera)
    let o: THREE.Object3D | null = ray.intersectObjects(Object.values(buildings).map(b => b.group), true)[0]?.object ?? null
    while (o && !o.userData.node) o = o.parent
    return (o?.userData.node as NodeId | undefined) ?? null
  }
  const onDown = (e: PointerEvent) => { press = [e.clientX, e.clientY] }
  const onUp = (e: PointerEvent) => {
    // Un glissé tourne la ville, seul un vrai clic choisit.
    const id = press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 6 ? pick(e) : null
    press = null
    if (id) options.onSelect(id)
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)

  /* ---- état et rendu ---- */
  let night = options.dark
  const plateColor = new THREE.Color()
  const targetColor = (tone: NodeTone) => plateColor.setHex(PLATE[night ? 'night' : 'day'][tone])
  function setDark(dark: boolean) {
    night = dark
    const palette = dark ? NIGHT : DAY
    for (const key of Object.keys(themed) as Themed[]) themed[key].color.setHex(palette[key])
    scene.background = new THREE.Color(palette.sky)
    ambient.color.setHex(palette.above)
    ambient.groundColor.setHex(palette.below)
    // Depuis three r165, une surface blanche demande une lumière d'intensité π.
    ambient.intensity = palette.ambient * Math.PI
    sun.intensity = palette.sun * Math.PI
    for (const b of Object.values(buildings)) b.plate.color.copy(targetColor(b.tone))
  }
  function setTones(tones: Partial<Record<NodeId, NodeTone>>) {
    for (const [id, b] of Object.entries(buildings)) b.tone = tones[id as NodeId] ?? 'idle'
  }
  function setAlarm(on: boolean) { alarm = on }
  function setSelected(id: NodeId | null) {
    for (const [key, b] of Object.entries(buildings)) b.outline.opacity = key === id ? 1 : 0
  }

  const projected = new THREE.Vector3()
  function screenOf(id: NodeId): ScreenPoint {
    const n = CITY_NODES.find(c => c.id === id)!
    projected.set(n.x, n.h + 1.2, n.z).project(camera)
    return { x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height, visible: projected.z < 1 }
  }

  function frame(dt: number, t: number) {
    moveVans(dt)
    for (const b of Object.values(buildings)) {
      b.plate.color.lerp(targetColor(b.tone), Math.min(1, dt * 7))
      const loud = b.tone === 'bad' || b.tone === 'warn'
      const cycle = options.motion ? (t * (b.tone === 'bad' ? 0.7 : 0.35)) % 1 : 0.3
      b.ring.material.color.setHex(b.tone === 'bad' ? RED : AMBER)
      b.ring.material.opacity = loud ? 0.75 * (1 - cycle) : 0
      b.ring.scale.setScalar(b.size * (0.85 + cycle * 0.6))
    }
    if (options.motion) for (const move of moving) move(dt, t)
    if (goal) {
      const k = Math.min(1, dt * 4)
      controls.target.lerp(goal.target, k)
      camera.position.lerp(goal.position, k)
      if (camera.position.distanceTo(goal.position) < 0.05) goal = null
    }
    controls.update()
    // Les noms et le clic lisent ces matrices : à jour avant le dessin, pas une image plus tard.
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    renderer.render(scene, camera)
  }

  function dispose() {
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointerup', onUp)
    controls.removeEventListener('start', onStart)
    controls.dispose()
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      for (const material of [m.material].flat()) {
        (material as THREE.MeshBasicMaterial | undefined)?.map?.dispose()
        material?.dispose()
      }
    })
    for (const m of Object.values(trailMaterials)) m.dispose()
    renderer.dispose()
  }

  setDark(options.dark)
  home(true)
  return {
    frame, resize, setTones, setAlarm, setSelected, setDark, drive, travel, highlight, clear, screenOf, home, focus, zoom, turn, dispose,
    vanCount: () => vans.length,
  }
}

export type City = ReturnType<typeof createCity>

/* v8 ignore start -- WebGL n'existe pas dans l'environnement de test */
function defaultRenderer(canvas: HTMLCanvasElement): CityRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  return renderer
}
/* v8 ignore stop */
