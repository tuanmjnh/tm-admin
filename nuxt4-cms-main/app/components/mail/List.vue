<script setup lang="ts">
import { useVModel } from '@vueuse/core'

const props = defineProps<{
  items: any[]
  loading?: boolean
  selected?: any[]
}>()

const emit = defineEmits<{
  (e: 'update:selected', value: any[]): void
  (e: 'click', item: any): void
  (e: 'reply', item: any): void
  (e: 'delete', item: any): void
  (e: 'load-more'): void
}>()

const selectedItems = useVModel(props, 'selected', emit, { passive: true, defaultValue: [] }) as Ref<any[]>

const { t } = useI18n()

const columns = [
  { key: 'from', label: t('mail.from'), class: 'lg:w-[250px]', sortable: true },
  { key: 'subject', label: t('common.subject'), class: 'flex-1 font-medium', sortable: true },
  { key: 'date', label: t('common.date'), class: 'lg:w-[150px] text-right', sortable: true }
]

const actionOptions = (item: any) => [
  [
    { label: t('common.view_details'), icon: 'i-lucide-eye', onSelect: () => emit('click', item) },
    { label: t('mail.reply'), icon: 'i-lucide-reply', onSelect: () => emit('reply', item) }
  ],
  [
    { label: t('common.delete'), icon: 'i-lucide-trash', color: 'error', onSelect: () => emit('delete', item) }
  ]
]

const { formatDateTime } = useDateTime()
</script>

<template>
  <LazyGridList :items="items" :columns="columns" :loading="loading" v-model:selected="selectedItems"
    @update:selected="emit('update:selected', $event)" @click="emit('click', $event)" @load-more="emit('load-more')"
    :action-options="actionOptions" item-key="id" selectable>
    <!-- Custom Rendering for 'from' -->
    <template #from="{ item }">
      <div class="flex items-center gap-2 overflow-hidden">
        <UBadge v-if="item.isRead === false" color="primary" variant="subtle" size="xs"
          class="rounded-full w-2 h-2 p-0 shrink-0" />
        <div class="truncate text-sm" :class="{ 'font-bold text-gray-900 dark:text-white': !item.isRead }">
          {{ item.from.split('<')[0].trim() || item.from }}
        </div>
      </div>
    </template>

    <!-- Custom Rendering for 'subject' -->
    <template #subject="{ item }">
      <div class="flex flex-col min-w-0">
        <div class="truncate text-sm" :class="{ 'font-bold text-gray-900 dark:text-white': !item.isRead }">
          {{ item.subject }}
        </div>
        <div class="truncate text-xs text-gray-500 dark:text-gray-400">
          {{ item.snippet }}
        </div>
      </div>
    </template>

    <!-- Custom Rendering for 'date' -->
    <template #date="{ item }">
      <div class="text-xs text-gray-500 whitespace-nowrap">
        {{ formatDateTime(item.date) }}
      </div>
    </template>

    <!-- Mobile View -->
    <template #mobile-content="{ item }">
      <div class="flex gap-3">
        <div class="shrink-0 pt-1">
          <UBadge v-if="item.isRead === false" color="primary" variant="solid" size="sm"
            class="rounded-full w-2.5 h-2.5 p-0" />
          <div v-else class="w-2.5 h-2.5" />
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex justify-between items-start mb-0.5">
            <span class="truncate text-xs font-semibold text-gray-900 dark:text-white">
              {{ item.from.split('<')[0].trim() || item.from }} </span>
                <span class="text-[10px] text-gray-400 shrink-0 ml-2">
                  {{ formatDateTime(item.date) }}
                </span>
          </div>
          <div class="truncate text-sm mb-0.5 font-medium" :class="{ 'text-primary-500': !item.isRead }">
            {{ item.subject }}
          </div>
          <div class="line-clamp-2 text-xs text-gray-500 leading-relaxed">
            {{ item.snippet }}
          </div>
        </div>
      </div>
    </template>
  </LazyGridList>
</template>
