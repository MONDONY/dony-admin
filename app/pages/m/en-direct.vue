<script setup lang="ts">
import SupervisionBoard from '@/features/supervision/components/SupervisionBoard.vue'

definePageMeta({ layout: 'mobile', middleware: 'admin-only', permission: 'CONFIG_MANAGE', pageTitle: 'En direct' })
</script>

<template>
  <ClientOnly><SupervisionBoard compact /></ClientOnly>
</template>
