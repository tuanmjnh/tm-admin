<!-- <script setup lang="ts">
const localePath = useLocalePath()
definePageMeta({
  middleware: [
    function (to, from) {
      return navigateTo(localePath('/content/posts'))
    }
  ]
})
</script>
<template>
  <div>{{ $t('common.loading_text') }}</div>
</template> -->
<script setup lang="ts">
const localePath = useLocalePath()
// Redirect to first child or posts
await navigateTo(localePath('/content/posts'))
</script>

<template>
  <div>{{ $t('common.loading_text') }}</div>
</template>
