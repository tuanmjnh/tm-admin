<script setup lang="ts">
defineProps<{ customers: any[] }>()
const localePath = useLocalePath()
const { formatDate } = useDateTime()
</script>

<template>
  <UCard :ui="{
    root: 'h-full flex flex-col',
    body: 'flex-1 min-h-0'
  }">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex flex-col">
          <h3 class="font-bold tracking-tight text-gray-900 dark:text-white">{{ $t('customers.new') }}</h3>
          <p class="text-xs text-gray-500 font-normal">{{ $t('customers.new_desc') }}</p>
        </div>
        <UButton :to="localePath('/commerce/customers')" variant="link" :padded="false">
          {{ $t('common.view') }}
        </UButton>
      </div>
    </template>
    <LazyGridList :items="customers" viewMode="grid" gridCols="grid-cols-1"
      :ui-scroll-area="{ root: 'h-[440px] -mx-4 px-4', viewport: 'p-1' }" :columns="[
        { key: 'profile.fullName', label: $t('common.name') },
        { key: 'email', label: $t('common.email') },
        { key: 'createdAt', label: $t('common.date') }
      ]" class="w-full">
      <!-- Mobile Content (Grid View) -->
      <template #mobile-content="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="getImage(item?.profile?.avatar)" :alt="item?.profile?.fullName" size="sm" />
          <div class="min-w-0 flex-1 flex-col">
            <div class="flex items-center justify-between gap-1">
              <span class="text-sm font-medium truncate">{{ item?.profile?.fullName }}</span>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-xs text-gray-400 truncate">{{ item?.email }}</span>
            </div>
            <div class="flex items-center gap-1">
              <span class="text-[9px] md:text-[10px] text-gray-500 truncate flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="w-2.5 h-2.5 opacity-50" />
                {{ formatDate(item.createdAt) }}
              </span>
            </div>
          </div>
          <!-- <div class="text-xs text-gray-400 whitespace-nowrap">
            {{ formatDate(item.createdAt) }}
          </div> -->
        </div>
      </template>
      <template #empty>
        <div class="text-center text-gray-400 py-4">{{ $t('common.no_data') }}</div>
      </template>
    </LazyGridList>
  </UCard>
</template>
