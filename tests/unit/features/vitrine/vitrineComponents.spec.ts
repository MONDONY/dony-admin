import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import VitrinePosterQueue from '@/features/vitrine/components/VitrinePosterQueue.vue'
import VitrinePosterCase from '@/features/vitrine/components/VitrinePosterCase.vue'

const NOW = Date.parse('2026-12-09T12:00:00Z')
const P1 = {
  id: 'p1', userId: 'u1', displayName: 'Awa Diop', businessName: 'Baobab Express',
  imageUrl: 'https://cdn.test/p1.jpg', focalY: 0.6, submittedAt: '2026-12-09T11:48:00Z', liveImageUrl: null,
}
const P2 = {
  id: 'p2', userId: 'u2', displayName: 'Moussa Ba', imageUrl: 'https://cdn.test/p2.jpg',
  submittedAt: '2026-12-09T09:00:00Z', liveImageUrl: 'https://cdn.test/live2.jpg',
}

describe('VitrinePosterQueue', () => {
  const mountQueue = (extra: Record<string, unknown> = {}) =>
    mount(VitrinePosterQueue, { props: { posters: [P1, P2], loading: false, now: NOW, selectedId: 'p1', ...extra } })

  it('vignette, nom et depuis quand ; la ligne ouverte est marquée', () => {
    const w = mountQueue()
    const row = w.get('[data-test="vitrine-row-p1"]')
    expect(row.attributes('data-selected')).toBe('true')
    expect(row.get('img').attributes('src')).toBe('https://cdn.test/p1.jpg')
    expect(row.text()).toContain('Baobab Express')
    expect(row.text()).toContain('Envoyée il y a 12 min')
    expect(w.get('[data-test="vitrine-row-p2"]').text()).toContain('Moussa Ba')
    expect(w.get('[data-test="vitrine-row-p2"]').attributes('data-selected')).toBeUndefined()
  })

  it('un clic ouvre l’affiche', async () => {
    const w = mountQueue()
    await w.get('[data-test="vitrine-open-p2"]').trigger('click')
    expect(w.emitted('select')?.[0]).toEqual(['p2'])
  })

  it('vide, et échec avec « Réessayer »', async () => {
    expect(mountQueue({ posters: [] }).text()).toContain('Aucune affiche à vérifier')
    const w = mountQueue({ posters: [], error: 'Impossible de charger les affiches' })
    expect(w.text()).toContain('Impossible de charger les affiches')
    await w.get('[data-test="state-error"] button').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })
})

describe('VitrinePosterCase', () => {
  const mountCase = (extra: Record<string, unknown> = {}) =>
    mount(VitrinePosterCase, { props: { poster: P1, now: NOW, canDecide: true, busy: false, error: null, ...extra } })

  it('l’affiche en grand, le nom et l’aperçu du bandeau cadré par focalY', () => {
    const w = mountCase()
    expect(w.get('[data-test="vitrine-poster-image"]').attributes('src')).toBe('https://cdn.test/p1.jpg')
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Baobab Express')
    expect(w.text()).toContain('Awa Diop')
    expect(w.text()).toContain('Aperçu du bandeau')
    const banner = w.get('[data-test="vitrine-banner"]')
    expect(banner.attributes('style')).toContain('width: 390px')
    expect(banner.attributes('style')).toContain('height: 150px')
    const image = w.get('[data-test="vitrine-banner-image"]')
    expect(image.classes()).toContain('object-cover')
    expect(image.attributes('style')).toContain('object-position: 50% 60%')
    // La carte blanche du profil recouvre les 44 px du bas : voile blanc à 0,85, puis légende.
    const veil = banner.get('[data-test="vitrine-banner-veil"]')
    expect(veil.attributes('style')).toContain('height: 44px')
    expect(veil.classes()).toEqual(expect.arrayContaining(['absolute', 'bottom-0', 'inset-x-0', 'bg-white/85']))
    expect(w.get('[data-test="vitrine-banner-caption"]').text()).toBe('La partie voilée est cachée par la carte du profil.')
  })

  it('sans affiche en ligne : mention ; avec : l’affiche actuelle', () => {
    expect(mountCase().get('[data-test="vitrine-live-none"]').text()).toContain('Aucune affiche en ligne')
    const w = mountCase({ poster: P2 })
    expect(w.get('[data-test="vitrine-live-image"]').attributes('src')).toBe('https://cdn.test/live2.jpg')
    expect(w.find('[data-test="vitrine-live-none"]').exists()).toBe(false)
  })

  it('Valider émet sans motif', async () => {
    const w = mountCase()
    await w.get('[data-test="vitrine-approve"]').trigger('click')
    expect(w.emitted('approve')).toHaveLength(1)
  })

  it('Refuser exige un motif parmi les quatre, sans « numéro de téléphone »', async () => {
    const w = mountCase()
    expect(w.findAll('[data-test^="vitrine-reason-"]')).toHaveLength(4)
    expect(w.find('[data-test="vitrine-reason-PHONE_NUMBER"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Numéro de téléphone')
    const reject = w.get('[data-test="vitrine-reject"]')
    expect(reject.attributes('disabled')).toBeDefined()
    await reject.trigger('click')
    expect(w.emitted('reject')).toBeUndefined()
    await w.get('[data-test="vitrine-reason-BLURRY"] input').setValue(true)
    expect(w.get('[data-test="vitrine-reject"]').attributes('disabled')).toBeUndefined()
    await w.get('[data-test="vitrine-reject"]').trigger('click')
    expect(w.emitted('reject')?.[0]).toEqual(['BLURRY'])
  })

  it('le motif choisi est oublié quand une autre affiche s’ouvre', async () => {
    const w = mountCase()
    await w.get('[data-test="vitrine-reason-LINK"] input').setValue(true)
    await w.setProps({ poster: P2 })
    expect(w.get('[data-test="vitrine-reject"]').attributes('disabled')).toBeDefined()
  })

  it('pendant l’envoi, les deux boutons sont bloqués ; l’erreur s’affiche', () => {
    const w = mountCase({ busy: true, error: 'Déjà traitée. La liste a été relue.' })
    expect(w.get('[data-test="vitrine-approve"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-test="vitrine-reject"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-test="vitrine-decision-error"]').text()).toContain('Déjà traitée')
  })

  it('sans le droit de décider, ni motifs ni boutons', () => {
    const w = mountCase({ canDecide: false })
    expect(w.find('[data-test="vitrine-approve"]').exists()).toBe(false)
    expect(w.find('[data-test="vitrine-reject"]').exists()).toBe(false)
    expect(w.find('[data-test^="vitrine-reason-"]').exists()).toBe(false)
  })
})
