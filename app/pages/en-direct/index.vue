<script setup lang="ts">
import SupervisionBoard from '@/features/supervision/components/SupervisionBoard.vue'

definePageMeta({ middleware: 'admin-only', permission: 'CONFIG_MANAGE', pageTitle: 'En direct', pageSubtitle: 'État des services et dernières erreurs' })
</script>

<template>
  <ClientOnly><SupervisionBoard /></ClientOnly>
</template>
