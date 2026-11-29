<script setup lang="ts">
import type { NuxtError } from '#app'
defineProps<{ error: NuxtError }>()
const { locale } = useI18n()
useHead({ htmlAttrs: { lang: locale } })
</script>

<template>
  <UApp>
    <!-- <UError :error="error" /> -->
    <UError :clear="{ label: $t('error.back_to_home'), variant: 'soft' }" :error="{
      statusCode: 404,
      statusMessage: $t('error.page_not_found'),
      message: $t('error.page_not_found_desc')
    }" />
  </UApp>
</template>
