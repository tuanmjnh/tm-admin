<script setup lang="ts">
import { CalendarDate } from '@internationalized/date'
const props = defineProps<{
  modelValue?: number | string | null
  loading?: boolean
  minValue?: number | string | null
  maxValue?: number | string | null
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value?: number | null): void
}>()

const { locale } = useI18n()
const { toDate, dateSettings } = useDateTime()

const toCalendarDate = (val?: number | string | null) => {
  const d = toDate(val)
  if (!d) return undefined
  return new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate())
}

const inputDateRef = useTemplateRef('inputDateRef')
const dateValue = computed({
  get: () => toCalendarDate(props.modelValue),
  set: (v: CalendarDate | null | undefined) => {
    if (v) {
      emit('update:modelValue', new Date(v.year, v.month - 1, v.day).getTime())
    } else {
      emit('update:modelValue', null)
    }
  }
})

const minCalendarDate = computed(() => toCalendarDate(props.minValue))
const maxCalendarDate = computed(() => toCalendarDate(props.maxValue))
</script>

<template>
  <UInputDate ref="inputDateRef" v-model="dateValue" class="w-full" :loading="loading" :min-value="minCalendarDate"
    :max-value="maxCalendarDate" :format="dateSettings.date_format" :locale="locale">
    <template #trailing>
      <UPopover :reference="inputDateRef?.inputsRef?.[3]?.$el">
        <UButton color="neutral" variant="link" size="sm" icon="i-lucide-calendar"
          :aria-label="$t('common.select_date')" class="px-0" />
        <template #content>
          <UCalendar v-model="dateValue" class="p-2" :min-value="minCalendarDate" :max-value="maxCalendarDate"
            :locale="locale" />
        </template>
      </UPopover>
    </template>
  </UInputDate>
</template>
