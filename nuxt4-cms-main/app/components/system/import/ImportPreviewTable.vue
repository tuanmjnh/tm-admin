<script setup lang="ts">
import type { ImportColumn } from '~/composables/system/useAdminImport'

const props = defineProps<{
  data: any[]
  columns: ImportColumn[]
  priceTypes?: any[]
  isLoading?: boolean
}>()

const { contentLocale, contentLocales } = useContentLocale()
const { t } = useI18n()

const tableColumns = computed(() => {
  return props.columns.map(col => ({
    accessorKey: col.accessorKey,
    header: col.header,
    meta: {
      class: {
        th: col.accessorKey === 'no' ? 'w-16 text-center' : 'min-w-[160px]',
        td: col.accessorKey === 'no' ? 'w-16 text-center font-mono opacity-80' : 'min-w-[160px]'
      }
    }
  }))
})

const getRowStatus = (row: any) => {
  if (row._hasError) return 'error'
  if (row._hasWarning) return 'warning'
  return 'neutral'
}

// Category/post rows have no sku/code, so fall back to the row index to keep the
// table row ids unique (required by UTable for selection/expansion).
const getRowId = (row: any) => String(row.sku || row.code || row._id || row._rowIndex || row.no || '')

const getPriceLabel = (key: string) => {
  if (!props.priceTypes?.length) return key
  const type = props.priceTypes.find(t => t.code === key)
  if (!type) return key
  return type.title?.[contentLocale.value] || type.title?.['vi'] || key
}
</script>

<template>
  <div v-if="data.length > 0" class="flex-1 min-h-0 flex flex-col">
    <UTable :data="data" :columns="tableColumns" sticky :virtualize="{ estimateSize: 48 }" class="flex-1"
      :get-row-id="getRowId" :ui="{
        root: 'overflow-x-auto custom-scrollbar',
        thead: 'bg-gray-50/80 dark:bg-gray-800/50 backdrop-blur sticky top-0 z-20',
        th: 'px-4 py-2.5 text-gray-500 font-medium border-b border-gray-200 dark:border-gray-800',
        td: 'px-4 py-2 border-b border-gray-100 dark:border-gray-800'
      }" :meta="{
        class: {
          tr: (row) => {
            const base = 'group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors'
            const status = row.original._hasError ? 'bg-error-50/30' : row.original._hasWarning ? 'bg-warning-50/30' : ''
            return `${base} ${status}`
          }
        }
      }">
      <!-- Dynamic Cells -->
      <template v-for="(col, idx) in columns" :key="col.accessorKey" #[`${col.accessorKey}-cell`]="{ row }">
        <div class="flex items-center gap-2">
          <!-- Expand toggle for first column if has variants -->
          <UButton v-if="idx === 0 && row.original.variants?.length" size="xs" variant="soft" color="neutral"
            :icon="row.getIsExpanded() ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="p-0.5"
            @click="row.toggleExpanded()" />

          <!-- Error Icon -->
          <UIcon v-if="idx === 0 && row.original._hasError" name="i-lucide-alert-circle"
            class="w-4 h-4 text-error-500" />

          <!-- Cell Content types -->
          <template v-if="col.accessorKey === 'no'">
            <span class="text-xs font-mono opacity-60 w-full text-center">
              {{ row.original[col.accessorKey] }}
            </span>
          </template>
          <template v-else-if="col.type === 'localized'">
            <div class="flex items-center gap-1 w-full group/loc">
              <UInput v-model="row.original[col.accessorKey][contentLocale]" variant="none" class="flex-1 p-0"
                size="sm" />
              <UPopover v-if="contentLocales.length > 1" :content="{ side: 'top', align: 'end' }">
                <UButton color="neutral" variant="ghost" icon="i-lucide-languages" size="xs"
                  class="p-0.5 opacity-0 group-hover/loc:opacity-100 transition-opacity" />
                <template #content>
                  <div class="p-3 space-y-3 min-w-64">
                    <div v-for="l in contentLocales" :key="l.code" class="space-y-1">
                      <div class="text-[10px] font-bold opacity-40 uppercase tracking-widest">{{ l.label }}</div>
                      <UInput v-model="row.original[col.accessorKey][l.code]" size="sm" variant="soft" />
                    </div>
                  </div>
                </template>
              </UPopover>
            </div>
          </template>
          <template v-else-if="col.type === 'number'">
            <UInput v-model="row.original[col.accessorKey]" type="number" variant="none" class="p-0 font-mono"
              size="sm" />
          </template>
          <template v-else-if="col.type === 'select'">
            <USelect v-model="row.original[col.accessorKey]" :items="['draft', 'published', 'active', 'inactive']"
              size="xs" variant="soft" />
          </template>
          <template v-else-if="col.type === 'badge'">
            <div class="flex flex-wrap gap-1">
              <template v-if="Array.isArray(row.original[col.accessorKey])">
                <UBadge v-for="(val, vIdx) in row.original[col.accessorKey]" :key="vIdx" color="neutral" variant="soft"
                  size="xs" class="capitalize">
                  {{ typeof val === 'object' ? (val.title || val.name || val.slug || (val.k && val.v !== undefined ?
                    `${getPriceLabel(val.k)}: ${val.v}` : JSON.stringify(val))) : val }}
                </UBadge>
              </template>
              <template v-else-if="row.original[col.accessorKey]">
                <UBadge :color="row.original[col.accessorKey] === 'variable' ? 'secondary' : 'neutral'" variant="soft"
                  class="capitalize">
                  {{ row.original[col.accessorKey] }}
                </UBadge>
              </template>
            </div>
          </template>
          <template v-else>
            <UInput v-model="row.original[col.accessorKey]" variant="none" class="p-0" size="sm" />
          </template>
        </div>
      </template>

      <!-- Variants Section -->
      <template #expanded="{ row }">
        <div class="bg-gray-50/50 dark:bg-gray-900/30 -mx-4 px-4 py-2 border-y border-gray-100 dark:border-gray-800">
          <table class="w-full text-xs italic opacity-70">
            <tr v-for="v in row.original.variants" :key="v.sku"
              class="group/v hover:bg-gray-100/50 dark:hover:bg-gray-800/30 transition-colors">
              <td v-for="(col, idx) in columns" :key="`v-${col.accessorKey}`" class="px-4 py-2">
                <div v-if="idx === 0" class="flex items-center gap-2 pl-6">
                  <UIcon name="i-lucide-corner-down-right" class="w-3 h-3" />
                  <span class="font-mono">{{ v.sku }}</span>
                </div>
                <div v-else-if="col.accessorKey === 'title' && v.attributes">
                  <div class="flex flex-wrap gap-1">
                    <UBadge v-for="attr in v.attributes" :key="attr.k" color="neutral" variant="outline" size="xs">
                      {{ attr.k }}: {{ attr.v }}
                    </UBadge>
                  </div>
                </div>
                <div v-else-if="col.type === 'number'">
                  {{ v[col.accessorKey] }}
                </div>
                <div v-else>
                  {{ v[col.accessorKey] ?? '' }}
                </div>
              </td>
            </tr>
          </table>
        </div>
      </template>
    </UTable>
  </div>
</template>
