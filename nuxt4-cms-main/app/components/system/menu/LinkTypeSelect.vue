<script setup lang="ts">
const props = defineProps<{
  modelValue?: string
  class?: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const { contentLocale } = useContentLocale()
const { fetchOptions: fetchSystemOptions } = useSystemData()
const rawOptions = ref<any[]>([])
const { t } = useI18n()
const fetchOptions = async () => {
  try {
    const data = await fetchSystemOptions('menu_link_type')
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
  // Fallback defaults if no system data found
  return [
    { title: t('menu.type_url'), value: 'url' },
    { title: t('menu.type_page'), value: 'page' },
    { title: t('menu.type_post'), value: 'post' },
    { title: t('products.title'), value: 'product' },
    { title: t('categories.product'), value: 'product_category' },
    { title: t('categories.content'), value: 'content_category' },
    { title: t('common.tags'), value: 'tags' }
  ]
})

const value = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val!)
})
</script>

<template>
  <USelect v-model="value" :items="options" label-key="title" value-key="value"
    :placeholder="$t('common.select_source')" v-bind="$attrs" :class="class" />
</template>
