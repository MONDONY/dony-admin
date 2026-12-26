import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const city = {
  frame: vi.fn(), resize: vi.fn(), setTones: vi.fn(), setAlarm: vi.fn(), setSelected: vi.fn(), setDark: vi.fn(),
  drive: vi.fn(), travel: vi.fn(), highlight: vi.fn(), screenOf: vi.fn(() => ({ x: 10, y: 20, visible: true })), home: vi.fn(), focus: vi.fn(), zoom: vi.fn(), turn: vi.fn(), dispose: vi.fn(), clear: vi.fn(),
}
const createCity = vi.fn()
vi.mock('@/features/supervision/lib/cityScene', () => ({ createCity: (...a: unknown[]) => createCity(...a) }))

import CityView from '@/features/supervision/components/CityView.vue'

const props = { states: { STRIPE: 'DOWN', EMAIL: 'SLOW', SERVER: 'UP' } as const, selected: 'SERVER' as const, alarm: true }

describe('CityView', () => {
  let frame: ((_now: number) => void) | null = null
  beforeEach(() => {
    vi.clearAllMocks()
    createCity.mockReturnValue(city)
    // Auto-imports de Nuxt utilisés par useTheme.
    Object.assign(globalThis, { ref, onMounted, onUnmounted })
    vi.stubGlobal('requestAnimationFrame', (cb: (_now: number) => void) => { frame = cb; return 1 })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.documentElement.classList.remove('dark')
  })

  it('donne à la ville la couleur de chaque état et place les noms', async () => {
    const w = mount(CityView, { props })
    expect(w.text()).toContain('La ville se construit')
    await flushPromises()
    expect(city.setTones).toHaveBeenLastCalledWith(expect.objectContaining({ STRIPE: 'bad', EMAIL: 'warn', SERVER: 'ok', IDENTITY: 'idle', TOWER: 'warn' }))
    frame!(performance.now() + 16)
    expect(city.frame).toHaveBeenCalled()
    expect(w.get('[data-test="city-legend"]').text()).toContain('Vers le serveur')
    expect((w.get('[data-test="city-label-STRIPE"]').element as HTMLElement).style.transform).toContain('translate(10.0px, 20.0px)')
    expect(w.get('[data-test="city-label-STRIPE"]').classes()).toContain('text-white')

    await w.setProps({ states: { STRIPE: 'UP' }, alarm: false })
    expect(city.setTones).toHaveBeenLastCalledWith(expect.objectContaining({ STRIPE: 'ok', TOWER: 'ok' }))
    expect(city.setAlarm).toHaveBeenLastCalledWith(false)
  })

  it('relaie clics, boutons, activité et thème', async () => {
    const w = mount(CityView, { props })
    await flushPromises()
    createCity.mock.calls[0]![1].onSelect('STRIPE')
    expect(w.emitted('select')).toEqual([['STRIPE']])
    for (const b of w.findAll('button')) await b.trigger('click')
    expect(city.zoom).toHaveBeenCalledTimes(2)
    expect(city.turn).toHaveBeenCalledTimes(2)
    expect(city.home).toHaveBeenCalled()
    const exposed = w.vm as unknown as { drive: (_a: unknown[]) => void; focus: (_id: string) => void; travel: (_l: unknown[]) => void; highlight: (_l: unknown[], _s: boolean) => void; clear: () => void }
    exposed.drive([{ service: 'EMAIL', calls: 2, failed: false }])
    exposed.focus('EMAIL')
    expect(city.drive).toHaveBeenCalledWith('EMAIL', 2, false)
    expect(city.focus).toHaveBeenCalledWith('EMAIL')
    const leg = { road: 'SERVER>EMAIL', back: false, deduced: false, fails: false, relay: true }
    exposed.travel([leg])
    expect(city.travel).toHaveBeenCalledWith([leg], 0, false)
    exposed.clear()
    expect(city.clear).toHaveBeenCalledTimes(1)
    city.home.mockClear()
    exposed.highlight([leg], true)
    exposed.highlight([], false)
    expect(city.highlight).toHaveBeenCalledTimes(2)
    expect(city.home).toHaveBeenCalledTimes(1)
    document.documentElement.classList.add('dark')
    await flushPromises()
    await nextTick()
    expect(city.setDark).toHaveBeenCalledWith(true)
    w.unmount()
    expect(city.dispose).toHaveBeenCalled()
  })

  it('sans WebGL, le dit et laisse la page utilisable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    createCity.mockImplementation(() => { throw new Error('WebGL') })
    const w = mount(CityView, { props })
    await flushPromises()
    expect(w.find('[data-test="city-failed"]').exists()).toBe(true)
  })

  it('page quittée pendant le chargement : rien n’est construit', async () => {
    const w = mount(CityView, { props })
    w.unmount()
    await flushPromises()
    expect(createCity).not.toHaveBeenCalled()
  })
})
