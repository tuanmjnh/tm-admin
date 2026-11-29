<script setup lang="ts">
import { useAdminAttendance } from '~/composables/hr/useAdminAttendance'
const { formatDate } = useDateTime()
const { attendances, loading, fetchAttendances } = useAdminAttendance()

const filter = reactive({
  date: new Date().toISOString().split('T')[0],
  status: null,
  q: ''
})

const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])

onMounted(() => {
  fetchAttendances(filter)
})

const columns = [
  { key: 'userId', label: $t('common.staff'), class: 'min-w-[200px]' },
  { key: 'checkIn', label: $t('hr.check_in'), class: 'w-32' },
  { key: 'checkOut', label: $t('hr.check_out'), class: 'w-32' },
  { key: 'status', label: $t('common.status'), class: 'w-32' },
  { key: 'warehouseId', label: $t('warehouses.title'), class: 'w-40' }
]

const formatTime = (ts?: number) => {
  if (!ts) return '-'
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md">
    <div class="flex items-center gap-2">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('hr.attendance_management') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('hr.attendance_management_desc') }}
          </div>
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <UInput v-model="filter.date" type="date" size="sm" @change="fetchAttendances" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="filter.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="filter.q = ''" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.status" :items="[]" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="attendances" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-hr-attendance-list-view-mode"
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
      <!-- Custom Slots -->
      <template #userId="{ item }">
        <div class="flex flex-col min-w-0">
          <span class="text-sm font-bold truncate">
            {{ item.userId?.profile?.fullName || item.userId?.username }}
          </span>
          <span class="text-[10px] text-gray-500 truncate">
            {{ item.userId?.email || item.userId?.username }}
          </span>
        </div>
      </template>

      <template #checkIn="{ item }">
        <span class="font-mono text-xs">{{ formatTime(item.checkIn) }}</span>
      </template>

      <template #checkOut="{ item }">
        <span class="font-mono text-xs">{{ formatTime(item.checkOut) }}</span>
      </template>

      <template #status="{ item }">
        <UBadge :color="item.status === 'present' ? 'success' : (item.status === 'late' ? 'warning' : 'error')"
          variant="soft" size="sm">
          {{ $t(`hr.attendance_status.${item.status}`) }}
        </UBadge>
      </template>

      <template #warehouseId="{ item }">
        <span class="text-xs text-gray-500">{{ item.warehouseId?.title || '-' }}</span>
      </template>

      <!-- Grid Item (Desktop Card) -->
      <template #item="{ item }">
        <div
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full">
          <div class="flex items-start justify-between mb-4">
            <div class="flex flex-col min-w-0">
              <h3 class="text-sm font-bold text-gray-900 dark:text-white truncate">
                {{ item.userId?.profile?.fullName || item.userId?.username }}
              </h3>
              <span class="text-[10px] font-mono text-gray-500 truncate">
                {{ item.warehouseId?.title || '-' }}
              </span>
            </div>
            <UBadge :color="item.status === 'present' ? 'success' : (item.status === 'late' ? 'warning' : 'error')"
              variant="soft" size="xs">
              {{ $t(`hr.attendance_status.${item.status}`) }}
            </UBadge>
          </div>

          <div class="flex-1 space-y-3">
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('hr.check_in') }}</span>
              <span class="font-mono">{{ formatTime(item.checkIn) }}</span>
            </div>
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('hr.check_out') }}</span>
              <span class="font-mono">{{ formatTime(item.checkOut) }}</span>
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <div class="flex items-start justify-between">
            <div class="flex flex-col min-w-0">
              <span class="text-sm font-bold text-primary truncate">
                {{ item.userId?.profile?.fullName || item.userId?.username }}
              </span>
              <span class="text-xs text-gray-500 truncate">
                {{ item.warehouseId?.title || '-' }}
              </span>
            </div>
            <UBadge :color="item.status === 'present' ? 'success' : (item.status === 'late' ? 'warning' : 'error')"
              variant="soft" size="sm">
              {{ $t(`hr.attendance_status.${item.status}`) }}
            </UBadge>
          </div>

          <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('hr.check_in') }}</span>
              <span class="text-sm font-medium font-mono">{{ formatTime(item.checkIn) }}</span>
            </div>
            <div class="flex items-end flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('hr.check_out') }}</span>
              <span class="text-sm font-medium font-mono">{{ formatTime(item.checkOut) }}</span>
            </div>
          </div>
        </div>
      </template>

      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span>{{ attendances.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.scroll_load') }}</span>
      </div>
      <div v-else
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs text-nowrap">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>
  </div>
</template>
