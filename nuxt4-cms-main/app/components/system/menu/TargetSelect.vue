<script setup lang="ts">
const props = defineProps<{
  modelValue?: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()
const { t } = useI18n()
const { contentLocale } = useContentLocale()
const { fetchOptions: fetchSystemOptions } = useSystemData()
const rawOptions = ref<any[]>([])

const fetchOptions = async () => {
  try {
    const data = await fetchSystemOptions('menu_target')
    if (data && data.length) rawOptions.value = data
  } catch (e) {
    // Fail silent
  }
}

onMounted(() => {
  fetchOptions()
})

const options = computed(() => {
  if (rawOptions.value.length) {
    return rawOptions.value.map(i => {
      const titleObj = i.title || {}
      const title = titleObj[contentLocale.value] || titleObj['en'] || Object.values(titleObj)[0] || i.code
      return { title: title, value: i.code }
    })
  }
  // Fallback defaults
  return [
    { title: t('menu.target_self'), value: '_self' },
    { title: t('menu.target_blank'), value: '_blank' },
    { title: t('menu.target_parent'), value: '_parent' },
    { title: t('menu.target_top'), value: '_top' }
  ]
})

const value = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val!)
})
</script>

<template>
  <USelect v-model="value" :items="options" label-key="title" value-key="value" v-bind="$attrs" />
</template>
