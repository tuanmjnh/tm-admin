<script setup lang="ts">
import { z } from 'zod'

const props = defineProps<{
  modelValue: any
  loading?: boolean
  hideBottom?: boolean
  parents?: any[]
}>()
const emit = defineEmits(['update:modelValue', 'submit', 'cancel'])

const {
  buildLocalizedSchema,
  autoFillLocalizedField,
  contentLocale
} = useContentLocale()

const { fetchRoles, store: roleStore } = useAdminRole()
const { roles } = storeToRefs(roleStore)

const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const schema = computed(() => {
  return z.object({
    title: buildLocalizedSchema(true),
    type: z.string(),
    url: form.value.type === 'url' ? buildLocalizedSchema(true) : buildLocalizedSchema(false),
    target: z.string().optional(),
    icon: z.string().optional(),
    cssClass: z.string().optional(),
    pid: z.string().nullable().optional(),
    permission: z.object({
      type: z.enum(['public', 'auth', 'guest', 'auth_roles']),
      roles: z.array(z.string()).optional()
    }).optional()
  })
})

const formRef = ref()
const { fetchSourceOptions } = useAdminMenu()
const { initLocalizedField, getLocalizedValue, contentLocales } = useContentLocale()

// Source Picker State
const isPickerOpen = ref(false)
const loadingSource = ref(false)
const refTitle = ref('')

const sourceState = reactive({
  items: [] as any[],
  loading: false,
  total: 0,
  nextCursor: null as string | number | null,
  params: {
    type: form.value.type || 'url',
    search: '',
    page: 1,
    limit: (form.value.type?.includes('category') || form.value.type?.includes('tags')) ? 500 : 20,
    cursor: null as string | number | null
  }
})

const fetchSourceData = async (reset = true) => {
  if (form.value.type === 'url') return
  sourceState.loading = true
  if (reset) {
    sourceState.params.page = 1
    sourceState.params.cursor = null
  }
  try {
    const res = await fetchSourceOptions(
      form.value.type,
      sourceState.params.search,
      sourceState.params.limit,
      sourceState.params.page,
      sourceState.params.cursor as any
    )
    if (reset) {
      sourceState.items = res.data || []
    } else {
      sourceState.items = [...sourceState.items, ...(res.data || [])]
    }
    sourceState.total = res.total || 0
    sourceState.nextCursor = res.nextCursor || null
  } finally {
    sourceState.loading = false
  }
}

const onTypeChange = (type: string) => {
  // Only reset if the type is explicitly changed to a different one
  if (type !== form.value.type) {
    form.value.type = type
    form.value.refId = null
    form.value.url = initLocalizedField()
    refTitle.value = ''
  }

  if (type !== 'url') {
    sourceState.params.type = type
    sourceState.params.search = ''
    sourceState.params.limit = (type.includes('category') || type.includes('tags')) ? 500 : 20
    fetchSourceData()
  }
}

const onSourceSelect = (source: any) => {
  form.value.refId = source.refId
  // Update Title (only if empty or user wants to sync)
  if (!getLocalizedValue(form.value.title)) {
    if (source.title && typeof source.title === 'object') {
      form.value.title = { ...initLocalizedField(), ...source.title }
    } else if (typeof source.title === 'string') {
      form.value.title[contentLocale.value] = source.title
    }
  }

  // Set Local UI Title
  refTitle.value = typeof source.title === 'object' ? getLocalizedValue(source.title) : source.title
  // Update URL
  if (source.url && typeof source.url === 'object') {
    form.value.url = { ...initLocalizedField(), ...source.url }
  } else if (typeof source.url === 'string') {
    // For non-URL types, we store the slug in the current locale
    form.value.url = { ...initLocalizedField(), [contentLocale.value]: source.url }
  }

  isPickerOpen.value = false
}

const onSourceSearch = (q: string) => {
  sourceState.params.search = q
  fetchSourceData()
}

const onSourceLoadMore = () => {
  if (sourceState.nextCursor && !sourceState.loading) {
    sourceState.params.cursor = sourceState.nextCursor
    fetchSourceData(false)
  }
}

// Try to resolve current refId title on mount or when refId changes
watch(() => form.value.refId, async (newId) => {
  if (newId && form.value.type !== 'url' && !refTitle.value) {
    // If we have refId but no title, it's likely initial edit
    // We can try to find it in the current source items or fetch it
    // For simplicity, if it's not in items, we just show the ID or a placeholder
    const found = sourceState.items.find(i => i._id === newId)
    if (found) {
      refTitle.value = getLocalizedValue(found.title || found.name)
    }
  }
}, { immediate: true })

const parentItem = computed(() => {
  if (!form.value.pid || !props.parents) return null
  return props.parents.find(p => p._id === form.value.pid)
})

onMounted(() => {
  if (!roles.value.length) {
    fetchRoles({}, true)
  }
  if (form.value.type !== 'url') {
    fetchSourceData()
  }
})

