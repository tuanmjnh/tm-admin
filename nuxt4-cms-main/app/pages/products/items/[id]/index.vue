<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { fetchItem, item, loading } = useAdminItem()

onMounted(async () => {
  await fetchItem(route.params.id as string)
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 py-3 px-4 sm:px-6 flex items-center justify-between shrink-0 h-16 sm:h-20">
      <div class="flex items-center justify-between gap-2 truncate">
        <UButton icon="i-lucide-arrow-left" variant="ghost" color="neutral"
          @click="navigateTo(localePath('/products/items'))" title="Back" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('products.details') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ item ? getLocalizedValue(item.title) : '' }}
            </div>
          </div>
        </div>
      </div>
      <div class="flex gap-2">
        <UButton v-if="item" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
          :to="localePath(`/products/items/${item._id}/edit`)" class="hidden md:flex" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <div v-if="loading.item && !item" class="space-y-4 p-4">
        <USkeleton class="h-8 w-1/3" />
        <USkeleton class="h-64 w-full" />
      </div>
      <LazyProductsItemsItemDetails v-else-if="item" :item-id="item._id" :item="item" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton v-if="item" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
        :to="localePath(`/products/items/${item._id}/edit`)" class="flex-1 justify-center" />
    </div>
  </div>
</template>
