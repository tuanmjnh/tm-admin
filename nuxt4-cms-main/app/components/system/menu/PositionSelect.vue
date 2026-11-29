<script setup lang="ts">
const props = defineProps<{
  modelValue?: any
  showAll?: boolean
  mode?: 'select' | 'filter'
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
}>()
const { t } = useI18n()
const { systemType } = useAdminMenu()
const { fetchOptions: fetchSystemOptions } = useSystemData()
const { contentLocale } = useContentLocale()

const rawPositions = ref<any[]>([])
const localPositions = [
  { title: { en: 'Header', vi: 'Header' }, code: 'HEADER' },
  { title: { en: 'Footer', vi: 'Footer' }, code: 'FOOTER' },
  { title: { en: 'Sidebar', vi: 'Sidebar' }, code: 'SIDEBAR' },
  { title: { en: 'Mobile', vi: 'Mobile' }, code: 'MOBILE' },
  { title: { en: 'Custom', vi: 'Custom' }, code: 'CUSTOM' }
]

const fetchPositions = async () => {
  try {
    const data = await fetchSystemOptions(systemType)
    if (data && data.length > 0) {
      rawPositions.value = data
    } else {
      rawPositions.value = localPositions
    }
  } catch (e) {
    rawPositions.value = localPositions
  }
}

onMounted(() => {
  fetchPositions()
})

const options = computed(() => {
  const items = rawPositions.value.map(i => {
    const titleObj = i.title || {}
    const title = titleObj[contentLocale.value] || titleObj['en'] || Object.values(titleObj)[0] || i.code
    return { title: title, value: i.code, description: i.code }
  })

  if (props.showAll) {
    items.unshift({
      title: t('common.all-position'),
      value: null,
      description: 'ALL-POSITION'
    })
  }
  return items
})

const value = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})
</script>

<template>
  <USelectMenu v-model="value" :items="options" value-key="value" label-key="title" searchable v-bind="$attrs"
    :filter-fields="['title', 'value']" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
    <template #empty>{{ $t('common.no_data') }}</template>
  </USelectMenu>
</template>
