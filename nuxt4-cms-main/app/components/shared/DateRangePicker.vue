<script setup lang="ts">
import {
  subDays,
  subMonths,
  subQuarters,
  subYears,
  startOfQuarter,
  endOfQuarter,
  startOfYear,
  endOfYear,
  isSameDay,
  startOfMonth,
  endOfMonth
} from 'date-fns'

interface RangesText {
  last7Days?: string
  last14Days?: string
  last30Days?: string
  last3Months?: string
  last6Months?: string
  lastYear?: string
  thisQuarter?: string
  lastQuarter?: string
  thisYear?: string
  lastYearExact?: string
  thisMonth?: string
  lastMonth?: string
}

interface Props {
  rangesText?: RangesText
  pickDateText?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  rangesText: () => ({}),
  pickDateText: undefined,
  size: 'md'
})

const { t } = useI18n()
const { formatDate } = useDateTime()

const model = defineModel<any>({ required: true })

const startDate = computed({
  get: () => model.value?.start?.getTime() || null,
  set: (val) => {
    const d = val ? new Date(val) : null
    if (d) d.setHours(0, 0, 0, 0)
    model.value = { ...model.value, start: d }
  }
})

const endDate = computed({
  get: () => model.value?.end?.getTime() || null,
  set: (val) => {
    const d = val ? new Date(val) : null
    if (d) d.setHours(23, 59, 59, 999)
    model.value = { ...model.value, end: d }
  }
})

const rangeOptions = computed(() => ({
  last7Days: props.rangesText.last7Days || t('common.last_7_days'),
  last14Days: props.rangesText.last14Days || t('common.last_14_days'),
  last30Days: props.rangesText.last30Days || t('common.last_30_days'),
  last3Months: props.rangesText.last3Months || t('common.last_3_months'),
  lastMonth: props.rangesText.lastMonth || t('common.last_month'),
  thisMonth: props.rangesText.thisMonth || t('common.this_month'),
  lastQuarter: props.rangesText.lastQuarter || t('common.last_quarter'),
  thisQuarter: props.rangesText.thisQuarter || t('common.this_quarter'),
  lastYearExact: props.rangesText.lastYearExact || t('common.last_year'),
  thisYear: props.rangesText.thisYear || t('common.this_year')

}))

const selectRange = (key: string) => {
  const now = new Date()
  let start = new Date()
  let end = new Date()

  switch (key) {
    case 'last7Days':
      start = subDays(now, 7)
      break
    case 'last14Days':
      start = subDays(now, 14)
      break
    case 'last30Days':
      start = subDays(now, 30)
      break
    case 'last3Months':
      start = subMonths(now, 3)
      break
    case 'thisQuarter':
      start = startOfQuarter(now)
      end = endOfQuarter(now)
      break
    case 'lastQuarter':
      const lastQ = subQuarters(now, 1)
      start = startOfQuarter(lastQ)
      end = endOfQuarter(lastQ)
      break
    case 'thisYear':
      start = startOfYear(now)
      end = endOfYear(now)
      break
    case 'lastYearExact':
      const lastY = subYears(now, 1)
      start = startOfYear(lastY)
      end = endOfYear(lastY)
      break
    case 'thisMonth':
      start = startOfMonth(now)
      end = endOfMonth(now)
      break
    case 'lastMonth':
      const lastM = subMonths(now, 1)
      start = startOfMonth(lastM)
      end = endOfMonth(lastM)
      break
  }

  start.setHours(0, 0, 0, 0)
  end.setHours(23, 59, 59, 999)

  model.value = {
    ...model.value,
    start,
    end,
    label: (rangeOptions.value as any)[key]
  }
}

const activeRange = computed(() => {
  const now = new Date()
  for (const key in rangeOptions.value) {
    let start, end = new Date()
    switch (key) {
      case 'last7Days': start = subDays(now, 7); break
      case 'last14Days': start = subDays(now, 14); break
      case 'last30Days': start = subDays(now, 30); break
      case 'last3Months': start = subMonths(now, 3); break
      case 'thisQuarter': start = startOfQuarter(now); end = endOfQuarter(now); break
      case 'lastQuarter': const lq = subQuarters(now, 1); start = startOfQuarter(lq); end = endOfQuarter(lq); break
      case 'thisYear': start = startOfYear(now); end = endOfYear(now); break
      case 'lastYearExact': const ly = subYears(now, 1); start = startOfYear(ly); end = endOfYear(ly); break
      case 'thisMonth': start = startOfMonth(now); end = endOfMonth(now); break
      case 'lastMonth': const lm = subMonths(now, 1); start = startOfMonth(lm); end = endOfMonth(lm); break
      default: continue
    }

    if (start) start.setHours(0, 0, 0, 0)
    if (end) end.setHours(23, 59, 59, 999)

    if (model.value?.start && model.value?.end) {
      if (isSameDay(model.value.start, start) && isSameDay(model.value.end, end)) {
        return key
      }
    }
  }
  return null
})
</script>

