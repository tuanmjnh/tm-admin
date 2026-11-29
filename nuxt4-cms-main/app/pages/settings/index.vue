<script setup lang="ts">
const localePath = useLocalePath()
// Redirect to first child or products
await navigateTo(localePath('/settings/company'))
</script>

<template>
  <div>{{ $t('common.loading_text') }}</div>
</template>
