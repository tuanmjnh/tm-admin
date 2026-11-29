<script setup lang="ts">
definePageMeta({ layout: 'supplier' as any })
const { t } = useI18n()
</script>

<template>
  <div class="h-full flex flex-col overflow-hidden relative">
    <LazyDashboardSupplier />
  </div>
</template>