<template>
  <UPopover :content="{ align: 'start' }" :modal="true">
    <UButton color="neutral" variant="outline" icon="i-lucide-calendar" trailing-icon="i-lucide-chevron-down"
      class="flex! items-center justify-between group h-8" :size="size">
      <template #default>
        <span class="truncate font-medium text-gray-700 dark:text-gray-200">
          <template v-if="model.start && model.end">
            {{ formatDate(model.start) }} - {{ formatDate(model.end) }}
          </template>
          <template v-else-if="model.start">
            {{ formatDate(model.start) }} - ...
          </template>
          <template v-else>
            {{ pickDateText || t('common.pick_date') }}
          </template>
        </span>
      </template>
    </UButton>

    <template #content>
      <div
        class="flex flex-col md:flex-row rounded-lg overflow-hidden max-w-[calc(100vw-32px)] md:max-w-none shadow-xl border border-gray-200 dark:border-gray-800">
        <!-- LEFT: QUICK RANGES -->
        <div
          class="shrink-0 bg-gray-50/50 dark:bg-gray-900/90 p-3 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-800 md:w-80 overflow-y-auto max-h-[300px] md:max-h-none">
          <div class="grid grid-cols-2 gap-2">
            <UButton v-for="(label, key) in rangeOptions" :key="key" block :label="label" color="neutral"
              variant="subtle" size="sm" :class="[activeRange === key
                ? 'text-white bg-primary/90'
                : 'bg-white dark:bg-gray-800']" @click="selectRange(key)" />
          </div>
        </div>

        <!-- RIGHT: MAIN AREA (Inputs) -->
        <div class="flex flex-col md:min-w-[280px]">
          <div class="p-4">
            <div class="grid grid-cols-1 gap-4">
              <!-- Start Date Section -->
              <div class="flex flex-col gap-2">
                <div class="flex items-center gap-2 px-1">
                  <UIcon name="i-lucide-calendar-arrow-up" class="w-3.5 h-3.5 text-primary" />
                  <span class="text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                    {{ t('common.from', 'From') }}
                  </span>
                  <span v-if="model.start" class="text-[10px] text-gray-400 font-medium">
                    {{ formatDate(model.start) }}
                  </span>
                </div>
                <div class="border border-default/50 rounded-xl p-2 bg-gray-50/30 dark:bg-gray-900/20">
                  <LazyInputsInputDate v-model="startDate" />
                </div>
              </div>

              <!-- End Date Section -->
              <div class="flex flex-col gap-2">
                <div class="flex items-center gap-2 px-1">
                  <UIcon name="i-lucide-calendar-arrow-down" class="w-3.5 h-3.5 text-primary" />
                  <span class="text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                    {{ t('common.to', 'To') }}
                  </span>
                  <span v-if="model.end" class="text-[10px] text-gray-400 font-medium">
                    {{ formatDate(model.end) }}
                  </span>
                </div>
                <div class="border border-default/50 rounded-xl p-2 bg-gray-50/30 dark:bg-gray-900/20">
                  <LazyInputsInputDate v-model="endDate" />
                </div>
              </div>
            </div>
          </div>

          <!-- FOOTER -->
          <div
            class="px-4 py-3 bg-gray-50/50 dark:bg-gray-900/30 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-4">
            <div class="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <UIcon name="i-lucide-info" class="w-3.5 h-3.5" />
              <span class="text-[10px] italic">{{ t('common.select_date_range', 'Select range') }}</span>
            </div>
            <UButton v-if="model.start || model.end" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost"
              size="xs" class="text-[10px]" :label="t('common.reset')" @click="model = { start: null, end: null }" />
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>

<style scoped>
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}

.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
