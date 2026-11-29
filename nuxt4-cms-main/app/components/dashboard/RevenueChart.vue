<script setup lang="ts">
import { VisXYContainer, VisLine, VisAxis, VisTooltip, VisCrosshair, VisScatter, VisArea } from '@unovis/vue'
import { Line, Scatter } from '@unovis/ts'

const props = defineProps<{
  data: any[]
}>()

const { t, d } = useI18n()
const colorMode = useColorMode()
const { formatCurrency } = useCurrency()
const isDark = computed(() => colorMode.value === 'dark')

const lineColor = computed(() => isDark.value ? '#60a5fa' : '#2563eb')
const scatterStrokeColor = computed(() => isDark.value ? '#111827' : '#ffffff')
const gridColor = computed(() => isDark.value ? 'rgba(255, 255, 255, 0.01)' : 'rgba(0, 0, 0, 0.05)')
const tickColor = computed(() => isDark.value ? '#9ca3af' : '#4b5563')

// Chart Configuration
const x = (d: any) => d?.date ? new Date(d.date).getTime() : 0
const yRevenue = (d: any) => d?.revenue ?? 0
const yOrders = (d: any) => d?.orders ?? 0

const tickFormat = (date: number) => {
  const dt = new Date(date)
  if (isNaN(dt.getTime())) return ''
  return d(dt, { month: 'short', day: 'numeric' })
}
const tooltipTemplate = (data: any) => {
  if (!data || !data.date) return ''
  const dt = new Date(data.date)
  if (isNaN(dt.getTime())) return ''
  return `
    <div class="p-2 text-sm bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-lg shadow-xl min-w-[150px]">
      <div class="font-bold mb-1 border-b pb-1 mb-1 text-gray-900 dark:text-white">${d(dt, { year: 'numeric', month: 'short', day: 'numeric' })}</div>
      <div class="flex justify-between items-center gap-4">
        <span class="text-gray-500">${t('common.revenue')}</span>
        <span class="font-bold text-primary-500">${formatCurrency(data.revenue || 0)}</span>
      </div>
      <div class="flex justify-between items-center gap-4">
        <span class="text-gray-500">${t('route.orders')}</span>
        <span class="font-bold text-green-500">${data.orders || 0}</span>
      </div>
    </div>
  `
}

const tooltipTriggers = {
  [Line.selectors.line]: tooltipTemplate,
  [Scatter.selectors.point]: tooltipTemplate
}
</script>

<template>
  <UCard class="h-full flex flex-col" :ui="{ body: 'flex-1 flex items-center p-2' }">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex flex-col">
          <h3 class="font-bold text-gray-900 dark:text-white">{{ $t('dashboard.revenue_orders_recent') }}</h3>
          <p class="text-xs text-gray-500 font-normal">{{ $t('dashboard.income_orders_trend') }}</p>
        </div>
      </div>
    </template>
    <div class="h-[250px] w-full flex items-center justify-center overflow-hidden">
      <ClientOnly>
        <VisXYContainer :data="data" :height="250" :margin="{ left: 0, right: 0, top: 10, bottom: 20 }">
          <VisLine :x="x" :y="yRevenue" :color="lineColor" :stroke-width="3" />
          <VisScatter :x="x" :y="yRevenue" :color="lineColor" :size="6" :stroke-width="2"
            :stroke-color="scatterStrokeColor" />
          <VisArea :x="x" :y="yRevenue" :color="lineColor" :opacity="isDark ? 0.2 : 0.1" />

          <VisAxis type="x" :tickFormat="tickFormat" :tick-text-color="tickColor" :grid-line="false"
            :domain-line="false" />
          <VisAxis type="y" :tickFormat="formatCurrency" :tick-text-color="tickColor" :grid-line-color="gridColor"
            :grid-line="true" :domain-line="false" />

          <VisTooltip :triggers="tooltipTriggers" />
          <VisCrosshair :color="lineColor" />
        </VisXYContainer>
      </ClientOnly>
    </div>
  </UCard>
</template>
