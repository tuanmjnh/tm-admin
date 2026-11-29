<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { fetchItem, updateItem, getItemFormData, item, loading } = useAdminItem()
const form = ref<any>(getItemFormData(null))

// Initialize form from store item
watch(item, (newVal) => {
  if (newVal) {
    form.value = getItemFormData(newVal)
  }
}, { immediate: true })

onMounted(async () => {
  await fetchItem(route.params.id as string)
})

const formBase = ref()
const showHistory = ref(false)

const handleSubmit = async () => {
  const success = await updateItem(route.params.id as string, form.value)
  if (success) navigateTo(localePath('/products/items'))
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 min-w-0 px-4 sm:px-6">
      <div class="flex items-center gap-2 min-w-0">
        <UButton icon="i-lucide-arrow-left" variant="ghost" color="neutral" class="shrink-0"
          @click="navigateTo(localePath('/products/items'))" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-md md:text-lg font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.edit') }} {{ $t('products.edit').toLowerCase() }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ getLocalizedValue(form.title) }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex items-center gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            :ui="{ label: 'hidden md:block' }" @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('common.details')">
          <UButton icon="i-lucide-eye" variant="soft" color="info" :label="$t('common.details')"
            :to="localePath(`/products/items/${route.params.id}`)" />
        </UTooltip>
        <UTooltip :text="$t('common.update')">
          <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.update')" :loading="loading.action"
            @click="formBase?.submit()" />
        </UTooltip>
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto lg:overflow-hidden lg:flex lg:flex-col lg:min-h-0 p-3 sm:p-5 pb-24 md:pb-8">
      <div v-if="loading.item && !form?._id" class="space-y-4">
        <USkeleton class="h-8 w-1/3" />
        <USkeleton class="h-64 w-full" />
      </div>
      <LazyProductsItemsFormBase v-else ref="formBase" v-model="form" :loading="loading.action" is-edit
        @submit="handleSubmit" @cancel="navigateTo(localePath('/products/items'))" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton icon="i-lucide-eye" variant="soft" color="info" :to="localePath(`/products/items/${route.params.id}`)" />
      <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
        @click="formBase?.openSidebar()" />
      <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.update')" class="flex-1 justify-center"
        :loading="loading.action" @click="formBase?.submit()" />
    </div>
  </div>
  <LazySharedHistoryModal v-if="route.params.id" v-model="showHistory"
    :url="`/api/v1/admin/products/items/${route.params.id}/history`" />
</template>
