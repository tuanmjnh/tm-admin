<script setup lang="ts">
const props = defineProps<{
  warehouseId?: string
  item?: Models.Warehouse
}>()

const { t } = useI18n()
const { formatDate } = useDateTime()
const { fetchWarehouse, loading } = useAdminWarehouse()

const currentItem = ref<Models.Warehouse | null>(props.item || null)

const init = async () => {
  if (props.warehouseId) {
    const data = await fetchWarehouse(props.warehouseId)
    if (data) {
      currentItem.value = data
    }
  }
}

onMounted(() => {
  init()
})

watch(() => props.warehouseId, () => {
  init()
})

const tabs = computed(() => [
  { label: t('content.overview'), icon: 'i-lucide-info', slot: 'overview' },
  { label: t('users.contacts'), icon: 'i-lucide-users', slot: 'contacts' }
])

defineEmits(['close'])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading State -->
    <div v-if="loading.item && !currentItem" class="p-6 space-y-6 text-primary">
      <div class="flex gap-6">
        <USkeleton class="w-24 h-24 rounded-2xl" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-6 w-1/3" />
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <div class="grid grid-cols-2 gap-4">
        <USkeleton class="h-32 w-full" />
        <USkeleton class="h-32 w-full" />
      </div>
    </div>

    <!-- Data State -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header -->
      <div class="pb-6 shrink-0">
        <div class="flex items-center gap-4 md:gap-6">
          <div
            class="w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shrink-0 shadow-sm">
            <NuxtImg v-if="currentItem?.avatar" :src="getImage(currentItem?.avatar)" class="w-full h-full object-cover"
              width="96" height="96" />
            <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
              <UIcon name="i-lucide-warehouse" class="w-8 h-8 font-bold text-primary" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <!-- <h2 class="text-xl md:text-2xl font-bold truncate text-primary uppercase italic">
              {{ currentItem.title }}
            </h2> -->
            <div class="flex items-center gap-2 mt-1">
              <UBadge color="info" variant="outline" size="sm" class="font-mono">{{ currentItem.code }}</UBadge>
              <UBadge :color="currentItem.status === 'active' ? 'success' : 'error'" variant="soft" size="sm">
                {{ t(`common.${currentItem.status}`) }}
              </UBadge>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-xs text-gray-500">
              <div v-if="currentItem.phone" class="flex items-center gap-1">
                <UIcon name="i-lucide-phone" class="size-3" />
                <span>{{ currentItem.phone }}</span>
              </div>
              <span>•</span>
              <span>{{ formatDate(currentItem.createdAt) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Content Tabs -->
      <div class="flex-1 min-h-0 flex flex-col">
        <UTabs :items="tabs" class="w-full h-full flex flex-col font-bold"
          :ui="{ list: 'flex-nowrap overflow-x-auto', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar pr-2' }">
          <template #overview>
            <div class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Info Section -->
                <div class="space-y-6">
                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.address') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm">
                      {{ currentItem.address || t('common.no_data') }}
                    </div>
                  </div>

                  <div class="space-y-2">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.description') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 text-sm whitespace-pre-wrap">
                      {{ currentItem.description || t('common.no_data') }}
                    </div>
                  </div>
                </div>

                <!-- Attributes Section -->
                <div class="space-y-6">
                  <div class="space-y-3">
                    <div class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {{ t('common.system_info') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.created_at') }}</span>
                        <span class="font-bold">{{ formatDate(currentItem.createdAt) }}</span>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-gray-400 font-medium">{{ t('common.updated_at') }}</span>
                        <span class="font-bold">{{ formatDate(currentItem.updatedAt) }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template #contacts>
            <div v-if="currentItem.users?.length" class="space-y-4">
              <div v-for="user in currentItem.users" :key="user._id"
                class="flex items-start gap-4 p-4 rounded-xl border border-gray-200 dark:border-gray-800 transition-colors hover:border-primary-500/50">
                <UAvatar :src="getImage(user.profile?.avatar)" :alt="user.profile?.fullName" size="md"
                  class="shrink-0 pt-0.5" />
                <div class="min-w-0 flex-1 space-y-2">
                  <div class="flex items-center justify-between gap-4">
                    <div class="text-sm font-bold truncate text-primary">{{ user.profile?.fullName }}</div>
                    <div
                      class="shrink-0 text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded italic uppercase tracking-wider">
                      {{ user.type }}
                    </div>
                  </div>

                  <div
                    class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 py-1 border-t border-gray-100 dark:border-gray-900 mt-1 pt-2">
                    <div class="flex items-center gap-2 text-xs text-gray-500 font-medium">
                      <UIcon name="i-lucide-user" class="size-3 text-primary/70" />
                      <span class="truncate">@{{ user.username }}</span>
                    </div>
                    <div class="flex items-center gap-2 text-xs text-gray-500 font-medium">
                      <UIcon name="i-lucide-mail" class="size-3 text-primary/70" />
                      <span class="truncate">{{ user.email }}</span>
                    </div>
                    <div v-if="user.profile?.phone" class="flex items-center gap-2 text-xs text-gray-500 font-medium">
                      <UIcon name="i-lucide-phone" class="size-3 text-primary/70" />
                      <span>{{ user.profile.phone }}</span>
                    </div>
                    <div v-if="user.profile?.address"
                      class="flex items-center gap-2 text-xs text-gray-500 font-medium col-span-full">
                      <UIcon name="i-lucide-map-pin" class="size-3 text-primary/70" />
                      <span class="truncate">{{ user.profile.address }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="flex flex-col items-center justify-center py-12 text-gray-400">
              <UIcon name="i-lucide-users" class="w-12 h-12 opacity-20 mb-3" />
              <p class="text-sm italic font-medium">{{ t('common.no_data') }}</p>
            </div>
          </template>
        </UTabs>
      </div>
    </div>
  </div>
</template>
