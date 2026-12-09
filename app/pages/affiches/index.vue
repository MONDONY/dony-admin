<script setup lang="ts">
import VitrinePosterWorkbench from '@/features/vitrine/components/VitrinePosterWorkbench.vue'

definePageMeta({
  middleware: 'admin-only', permission: 'GP_PRO_REVIEW',
  pageTitle: 'Affiches à vérifier', pageSubtitle: 'Affiches de vitrine envoyées par les GP Pro',
})
</script>

<template>
  <VitrinePosterWorkbench />
</template>