const onSubmit = () => {
  // Autofill data before submitting to ensure consistency
  if (form.value.title) form.value.title = autoFillLocalizedField(form.value.title)
  if (form.value.type === 'url' && form.value.url) form.value.url = autoFillLocalizedField(form.value.url)
  emit('submit')
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" @submit="onSubmit">
    <div class="space-y-4">
      <!-- Card 1: Basic Info -->
      <UCard :ui="{ body: 'p-4 sm:p-4' }">
        <template #header>
          <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('common.basic_info') }}</h4>
        </template>
        <LazySharedLanguageSelector class="mb-4" />

        <!-- Parent Info (Readonly) -->
        <UFormField v-if="parentItem" :label="$t('common.parent')" class="mb-4 opacity-80">
          <div
            class="flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
            <div class="flex items-center gap-1">
              <UIcon name="i-lucide-corner-down-right" class="size-4 text-gray-400" />
              <span class="text-xs font-medium text-gray-500 italic">{{ parentItem.title }}</span>
            </div>
            <!-- <UKbd v-if="parentItem._id" size="sm" class="ml-auto opacity-50 uppercase tracking-tighter">
              {{ parentItem._id?.substring(0, 6) }}
            </UKbd> -->
            <span class="text-xs font-medium text-gray-500 italic">{{ parentItem.url }}</span>
          </div>
        </UFormField>

        <div class="grid gap-3">
          <UFormField :label="$t('menu.link_type')" name="type">
            <LazySystemMenuLinkTypeSelect v-model="form.type" class="w-full" @update:model-value="onTypeChange" />
          </UFormField>

          <UFormField v-if="form.title" :label="$t('common.title')" :name="`title.${contentLocale}`" required
            :hint="`${form.title[contentLocale]?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.title[contentLocale]" class="w-full" :maxlength="100" v-format-text:first />
          </UFormField>

          <UFormField v-if="form.type === 'url' && form.url" :label="$t('menu.url')" :name="`url.${contentLocale}`"
            :hint="`${form.url[contentLocale]?.length || 0}/255 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.url[contentLocale]" class="w-full" :maxlength="255" />
          </UFormField>

          <!-- Resource Selector for non-URL types -->
          <UFormField v-if="form.type !== 'url'" :label="$t('menu.source')" name="refId" required>
            <UPopover v-model:open="isPickerOpen" :ui="{ content: 'p-0 w-[350px] sm:w-[500px] h-[400px]' }">
              <UButton :label="refTitle || $t('common.select_source')" icon="i-lucide-search" color="neutral"
                variant="subtle" class="w-full justify-start" :loading="loadingSource" />
              <template #content>
                <LazySystemMenuSourcePicker mode="single" :type="form.type" :items="sourceState.items"
                  :loading="sourceState.loading" :total="sourceState.total" :next-cursor="sourceState.nextCursor"
                  class="border-none" @select="onSourceSelect" @search="onSourceSearch" @load-more="onSourceLoadMore"
                  @change-type="onTypeChange" />
              </template>
            </UPopover>
            <template v-if="form.refId && form.url[contentLocale]" #hint>
              <div class="flex items-center gap-1">
                <UIcon name="i-lucide-link" class="size-3" />
                <span class="text-[10px] text-gray-500 font-mono italic truncate max-w-[200px]">
                  {{ form.url[contentLocale] }}
                </span>
              </div>
            </template>
          </UFormField>
        </div>
      </UCard>

      <!-- Card 2: Display Configuration -->
      <UCard :ui="{ body: 'p-4 sm:p-4' }">
        <template #header>
          <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('common.display_settings') }}</h4>
        </template>
        <div class="grid grid-cols-2 gap-3">
          <UFormField :label="$t('menu.target')" name="target">
            <LazySystemMenuTargetSelect v-model="form.target" class="w-full" />
          </UFormField>

          <UFormField :label="$t('common.icon')" name="icon">
            <LazyInputsIconSelector v-model="form.icon" mode="popover" placeholder="i-lucide-home" />
          </UFormField>

          <UFormField :label="$t('menu.css_class')" name="cssClass" class="col-span-full"
            :hint="`${form.cssClass?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="form.cssClass" class="w-full" placeholder=".custom-menu-item" :maxlength="100" />
          </UFormField>

          <div class="col-span-full pt-2">
            <UCheckbox v-model="form.isVisible" :label="$t('common.active')" />
          </div>
        </div>
      </UCard>

      <!-- Card 3: Permission -->
      <UCard :ui="{ body: 'p-4 sm:p-4' }">
        <template #header>
          <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('menu.access_control') }}</h4>
        </template>
        <UFormField name="permission.type">
          <LazySystemMenuPermissionTypeSelect v-model="form.permission.type"
            v-model:roles-model="form.permission.roles" />
        </UFormField>
      </UCard>
    </div>
  </UForm>
</template>
