<script setup lang="ts">
definePageMeta({ layout: 'customer' })
const route = useRoute()
const id = computed(() => route.params.id as string)
const localePath = useLocalePath()
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center w-full md:w-auto gap-2">
      <UButton :to="localePath('/customer/orders')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('orders.order_details') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            #{{ id.slice(-8).toUpperCase() }}
          </div>
        </div>
      </div>
    </div>
    <!-- Desktop Actions -->
    <div class="hidden md:flex justify-end w-full md:w-auto gap-2">
    </div>
  </div>

  <LazyCustomerOrdersDetails :id="id" />
</template>
