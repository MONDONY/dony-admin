<script setup lang="ts">
import { ref } from 'vue'
import ConfirmActionDialog from '@/components/ui/ConfirmActionDialog.vue'
import WheelSwitch from '@/features/rewards/components/WheelSwitch.vue'
import { LEGAL_STATUS_LABELS, countryName } from '@/features/rewards/lib/wheelLabels'
import type { CountrySetting } from '@/features/rewards/types/wheel'

/**
 * Pays où la roue est ouverte (indicatif du numéro de téléphone). Le statut juridique est en lecture
 * seule : ouvrir un pays qui n'est pas `OPEN` demande une confirmation qui le cite. Fermer est immédiat.
 */
defineProps<{ disabled?: boolean }>()
const countries = defineModel<CountrySetting[]>('countries', { required: true })

const pending = ref<CountrySetting | null>(null)

/** Remplace la liste au lieu de modifier un pays : le brouillon appartient au parent. */
function setOpen(callingCode: string, open: boolean) {
  countries.value = countries.value.map(c => (c.callingCode === callingCode ? { ...c, open } : c))
}
function toggle(c: CountrySetting, open: boolean) {
  if (open && c.legalStatus !== 'OPEN') pending.value = c
  else setOpen(c.callingCode, open)
}
function confirmOpen() {
  if (pending.value) setOpen(pending.value.callingCode, true)
  pending.value = null
}
</script>

<template>
  <section class="rounded-card border border-border bg-surface p-5">
    <h2 class="font-display text-base font-semibold">Pays où la roue est ouverte</h2>
    <ul class="mt-2 divide-y divide-border">
      <li v-for="c in countries" :key="c.callingCode" class="flex items-center justify-between gap-3 py-3" :data-test="`wheel-country-${c.callingCode}`">
        <div>
          <p class="text-sm font-medium">{{ countryName(c.country) }} <span class="font-normal text-text-muted">(+{{ c.callingCode }})</span></p>
          <p class="text-xs text-text-muted" data-test="wheel-country-status">{{ LEGAL_STATUS_LABELS[c.legalStatus] ?? c.legalStatus }}</p>
        </div>
        <WheelSwitch
          :model-value="c.open" :test-id="`wheel-country-switch-${c.callingCode}`" :label="`Roue ouverte : ${countryName(c.country)}`"
          :disabled="disabled" @update:model-value="toggle(c, $event)"
        />
      </li>
    </ul>
    <ConfirmActionDialog
      :open="pending !== null"
      title="Ouvrir ce pays ?"
      :message="`Le statut juridique de ${pending ? countryName(pending.country) : ''} est « ${pending ? LEGAL_STATUS_LABELS[pending.legalStatus] : ''} ». L’ouverture ne devrait venir qu’après validation. La roue sera visible dès l’enregistrement.`"
      confirm-label="Ouvrir ce pays"
      @confirm="confirmOpen" @cancel="pending = null"
    />
  </section>
</template>
