import { setActivePinia, createPinia } from 'pinia'
import { beforeEach, describe, it, expect } from 'vitest'
import { useAuthStore, effectivePermissions, ALL_PERMISSIONS, type AdminUser } from '@/stores/auth'
import { seedAuth } from '~/tests/helpers/auth'

const adminUser: AdminUser = {
  id: 'user-1',
  email: 'admin@yadony.com',
  role: 'ADMIN',
  status: 'ACTIVE',
  mustChangePassword: false,
  permissionOverrides: {},
}

describe('useAuthStore (admin)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('starts unauthenticated, not admin', () => {
    const store = useAuthStore()
    expect(store.isAuthenticated).toBe(false)
    expect(store.isAdmin).toBe(false)
  })

  it('setSession with ADMIN role makes isAdmin true', () => {
    const store = useAuthStore()
    store.setSession('tok', adminUser)
    expect(store.isAuthenticated).toBe(true)
    expect(store.isAdmin).toBe(true)
  })

  it('setSession with SUPER_ADMIN makes isAdmin true', () => {
    const store = useAuthStore()
    store.setSession('tok', { ...adminUser, role: 'SUPER_ADMIN' })
    expect(store.isAdmin).toBe(true)
  })

  it('setSession with SUPPORT makes isAdmin true', () => {
    const store = useAuthStore()
    store.setSession('tok', { ...adminUser, role: 'SUPPORT' })
    expect(store.isAdmin).toBe(true)
    expect(store.isSupport).toBe(true)
  })

  it('clear() resets and drops admin', () => {
    const store = useAuthStore()
    store.setSession('tok', adminUser)
    store.clear()
    expect(store.isAuthenticated).toBe(false)
    expect(store.isAdmin).toBe(false)
  })

  it('does not persist the token in localStorage', () => {
    useAuthStore().setSession('token', adminUser)
    expect(localStorage.getItem('yadony-admin-session')).toBeNull()
  })

  it('does not expose a rehydrate action', () => {
    const store = useAuthStore() as unknown as Record<string, unknown>
    expect(store.rehydrate).toBeUndefined()
  })

  // --- Permissions effectives (miroir AdminPermissions.effective() backend) ---

  it('SUPER_ADMIN has all permissions and ignores overrides', () => {
    const store = useAuthStore()
    store.setSession('t', { ...adminUser, role: 'SUPER_ADMIN', permissionOverrides: { ADMIN_MANAGE: false } })
    expect(store.can('ADMIN_MANAGE')).toBe(true)
    expect(store.permissions.size).toBe(ALL_PERMISSIONS.length)
  })

  it('ADMIN has everything except ADMIN_MANAGE', () => {
    const store = useAuthStore()
    store.setSession('t', adminUser)
    expect(store.can('PAYMENT_REFUND')).toBe(true)
    expect(store.can('DISPUTE_RESOLVE')).toBe(true)
    expect(store.can('ADMIN_MANAGE')).toBe(false)
  })

  it('SUPPORT lacks destructive payment/dispute/promo/audit/export permissions', () => {
    const store = useAuthStore()
    store.setSession('t', { ...adminUser, role: 'SUPPORT' })
    expect(store.can('PAYMENT_VIEW')).toBe(true)
    expect(store.can('ALERT_RESOLVE')).toBe(true)
    expect(store.can('PAYMENT_RELEASE')).toBe(false)
    expect(store.can('PAYMENT_REFUND')).toBe(false)
    expect(store.can('DISPUTE_RESOLVE')).toBe(false)
    expect(store.can('PROMO_MANAGE')).toBe(false)
    expect(store.can('AUDIT_VIEW')).toBe(false)
    expect(store.can('EXPORT_RUN')).toBe(false)
    expect(store.can('ADMIN_MANAGE')).toBe(false)
  })

  it('overrides grant and revoke permissions for non-super roles', () => {
    const store = useAuthStore()
    store.setSession('t', { ...adminUser, role: 'SUPPORT', permissionOverrides: { PAYMENT_REFUND: true, USER_BAN: false } })
    expect(store.can('PAYMENT_REFUND')).toBe(true)
    expect(store.can('USER_BAN')).toBe(false)
  })

  it('can() is false for everything when logged out', () => {
    const store = useAuthStore()
    expect(store.can('METRICS_VIEW')).toBe(false)
    expect(store.permissions.size).toBe(0)
  })

  it('effectivePermissions ignores unknown permission names', () => {
    const set = effectivePermissions('SUPPORT', { NOT_A_PERMISSION: true, USER_VIEW: false })
    expect(set.has('USER_VIEW')).toBe(false)
    expect([...set].every((p) => (ALL_PERMISSIONS as readonly string[]).includes(p))).toBe(true)
  })

  it('ADMIN can remove content and mute messaging', () => {
    seedAuth('ADMIN')
    const auth = useAuthStore()
    expect(auth.can('CONTENT_REMOVE')).toBe(true)
    expect(auth.can('USER_MESSAGE_MUTE')).toBe(true)
  })

  it('SUPPORT n’a plus suspendre, bannir ni couper la messagerie', () => {
    seedAuth('SUPPORT')
    const auth = useAuthStore()
    expect(auth.can('USER_SUSPEND')).toBe(false)
    expect(auth.can('USER_BAN')).toBe(false)
    expect(auth.can('USER_MESSAGE_MUTE')).toBe(false)
    for (const p of ['USER_KYC', 'SUPPORT_TICKET_VIEW', 'SUPPORT_TICKET_MANAGE', 'REPORT_RESOLVE', 'ALERT_RESOLVE', 'MESSAGE_DELETE', 'RATING_MODERATE'] as const) {
      expect(auth.can(p)).toBe(true)
    }
    expect(effectivePermissions('SUPPORT', {}).size).toBe(15)
  })

  it('SUPPORT ne peut ni retirer un contenu ni supprimer un avis', () => {
    seedAuth('SUPPORT')
    const auth = useAuthStore()
    expect(auth.can('CONTENT_REMOVE')).toBe(false)
    expect(auth.can('RATING_DELETE')).toBe(false)
  })

  it('SUPPORT can receive CONTENT_REMOVE via an override', () => {
    seedAuth('SUPPORT', { CONTENT_REMOVE: true })
    expect(useAuthStore().can('CONTENT_REMOVE')).toBe(true)
  })

  // 33 depuis la messagerie support, qui ajoute SUPPORT_TICKET_VIEW et
  // SUPPORT_TICKET_MANAGE. Ce compteur ne vaut que comme garde-fou grossier : c'est
  // permissionCoverage.spec.ts qui compare les noms un à un à l'enum backend, et qui
  // attrapera une divergence que ce nombre laisserait passer.
  // 34 avec REPORT_DELETE (suppression des signalements, yadony-back #318).
  // 35 avec WALLET_ADJUST (correction manuelle de solde, PR dony-back feature/admin-wallet-ajustement).
  // 36 avec KYC_DECIDE (décisions manuelles KYC, PR dony-back feature/admin-kyc-file-decisions).
  // 37 avec TOPUP_CODE_MANAGE (codes de recharge du solde, PR yadony-back feature/codes-recharge-solde).
  // 38 avec ASSISTANT_MANAGE (clés d'API des fournisseurs de l'assistant IA, yadony-back #547).
  // 39 avec GP_PRO_REVIEW (demandes et retrait du badge GP Pro, yadony-back #560).
  // 40 avec DAC7_REPORT (préparation et export de la déclaration DAC7, yadony-back lot 3b).
  // 41 avec USER_PHONE_VERIFY (valider un numéro déclaré sans SMS).
  // 42 avec REWARD_MANAGE (réglages et suivi des récompenses de parrainage, yadony-back).
  it('exposes 42 permissions, mirroring the backend enum', () => {
    expect(ALL_PERMISSIONS).toHaveLength(42)
  })

  it('REWARD_MANAGE : ADMIN et SUPER_ADMIN, jamais SUPPORT (règle des récompenses = argent de la plateforme)', () => {
    expect(effectivePermissions('ADMIN', {}).has('REWARD_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('REWARD_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('REWARD_MANAGE')).toBe(false)
  })

  it('DAC7_REPORT : ADMIN et SUPER_ADMIN, pas SUPPORT (déclaration fiscale de la plateforme)', () => {
    expect(effectivePermissions('ADMIN', {}).has('DAC7_REPORT')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('DAC7_REPORT')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('DAC7_REPORT')).toBe(false)
  })

  it('DAC7_REPORT peut être accordée à SUPPORT par un override', () => {
    expect(effectivePermissions('SUPPORT', { DAC7_REPORT: true }).has('DAC7_REPORT')).toBe(true)
  })

  it('GP_PRO_REVIEW : ADMIN et SUPER_ADMIN, pas SUPPORT (le badge est un signal de confiance)', () => {
    expect(effectivePermissions('ADMIN', {}).has('GP_PRO_REVIEW')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('GP_PRO_REVIEW')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('GP_PRO_REVIEW')).toBe(false)
  })

  it('ASSISTANT_MANAGE : ADMIN et SUPER_ADMIN, pas SUPPORT (une clé d\'API est un secret)', () => {
    expect(effectivePermissions('ADMIN', {}).has('ASSISTANT_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('ASSISTANT_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('ASSISTANT_MANAGE')).toBe(false)
  })

  it('KYC_DECIDE : ADMIN et SUPER_ADMIN, pas SUPPORT (qui garde USER_KYC)', () => {
    expect(effectivePermissions('ADMIN', {}).has('KYC_DECIDE')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('KYC_DECIDE')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('KYC_DECIDE')).toBe(false)
    expect(effectivePermissions('SUPPORT', {}).has('USER_KYC')).toBe(true)
  })

  it('TOPUP_CODE_MANAGE : ADMIN et SUPER_ADMIN, pas SUPPORT', () => {
    expect(effectivePermissions('ADMIN', {}).has('TOPUP_CODE_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('TOPUP_CODE_MANAGE')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('TOPUP_CODE_MANAGE')).toBe(false)
  })

  it('WALLET_ADJUST : ADMIN et SUPER_ADMIN, pas SUPPORT', () => {
    expect(effectivePermissions('ADMIN', {}).has('WALLET_ADJUST')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('WALLET_ADJUST')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('WALLET_ADJUST')).toBe(false)
  })

  it('REPORT_DELETE : ADMIN et SUPER_ADMIN, pas SUPPORT', () => {
    expect(effectivePermissions('ADMIN', {}).has('REPORT_DELETE')).toBe(true)
    expect(effectivePermissions('SUPER_ADMIN', {}).has('REPORT_DELETE')).toBe(true)
    expect(effectivePermissions('SUPPORT', {}).has('REPORT_DELETE')).toBe(false)
  })

  it('SUPPORT porte les deux permissions de la messagerie support', () => {
    seedAuth('SUPPORT')
    const auth = useAuthStore()
    expect(auth.can('SUPPORT_TICKET_VIEW')).toBe(true)
    expect(auth.can('SUPPORT_TICKET_MANAGE')).toBe(true)
  })

  it('ADMIN et SUPER_ADMIN portent aussi la messagerie support', () => {
    seedAuth('ADMIN')
    expect(useAuthStore().can('SUPPORT_TICKET_MANAGE')).toBe(true)
  })

  it('ADMIN peut diffuser une notification et modifier la configuration', () => {
    seedAuth('ADMIN')
    const auth = useAuthStore()
    expect(auth.can('NOTIFICATION_SEND')).toBe(true)
    expect(auth.can('CONFIG_MANAGE')).toBe(true)
  })

  it('SUPER_ADMIN les porte aussi', () => {
    seedAuth('SUPER_ADMIN')
    const auth = useAuthStore()
    expect(auth.can('NOTIFICATION_SEND')).toBe(true)
    expect(auth.can('CONFIG_MANAGE')).toBe(true)
  })

  it('SUPPORT ne peut ni diffuser ni configurer', () => {
    seedAuth('SUPPORT')
    const auth = useAuthStore()
    expect(auth.can('NOTIFICATION_SEND')).toBe(false)
    expect(auth.can('CONFIG_MANAGE')).toBe(false)
  })

  it('SUPPORT peut recevoir CONFIG_MANAGE via un override explicite', () => {
    seedAuth('SUPPORT', { CONFIG_MANAGE: true })
    const auth = useAuthStore()
    expect(auth.can('CONFIG_MANAGE')).toBe(true)
    expect(auth.can('NOTIFICATION_SEND')).toBe(false)
  })
})
