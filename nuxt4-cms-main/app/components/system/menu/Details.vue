<script setup lang="ts">
const props = defineProps<{
  menuId?: string
  item?: any
}>()

const emit = defineEmits(['close', 'edit', 'builder'])
const { t } = useI18n()
const { formatDate } = useDateTime()
const { fetchMenu, loading, currentMenu } = useAdminMenu()
const { getLocalizedValue, contentLocale } = useContentLocale()
const { getOptionTitle } = useSystemData()

const currentItem = ref<any>(props.item || null)

const init = async () => {
  if (props.menuId) {
    const data = await fetchMenu(props.menuId)
    // fetchMenu in useAdminMenu doesn't return data directly, it sets currentMenu in store
  }
}

watch(() => currentMenu.value, (newVal) => {
  if (newVal && props.menuId && newVal._id === props.menuId) {
    currentItem.value = newVal
  }
}, { immediate: true })

onMounted(() => {
  init()
})

watch(() => props.menuId, () => {
  init()
})

const getStatusColor = (active?: boolean) => {
  return active ? 'success' : 'neutral'
}

const tabs = computed(() => [
  { label: t('common.information'), icon: 'i-lucide-info', slot: 'info' },
  { label: t('menu.settings'), icon: 'i-lucide-settings', slot: 'settings' }
])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading -->
    <div v-if="loading.detail && !currentItem" class="p-6 space-y-6">
      <div class="flex gap-6">
        <USkeleton class="w-16 h-16 rounded-2xl" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-8 w-1/2" />
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Data -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header Summary -->
      <div class="p-4 md:p-6 pb-2 shrink-0">
        <div class="flex gap-4 md:gap-6 items-center">
          <div class="relative">
            <div
              class="w-16 h-16 md:w-20 md:h-20 flex items-center justify-center rounded-2xl bg-primary-50 dark:bg-primary-950/30 border border-primary-100 dark:border-primary-900/50 shadow-sm">
              <UIcon name="i-lucide-menu" class="size-8 md:size-10 text-primary-500" />
            </div>
            <div class="absolute -bottom-1 -right-1">
              <UBadge :color="getStatusColor(currentItem.isActive)" size="xs" variant="solid"
                class="rounded-full h-4 w-4 p-0 flex items-center justify-center border-2 border-white dark:border-gray-950" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex flex-col md:flex-row md:items-center gap-x-2 gap-y-1">
              <h3 class="text-lg md:text-xl font-black text-gray-900 dark:text-gray-100 leading-tight truncate px-1">
                {{ getLocalizedValue(currentItem.title) }}
              </h3>
              <UBadge size="xs" variant="soft" color="secondary"
                class="w-fit font-bold uppercase tracking-wider h-5 px-1.5">
                {{ getOptionTitle('menu-position', currentItem.position) }}
              </UBadge>
            </div>
            <div class="flex items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-500 px-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <UIcon name="i-lucide-fingerprint" class="w-4 h-4 text-gray-400" />
                <span class="truncate">/{{ getLocalizedValue(currentItem.slug) || '-' }}</span>
              </div>
            </div>
            <div class="flex gap-2 mt-3">
              <UButton size="xs" color="primary" variant="soft" icon="i-lucide-list-tree" :label="$t('menu.builder')"
                @click="$emit('builder', currentItem)" />
              <UButton size="xs" color="secondary" variant="soft" icon="i-lucide-pencil" :label="$t('common.edit')"
                @click="$emit('edit', currentItem)" />
            </div>
          </div>
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col p-4 md:p-6 pt-2">
        <UTabs :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar pr-1' }">
          <template #info>
            <div class="space-y-6">
              <!-- Stats Grid -->
              <div class="grid grid-cols-2 gap-4">
                <div class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800">
                  <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    {{ $t('menu.items') }}
                  </div>
                  <div class="text-2xl font-black text-primary-500">{{ currentItem.itemsCount || 0 }}</div>
                </div>
                <div class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800">
                  <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    {{ $t('common.status') }}
                  </div>
                  <UBadge :color="getStatusColor(currentItem.isActive)" variant="soft" size="sm"
                    class="font-bold underline">
                    {{ currentItem.isActive ? $t('common.active') : $t('common.inactive') }}
                  </UBadge>
                </div>
              </div>

              <!-- System Info -->
              <div class="space-y-3">
                <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  <UIcon name="i-lucide-clock" class="text-primary-500" />
                  {{ $t('common.timestamps') }}
                </div>
                <div
                  class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                  <div class="flex justify-between text-xs">
                    <span class="text-gray-400 font-bold">{{ $t('common.created_at') }}</span>
                    <span class="text-gray-700 dark:text-gray-300 font-medium">
                      {{ formatDate(currentItem.createdAt) }}
                    </span>
                  </div>
                  <div class="flex justify-between text-xs">
                    <span class="text-gray-400 font-bold">{{ $t('common.updated_at') }}</span>
                    <span class="text-gray-700 dark:text-gray-300 font-medium">
                      {{ formatDate(currentItem.updatedAt) }}
                    </span>
                  </div>
                  <div v-if="currentItem.lastModifiedBy" class="flex justify-between text-xs">
                    <span class="text-gray-400 font-bold">{{ $t('common.modified_by') }}</span>
                    <span class="text-gray-700 dark:text-gray-300 font-medium">
                      @{{ currentItem.lastModifiedBy?.username || '-' }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Meta / Extra -->
              <div v-if="currentItem.items?.length" class="space-y-3">
                <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  <UIcon name="i-lucide-layers" class="text-primary-500" />
                  {{ $t('common.structure_preview') }}
                </div>
                <div
                  class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 max-h-40 overflow-y-auto">
                  <ul class="space-y-1 text-xs">
                    <li v-for="node in currentItem.items.slice(0, 5)" :key="node._id"
                      class="flex items-center gap-2 py-1">
                      <UIcon name="i-lucide-corner-down-right" class="size-3 text-gray-400" />
                      <span class="text-gray-600 dark:text-gray-400 truncate">{{ getLocalizedValue(node.title) }}</span>
                    </li>
                    <li v-if="currentItem.items.length > 5" class="text-[10px] text-gray-400 italic pt-1 pl-5">
                      ... {{ currentItem.items.length - 5 }} {{ $t('common.more_items') }}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </template>

          <template #settings>
            <div class="space-y-6">
              <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                <UIcon name="i-lucide-wrench" class="text-primary-500" />
                {{ $t('menu.builder_settings') }}
              </div>
              <div
                class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-4">
                <div v-for="(val, key) in currentItem.settings" :key="key" class="flex flex-col gap-1">
                  <span class="text-[10px] font-bold text-gray-400 uppercase leading-none">{{ key }}</span>
                  <div class="text-xs font-mono break-all text-gray-600 dark:text-gray-400 rounded-lg p-1">
                    {{ typeof val === 'object' ? JSON.stringify(val) : val }}
                  </div>
                </div>
              </div>
            </div>
          </template>
        </UTabs>
      </div>
    </div>
  </div>
</template>
