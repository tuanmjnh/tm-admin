<script setup lang="ts">
import { DateFormatter, getLocalTimeZone, CalendarDate, today, endOfMonth, endOfYear } from '@internationalized/date'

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
}

interface Props {
  rangesText?: RangesText
  pickDateText?: string
}

const props = withDefaults(defineProps<Props>(), {
  rangesText: () => ({
    last7Days: 'Last 7 days',
    last14Days: 'Last 14 days',
    last30Days: 'Last 30 days',
    last3Months: 'Last 3 months',
    thisQuarter: 'This Quarter',
    lastQuarter: 'Last Quarter',
    thisYear: 'This Year',
    lastYearExact: 'Last Year'
  }),
  pickDateText: undefined,
  size: 'md'
})

const { t, locale } = useI18n()
const { formatDate } = useDateTime()
const selected = defineModel<any>({ required: true })

const ranges = computed(() => [
  { label: props.rangesText.last7Days || t('common.last_7_days'), days: 7 },
  { label: props.rangesText.last30Days || t('common.last_30_days'), days: 30 },
  { label: props.rangesText.thisQuarter || t('common.this_quarter'), type: 'thisQuarter' },
  { label: props.rangesText.lastQuarter || t('common.last_quarter'), type: 'lastQuarter' },
  { label: props.rangesText.thisYear || t('common.this_year'), type: 'thisYear' },
  { label: props.rangesText.lastYearExact || t('common.last_year'), type: 'lastYear' }
])

const toCalendarDate = (date: Date) => {
  return new CalendarDate(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  )
}

const calendarRange = computed({
  get: () => ({
    start: selected.value.start ? toCalendarDate(selected.value.start) : undefined,
    end: selected.value.end ? toCalendarDate(selected.value.end) : undefined
  }),
  set: (newValue: { start: CalendarDate | null, end: CalendarDate | null }) => {
    const start = newValue.start ? newValue.start.toDate(getLocalTimeZone()) : new Date()
    const end = newValue.end ? newValue.end.toDate(getLocalTimeZone()) : new Date()

    start.setHours(0, 0, 0, 0)
    end.setHours(23, 59, 59, 999)

    selected.value = { start, end }
  }
})

const getRangeDates = (type: string | undefined, range: any) => {
  const endDate = today(getLocalTimeZone())
  let startDate = endDate.copy()

  if (type === 'thisQuarter') {
    const startMonth = Math.floor((endDate.month - 1) / 3) * 3 + 1
    const endMonth = startMonth + 2
    const start = new CalendarDate(endDate.year, startMonth, 1)
    const end = endOfMonth(new CalendarDate(endDate.year, endMonth, 1))
    return { start, end }
  }

  if (type === 'lastQuarter') {
    let year = endDate.year
    let startMonth = Math.floor((endDate.month - 1) / 3) * 3 - 2
    if (startMonth < 1) {
      startMonth += 12
      year -= 1
    }
    const start = new CalendarDate(year, startMonth, 1)
    const end = endOfMonth(start.add({ months: 2 }))
    return { start, end }
  }

  if (type === 'thisYear') {
    return { start: new CalendarDate(endDate.year, 1, 1), end: new CalendarDate(endDate.year, 12, 31) }
  }

  if (type === 'lastYear') {
    const start = new CalendarDate(endDate.year - 1, 1, 1)
    return { start, end: new CalendarDate(endDate.year - 1, 12, 31) }
  }

  if (range.days) {
    startDate = startDate.subtract({ days: range.days })
  } else if (range.months) {
    startDate = startDate.subtract({ months: range.months })
  } else if (range.years) {
    startDate = startDate.subtract({ years: range.years })
  }

  return { start: startDate, end: endDate }
}

const isRangeSelected = (range: any) => {
  if (!selected.value.start || !selected.value.end) return false
  const calc = getRangeDates(range.type, range)
  const selectedStart = toCalendarDate(selected.value.start)
  const selectedEnd = toCalendarDate(selected.value.end)
  return selectedStart.compare(calc.start) === 0 && selectedEnd.compare(calc.end) === 0
}

const selectRange = (range: any) => {
  const calc = getRangeDates(range.type, range)
  const start = calc.start.toDate(getLocalTimeZone())
  const end = calc.end.toDate(getLocalTimeZone())

  // Normalize times
  start.setHours(0, 0, 0, 0)
  end.setHours(23, 59, 59, 999)

  selected.value = {
    start,
    end
  }
}
</script>

<template>
  <UPopover :content="{ align: 'start' }" :modal="true">
    <UButton color="neutral" variant="ghost" icon="i-lucide-calendar" trailing-icon="i-lucide-chevron-down"
      class="flex! items-center justify-between data-[state=open]:bg-elevated group px-2.5 text-xs md:text-sm">
      <template #default>
        <span class="">
          <template v-if="selected.start">
            <template v-if="selected.end">
              {{ formatDate(selected.start) }} - {{ formatDate(selected.end) }}
            </template>
            <template v-else>
              {{ formatDate(selected.start) }}
            </template>
          </template>
          <template v-else>
            {{ pickDateText || t('common.pick_date') }}
          </template>
        </span>
      </template>
    </UButton>
    <template #content>
      <div class="flex items-stretch sm:divide-x divide-default">
        <div class="hidden sm:flex flex-col justify-center min-w-32 bg-muted/20">
          <UButton v-for="(range, index) in ranges" :key="index" :label="range.label" color="neutral" variant="ghost"
            class="rounded-none px-4 py-2 justify-start font-normal"
            :class="[isRangeSelected(range) ? 'bg-elevated text-primary font-medium' : 'hover:bg-elevated/50']" truncate
            @click="selectRange(range)" />
        </div>
        <UCalendar v-model="calendarRange" class="p-3" :number-of-months="2" :locale="locale" range />
      </div>
    </template>
  </UPopover>
</template>
