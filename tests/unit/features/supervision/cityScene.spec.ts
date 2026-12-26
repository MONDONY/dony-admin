import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_VANS, MAX_VANS_PER_SERVICE, createCity, type City, type CityOptions, type CityRenderer } from '@/features/supervision/lib/cityScene'
import { CITY_NODES } from '@/features/supervision/lib/cityNodes'
import { legsOf } from '@/features/supervision/lib/exchangePath'
import { exchange, step } from './fixtures'
import { SERVICE_ORDER } from '@/features/supervision/lib/serviceTexts'

const renderer = { setSize: vi.fn(), setPixelRatio: vi.fn(), render: vi.fn(), dispose: vi.fn() }
const onSelect = vi.fn()
let canvas: HTMLCanvasElement

function build(over: Partial<CityOptions> = {}): City {
  canvas = document.createElement('canvas')
  document.body.append(canvas)
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 600 } as DOMRect)
  const city = createCity(canvas, { dark: false, motion: true, onSelect, createRenderer: () => renderer as unknown as CityRenderer, ...over })
  city.resize(1000, 600)
  city.frame(0.016, 0)
  return city
}
function run(city: City, seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) city.frame(0.1, t)
}
function click(x: number, y: number, toX = x) {
  canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y }))
  canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: toX, clientY: y }))
}

describe('createCity', () => {
  beforeEach(() => vi.clearAllMocks())

  it('montre toute la ville dans le cadre à l’ouverture', () => {
    const city = build()
    for (const n of CITY_NODES) {
      const p = city.screenOf(n.id)
      expect(p.visible).toBe(true)
      expect(p.x, n.id).toBeGreaterThan(0)
      expect(p.x, n.id).toBeLessThan(1000)
      expect(p.y, n.id).toBeGreaterThan(0)
      expect(p.y, n.id).toBeLessThan(600)
    }
  })

  it('laisse défiler la page au doigt par-dessus la ville', () => {
    build()
    expect(canvas.style.touchAction).toBe('pan-y')
  })

  it('une camionnette par appel, dans la limite, puis elles repartent toutes', () => {
    const city = build()
    city.drive('STRIPE', 2, false)
    expect(city.vanCount()).toBe(2)
    city.drive('EMAIL', 500, false)
    expect(city.vanCount()).toBe(2 + MAX_VANS_PER_SERVICE)
    for (let i = 0; i < 5; i++) for (const s of SERVICE_ORDER) city.drive(s, 9, true)
    expect(city.vanCount()).toBe(MAX_VANS)
    run(city, 40)
    expect(city.vanCount()).toBe(0)
  })

  it('rejoue le trajet d’un échange jusqu’au bout, s’arrête à l’échec, et allume puis éteint le trajet', () => {
    const city = build()
    const legs = legsOf(exchange({ kind: 'MESSAGE_SENT', steps: [step('NOTIFICATIONS')] }))
    city.travel(legs, 0.2)
    city.travel([], 0)
    expect(city.vanCount()).toBe(1)
    city.travel(legsOf(exchange({ kind: null })), 0, true)
    expect(city.vanCount()).toBe(2)
    run(city, 25)
    run(city, 40)
    expect(city.vanCount()).toBe(0)
    city.travel(legsOf(exchange({ result: 'FAILED', steps: [step('STRIPE', { failures: 1 })] })))
    run(city, 30)
    expect(city.vanCount()).toBe(0)
    city.highlight(legs)
    city.frame(0.1, 1)
    city.highlight([])
    for (let i = 0; i < MAX_VANS + 5; i++) city.travel(legs)
    expect(city.vanCount()).toBe(MAX_VANS)
  })

  it('relais : la camionnette de l’app disparaît au serveur, une autre prend la suite', () => {
    const city = build()
    city.travel(legsOf(exchange({ origin: 'APP', kind: null, sqlCount: 3 })), 0, true)
    // Après 2,7 s la demande est arrivée au serveur : il ne reste que la camionnette du serveur.
    run(city, 2.7)
    expect(city.vanCount()).toBe(1)
    run(city, 5)
    expect(city.vanCount()).toBe(0)
    // Échec avant le relais : rien ne repart du serveur.
    city.travel(legsOf(exchange({ origin: 'APP', result: 'FAILED', sqlCount: 3 })))
    run(city, 6)
    expect(city.vanCount()).toBe(0)
  })

  it('vider les routes : plus une camionnette, et la ville reste utilisable', () => {
    const city = build()
    city.drive('STRIPE', 2, false)
    city.travel(legsOf(exchange({ steps: [step('SMS')] })), 1)
    city.clear()
    expect(city.vanCount()).toBe(0)
    city.travel(legsOf(exchange({})))
    expect(city.vanCount()).toBe(1)
  })

  it('moins de mouvement demandé : ni camionnette, ni trajet de caméra', () => {
    const city = build({ motion: false, dark: true })
    city.drive('STRIPE', 3, false)
    expect(city.vanCount()).toBe(0)
    const before = city.screenOf('STRIPE')
    city.focus('STRIPE')
    city.frame(0.016, 1)
    expect(city.screenOf('STRIPE')).not.toEqual(before)
  })

  it('un clic sur le serveur le choisit, un glissé non', () => {
    const city = build()
    const p = city.screenOf('SERVER')
    // Le nom flotte au-dessus du toit : viser un peu plus bas.
    click(p.x, p.y + 40)
    expect(onSelect).toHaveBeenCalledWith('SERVER')
    onSelect.mockClear()
    click(p.x, p.y + 40, p.x + 60)
    expect(onSelect).not.toHaveBeenCalled()
    city.dispose()
    click(p.x, p.y + 40)
    expect(onSelect).not.toHaveBeenCalled()
    expect(renderer.dispose).toHaveBeenCalled()
  })

  it('zoom, rotation et retour à la vue d’ensemble', () => {
    const city = build()
    run(city, 3)
    const start = city.screenOf('IDENTITY')
    city.zoom(0.7)
    run(city, 5)
    expect(city.screenOf('IDENTITY').x).toBeGreaterThan(start.x)
    city.turn(0.5)
    run(city, 5)
    city.home()
    run(city, 8)
    expect(city.screenOf('IDENTITY').x).toBeCloseTo(start.x, -1)
  })

  it('accepte états, alarme, thème et taille nulle sans erreur', () => {
    const city = build()
    city.setTones({ STRIPE: 'bad', SERVER: 'bad', EMAIL: 'warn' })
    city.setAlarm(true)
    city.setSelected('STRIPE')
    city.setDark(true)
    city.resize(0, 0)
    run(city, 2)
    expect(renderer.setSize).toHaveBeenCalledTimes(1)
    expect(renderer.render).toHaveBeenCalled()
  })
})
