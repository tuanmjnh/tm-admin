<script setup lang="ts">
const localePath = useLocalePath()
// Redirect to first child or posts
await navigateTo(localePath('/finance/center'))
</script>

<template>
  <div>{{ $t('common.loading_text') }}</div>
</template>
