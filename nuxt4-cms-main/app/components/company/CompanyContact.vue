<script setup lang="ts">
const props = defineProps<{
  contentLocale: string
}>()

const email = defineModel<string>('email')
const phone = defineModel<string>('phone')
const hotline = defineModel<string>('hotline')
const fax = defineModel<string>('fax')
const website = defineModel<string>('website')
const openingHours = defineModel<any>('openingHours')
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
    <UFormField :label="$t('company.email')" name="email" :hint="`${email?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="email" class="w-full" icon="i-lucide-mail" :maxlength="100" v-format-text />
    </UFormField>
    <UFormField :label="$t('company.phone')" name="phone" :hint="`${phone?.length || 0}/20`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="phone" class="w-full" icon="i-lucide-phone" :maxlength="20" v-format-text />
    </UFormField>
    <UFormField :label="$t('company.hotline')" name="hotline" :hint="`${hotline?.length || 0}/20`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="hotline" class="w-full" icon="i-lucide-phone-call" :maxlength="20" v-format-text />
    </UFormField>
    <UFormField :label="$t('company.fax')" name="fax" :hint="`${fax?.length || 0}/20`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="fax" class="w-full" icon="i-lucide-printer" :maxlength="20" v-format-text />
    </UFormField>
    <UFormField :label="$t('company.website')" name="website" :hint="`${website?.length || 0}/255`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="website" class="w-full" icon="i-lucide-globe" :maxlength="255" v-format-text />
    </UFormField>
    <UFormField :label="$t('company.opening_hours')" :name="`openingHours.${contentLocale}`"
      :hint="(openingHours[contentLocale]?.length || 0) + '/100' + ' | ' + contentLocale" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="openingHours[contentLocale]" class="w-full" icon="i-lucide-clock" :maxlength="100"
        v-format-text />
    </UFormField>
  </div>
</template>
