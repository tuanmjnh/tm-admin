<script setup lang="ts">
const localePath = useLocalePath()
const { createItem, getInitialFormData, loading, generateSku } = useAdminItem()
const form = ref<any>(getInitialFormData())

onMounted(() => {
  if (!form.value.sku) {
    form.value.sku = generateSku()
  }
})

const formBase = ref()

const handleSubmit = async () => {
  const success = await createItem(form.value)
  if (success) navigateTo(localePath('/products/items'))
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <UButton icon="i-lucide-arrow-left" variant="ghost" color="neutral"
          @click="navigateTo(localePath('/products/items'))" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('products.create') }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex items-center gap-2">
        <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
          @click="formBase?.openSidebar()" class="lg:hidden" />
        <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.add_new')" :loading="loading.action"
          @click="formBase?.submit()" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto lg:overflow-hidden lg:flex lg:flex-col lg:min-h-0 p-3 sm:p-5 pb-16">
      <LazyProductsItemsFormBase ref="formBase" v-model="form" :loading="loading.action" @submit="handleSubmit"
        @cancel="navigateTo(localePath('/products/items'))" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
        @click="formBase?.openSidebar()" class="flex-1 justify-center" />
      <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.add_new')" class="flex-1 justify-center"
        :loading="loading.action" @click="formBase?.submit()" />
    </div>
  </div>
</template>
