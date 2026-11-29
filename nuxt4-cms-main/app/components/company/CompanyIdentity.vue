<script setup lang="ts">
const props = defineProps<{
  contentLocale: string
}>()

const logo = defineModel<any>('logo')
const favicon = defineModel<any>('favicon')
const name = defineModel<any>('name')
const shortName = defineModel<any>('shortName')
const badge = defineModel<any>('badge')
const taxCode = defineModel<string>('taxCode')
const slogan = defineModel<any>('slogan')
const desc = defineModel<any>('desc')
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-12 gap-8">
    <!-- Visual Assets -->
    <div class="md:col-span-4 space-y-6">
      <UFormField :label="$t('common.logo')" name="logo">
        <LazyInputsInputIcon v-model="logo" label="Logo"
          :description="$t('company.logo_desc', 'Company logo (Icon, Image or SVG)')" />
      </UFormField>
      <UFormField :label="$t('common.favicon', 'Favicon')" name="favicon">
        <LazyInputsInputIcon v-model="favicon" label="Favicon"
          :description="$t('company.favicon_desc', 'Web browser icon (Favicon)')" />
      </UFormField>
    </div>

    <!-- Content Info -->
    <div class="md:col-span-8 flex flex-col gap-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UFormField :label="$t('company.name')" :name="`name.${contentLocale}`" required
          :hint="(name[contentLocale]?.length || 0) + '/100' + ' | ' + contentLocale" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="name[contentLocale]" class="w-full" icon="i-lucide-building" :maxlength="100"
            v-format-text:first />
        </UFormField>
        <UFormField :label="$t('company.short_name')" :name="`shortName.${contentLocale}`"
          :hint="(shortName[contentLocale]?.length || 0) + '/50' + ' | ' + contentLocale" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="shortName[contentLocale]" class="w-full" icon="i-lucide-tag" :maxlength="50"
            v-format-text:first />
        </UFormField>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UFormField :label="$t('company.badge')" name="badge" :hint="`${badge[contentLocale]?.length || 0}/100`"
          :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="badge[contentLocale]" class="w-full" icon="i-lucide-badge" :maxlength="100" v-format-text />
        </UFormField>
        <UFormField :label="$t('company.tax_code')" name="taxCode" :hint="`${taxCode?.length || 0}/20`"
          :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="taxCode" class="w-full" icon="i-lucide-file-text" :maxlength="20" v-format-text />
        </UFormField>
      </div>
      <UFormField :label="$t('company.slogan')" :name="`slogan.${contentLocale}`"
        :hint="(slogan[contentLocale]?.length || 0) + '/200' + ' | ' + contentLocale" :ui="{ hint: 'text-[9px]' }">
        <UInput v-model="slogan[contentLocale]" class="w-full" icon="i-lucide-sparkles" :maxlength="200"
          v-format-text:first />
      </UFormField>
      <UFormField :label="$t('common.description')" :name="`desc.${contentLocale}`"
        :hint="(desc[contentLocale]?.length || 0) + '/1000' + ' | ' + contentLocale" :ui="{ hint: 'text-[9px]' }">
        <UTextarea v-model="desc[contentLocale]" class="w-full" :maxlength="1000" v-format-text:first :rows="5" />
      </UFormField>
    </div>
  </div>
</template>
