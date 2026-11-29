<script setup lang="ts">
import { useAdminPayroll } from '~/composables/hr/useAdminPayroll'
const { currentRights } = usePermission()
const { payrolls, loading, fetchPayrolls, updateStatus } = useAdminPayroll()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()

const filter = reactive({
  month: new Date().getMonth() + 1,
  year: new Date().getFullYear(),
  status: null,
  q: ''
})

const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])

const columns = [
  { key: 'userId', label: $t('common.staff'), class: 'min-w-[200px]' },
  { key: 'month', label: $t('common.time'), class: 'w-32' },
  { key: 'totalWorkDays', label: $t('hr.work_days'), class: 'w-32 text-center' },
  { key: 'calculatedSalary', label: $t('hr.salary'), class: 'w-40 text-right' },
  { key: 'status', label: $t('common.status'), class: 'w-32' }
]

const initData = () => {
  fetchPayrolls(filter)
}

onMounted(() => {
  initData()
})

const monthOptions = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))
const yearOptions = [2024, 2025, 2026].map(y => ({ value: y, label: `${y}` }))

const { t } = useI18n()

const handlePay = async (item: Models.Payroll) => {
  if (confirm(t('hr.confirm_payment'))) {
    await updateStatus(item._id, 'paid')
    initData()
  }
}

const getDropdownItems = (item: any) => {
  const groups: any[][] = []

  const actions: any[] = []
  if (item.status === 'pending') {
    actions.push({
      label: $t('common.paid'),
      icon: 'i-lucide-banknote',
      ui: { itemLeadingIcon: 'text-success' },
      onClick: () => handlePay(item)
    })
  }

  if (actions.length > 0) {
    groups.push(actions)
  }

  return groups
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
            {{ $t('hr.payroll_management') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('hr.payroll_management_desc') }}
          </div>
        </div>
      </div>
    </div>
    <div class="flex gap-2">
      <USelect v-model="filter.month" :items="monthOptions" class="w-24" size="sm" @change="initData" />
      <USelect v-model="filter.year" :items="yearOptions" class="w-28" size="sm" @change="initData" />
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
            <USelect v-model="filter.status" :items="[
              { label: $t('common.all'), value: null },
              { label: $t('common.pending'), value: 'pending' },
              { label: $t('common.paid'), value: 'paid' }
            ]" class="w-full" @change="initData" />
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
    <LazyGridList :items="payrolls" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-hr-payroll-list-view-mode"
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems">
      <!-- Custom Slots -->
      <template #userId="{ item }">
        <div class="flex flex-col min-w-0">
          <span class="text-sm font-bold truncate">
            {{ typeof item.userId === 'object' ? (item.userId?.profile?.fullName || item.userId?.username) : item.userId
            }}
          </span>
          <span class="text-[10px] text-gray-500 truncate">
            {{ typeof item.userId === 'object' ? (item.userId?.email || item.userId?.username) : '' }}
          </span>
        </div>
      </template>

      <template #month="{ item }">
        <span class="text-xs text-gray-500 font-mono">{{ item.month }}/{{ item.year }}</span>
      </template>

      <template #calculatedSalary="{ item }">
        <span class="text-sm font-bold text-primary font-mono">{{ formatCurrency(item.calculatedSalary) }}</span>
      </template>

      <template #status="{ item }">
        <UBadge :color="item.status === 'paid' ? 'success' : 'warning'" variant="soft" size="sm">
          {{ $t(`common.${item.status}`) }}
        </UBadge>
      </template>

      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Grid Item (Desktop Card) -->
      <template #item="{ item }">
        <div
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full">
          <div class="flex items-start justify-between mb-4">
            <div class="flex flex-col min-w-0">
              <h3 class="text-sm font-bold text-gray-900 dark:text-white truncate">
                {{ typeof item.userId === 'object' ? (item.userId?.profile?.fullName || item.userId?.username) :
                  item.userId }}
              </h3>
              <span class="text-[10px] font-mono text-gray-500 truncate">
                {{ item.month }}/{{ item.year }}
              </span>
            </div>
            <UBadge :color="item.status === 'paid' ? 'success' : 'warning'" variant="soft" size="xs">
              {{ $t(`common.${item.status}`) }}
            </UBadge>
          </div>

          <div class="flex-1 space-y-3">
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('hr.salary') }}</span>
              <span class="font-bold text-primary-600 text-base font-mono">{{ formatCurrency(item.calculatedSalary)
                }}</span>
            </div>
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('hr.work_days') }}</span>
              <span class="font-medium">{{ item.totalWorkDays }}</span>
            </div>
          </div>

          <div class="flex items-center justify-end pt-3 border-t border-gray-50 dark:border-gray-800 mt-4">
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <UButton v-if="item.status === 'pending'" icon="i-lucide-banknote" variant="ghost" color="success"
                size="xs" @click.stop="handlePay(item)" />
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
                {{ typeof item.userId === 'object' ? (item.userId?.profile?.fullName || item.userId?.username) :
                  item.userId }}
              </span>
              <span class="text-xs text-gray-500 font-mono">
                {{ item.month }}/{{ item.year }}
              </span>
            </div>
            <UBadge :color="item.status === 'paid' ? 'success' : 'warning'" variant="soft" size="sm">
              {{ $t(`common.${item.status}`) }}
            </UBadge>
          </div>

          <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('hr.salary') }}</span>
              <span class="text-sm font-bold text-primary-600 font-mono">{{ formatCurrency(item.calculatedSalary)
                }}</span>
            </div>
            <div class="flex items-end flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('hr.work_days') }}</span>
              <span class="text-sm font-medium">{{ item.totalWorkDays }}</span>
            </div>
          </div>
        </div>
      </template>

      <template #swipe-actions="{ item, close }">
        <UButton v-if="item.status === 'pending'" color="success" variant="soft" square icon="i-lucide-banknote"
          class="h-full rounded-none" @click="() => { handlePay(item); close() }" />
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
      <span>{{ payrolls.length || 0 }} {{ $t('common.records') }}</span>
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
