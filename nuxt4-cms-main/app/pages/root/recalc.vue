<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const { user } = useAuth()
const toast = useToast()

onMounted(() => {
  if (!user.value?.isRoot) {
    navigateTo(localePath('/'))
  }
})

const modules = [
  { key: 'all', label: 'root.recalc.all', icon: 'i-lucide-layers', color: 'primary' },
  { key: 'content-categories', label: 'seed.items.content-categories', icon: 'i-lucide-folder-tree', color: 'info' },
  { key: 'item-categories', label: 'seed.items.item-categories', icon: 'i-lucide-list-tree', color: 'info' },
  { key: 'contents', label: 'route.content', icon: 'i-lucide-file-text', color: 'warning' },
  { key: 'items', label: 'route.items', icon: 'i-lucide-package', color: 'success' }
]

const loadingKey = ref<string | null>(null)
const isConfirmOpen = ref(false)
const selectedModule = ref<any>(null)

const requestRecalc = (mod: any) => {
  selectedModule.value = mod
  isConfirmOpen.value = true
}

const handleRecalc = async () => {
  if (!selectedModule.value) return
  const moduleKey = selectedModule.value.key
  loadingKey.value = moduleKey
  isConfirmOpen.value = false

  try {
    const res = await $api<IApiResponse<any>>('/api/v1/root/recalc', {
      query: { module: moduleKey }
    })

    // Build summary message
    let desc = ''
    if (moduleKey === 'all' || moduleKey === 'content-categories') desc += `+ ${res.data.contentCategories} ${t('seed.items.content-categories')}\n`
    if (moduleKey === 'all' || moduleKey === 'item-categories') desc += `+ ${res.data.itemCategories} ${t('seed.items.item-categories')}\n`
    if (moduleKey === 'all' || moduleKey === 'contents') desc += `+ ${res.data.contents} ${t('route.content')}\n`
    if (moduleKey === 'all' || moduleKey === 'items') desc += `+ ${res.data.items} ${t('route.items')}`

    toast.add({
      title: t('common.success'),
      description: desc.trim(),
      color: 'success'
    })
  } catch (err: any) {
    toast.add({ title: t('common.error'), description: err.message, color: 'error' })
  } finally {
    loadingKey.value = null
    selectedModule.value = null
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0 bg-transparent">
    <!-- Header -->
    <div
      class="sticky top-0 z-20 py-6 px-4 sm:px-8 bg-white/5 dark:bg-gray-900/5 backdrop-blur-xl border-b border-gray-200/50 dark:border-gray-800/50 flex items-center gap-3">
      <UButton :to="localePath('/root')" variant="ghost" icon="i-lucide-arrow-left" color="neutral" />
      <div class="flex flex-col">
        <h1 class="text-xl font-bold tracking-tight uppercase italic text-warning-500">
          {{ t('root.recalc.title') }}
        </h1>
        <p class="text-xs text-gray-500 font-medium">
          {{ t('root.recalc.description') }}
        </p>
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div v-for="mod in modules" :key="mod.key"
          class="group p-6 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl flex flex-col gap-4 hover:border-warning-500/30 transition-all duration-300 relative overflow-hidden">
          <div class="flex items-start justify-between">
            <div
              class="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-gray-400 group-hover:bg-warning-500/10 group-hover:text-warning-500 transition-colors">
              <UIcon :name="mod.icon" class="w-8 h-8" />
            </div>
            <UButton :loading="loadingKey === mod.key" :disabled="!!loadingKey" size="sm" color="warning" variant="soft"
              icon="i-lucide-play" @click="requestRecalc(mod)" />
          </div>
          <div>
            <h3 class="font-bold text-gray-900 dark:text-gray-100">{{ t(mod.label) }}</h3>
            <p class="text-xs text-gray-500 mt-1">
              {{ t('root.recalc.module_desc', { name: t(mod.label) }) }}
            </p>
          </div>

          <!-- Progress Bar if loading -->
          <div v-if="loadingKey === mod.key" class="absolute bottom-0 left-0 right-0">
            <UProgress size="xs" color="warning" animation="carousel" />
          </div>
        </div>
      </div>

      <!-- Instructions Section -->
      <div class="p-6 bg-info-50 dark:bg-info-950/20 border border-info-200/50 dark:border-info-800/50 rounded-2xl">
        <div class="flex items-start gap-4 text-info-600 dark:text-info-400">
          <UIcon name="i-lucide-info" class="w-6 h-6 shrink-0 mt-1" />
          <div class="space-y-1 text-sm">
            <h4 class="font-bold uppercase tracking-wider">{{ t('common.information') }}</h4>
            <ul class="list-disc list-inside opacity-80 space-y-1">
              <li>{{ t('root.recalc.hint_1') }}</li>
              <li>{{ t('root.recalc.hint_2') }}</li>
              <li>{{ t('root.recalc.hint_3') }}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <LazyBaseConfirmModal v-if="isConfirmOpen" v-model="isConfirmOpen" :title="t('root.recalc.confirm_recalc')"
      :description="t('root.recalc.confirm_recalc_desc', { name: selectedModule ? t(selectedModule.label) : '' })"
      :confirm-label="t('confirm.title')" :cancelLabel="t('common.cancel')" color="warning" @confirm="handleRecalc" />
  </div>
</template>
