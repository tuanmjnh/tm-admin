<script setup lang="ts">
import { useTimeAgo, useInfiniteScroll } from '@vueuse/core'
const props = defineProps<{
  modelValue: boolean
  url: string
}>()
const emit = defineEmits(['update:modelValue', 'close'])
const toast = useToast()
const el = ref<HTMLElement | null>(null)
const historyItems = ref<any[]>([])
const cursor = ref<string | null>(null)
const canLoadMore = ref(true)
const loading = ref(false)
const error = ref<string | null>(null)
const isForbidden = ref(false)
const getActionColor = (action: string) => {
  switch (action) {
    case 'create': return 'success'
    case 'update': return 'info'
    case 'delete': return 'error'
    case 'change_password': return 'warning'
    case 'reset_password': return 'warning'
    case 'lock_user': return 'error'
    case 'unlock_user': return 'success'
    case 'confirm': return 'success'
    case 'ship': return 'info'
    case 'cancel': return 'error'
    case 'return': return 'warning'
    case 'update_items': return 'info'
    default: return 'neutral'
  }
}
const loadMore = async () => {
  if (loading.value || !canLoadMore.value || !props.url || isForbidden.value) return
  loading.value = true
  error.value = null
  try {
    const res: any = await $api(props.url, { params: { cursor: cursor.value, limit: 12 } })
    if (res.success && res.data.length > 0) {
      historyItems.value.push(...res.data)
      cursor.value = res.nextCursor || null
      if (!res.nextCursor) canLoadMore.value = false
    } else {
      canLoadMore.value = false
    }
  } catch (e: any) {
    // console.error('Failed to load history:', e)
    if (e.statusCode === 403) {
      isForbidden.value = true
      canLoadMore.value = false
    } else {
      // error.value = err.message || 'Failed to load'
      // Stop infinite load on error to prevent loops, user can retry manually
      toast.add({ title: $t('error.fetching_data'), description: $t(e.statusMessage, e.statusMessage), color: 'error' })
      canLoadMore.value = false
    }
  } finally {
    loading.value = false
  }
}
useInfiniteScroll(el, loadMore, { distance: 20 })
const refetch = () => {
  historyItems.value = []
  cursor.value = null
  canLoadMore.value = true
  isForbidden.value = false
  error.value = null
  loadMore()
}
// Reset on open
watch(() => props.modelValue, (val) => {
  if (val) {
    refetch()
  }
})
</script>

<template>
  <LazyBaseResponsiveModal :open="modelValue" :title="$t('common.editing_log', 'Editing Log')"
    @update:open="(val: boolean) => emit('update:modelValue', val)" @close="emit('close')">
    <template #body>
      <div ref="el" class="max-h-[86vh] sm:max-h-[60vh] overflow-y-auto p-1 space-y-2">
        <div v-if="isForbidden" class="flex flex-col items-center justify-center p-8 text-center gap-2">
          <UIcon name="i-lucide-shield-alert" class="w-10 h-10 text-error-500" />
          <p class="text-sm font-medium text-gray-900 dark:text-white">
            {{ $t('error.access_denied', 'Access Denied') }}
          </p>
          <p class="text-xs text-gray-500">
            {{ $t('error.no_permission_history', 'You do not have permission to view editing log.') }}
          </p>
        </div>
        <div v-else-if="error" class="flex flex-col items-center justify-center p-8 text-center gap-2">
          <UIcon name="i-lucide-alert-circle" class="w-10 h-10 text-warning-500" />
          <p class="text-sm text-gray-500">{{ error }}</p>
          <UButton size="xs" color="neutral" variant="outline" @click="refetch">{{ $t('common.retry') }}</UButton>
        </div>
        <template v-else-if="historyItems.length > 0">
          <UCard v-for="(item, index) in historyItems" :key="index" :ui="{ body: 'p-3 sm:p-3' }">
            <div class="flex flex-col gap-3">
              <div class="flex items-start justify-between gap-3">
                <!-- User Info -->
                <div class="flex items-center gap-2">
                  <UAvatar :src="item.by?.profile?.avatar ? getImage(item.by?.profile?.avatar) : ''"
                    :alt="item.by?.profile?.fullName || item.by?.name" size="xs" />
                  <div class="flex flex-col">
                    <span class="text-sm font-medium line-clamp-1">
                      {{ item.by?.profile?.fullName || item.by?.name || 'Unknown' }}
                      <span v-if="item.by?.username" class="text-xs text-gray-500 font-normal ml-1">
                        (@{{ item.by?.username }})
                      </span>
                    </span>
                    <div class="flex items-center gap-1">
                      <UIcon name="i-lucide-map-pin" class="w-3 h-3 text-primary" />
                      <span class="text-xs text-gray-500 font-mono">
                        {{ item.ip || '-' }}
                      </span>
                    </div>
                  </div>
                </div>
                <!-- Action & Time -->
                <div class="flex flex-col items-end gap-1">
                  <UBadge :color="getActionColor(item.action)" variant="subtle" size="sm" class="capitalize">
                    {{ $t(`history.${item.action}`) }}
                  </UBadge>
                  <span class="text-xs text-gray-500">{{ useTimeAgo(item.at).value }}</span>
                </div>
              </div>

              <!-- Changes Details -->
              <div v-if="item.changes" class="text-[11px] border-t border-gray-100 dark:border-gray-800 pt-2 space-y-2">
                <div v-for="(change, key) in item.changes" :key="key" class="space-y-1">
                  <div class="font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider opacity-70">
                    {{ $t(`fields.${key}`) }}
                  </div>

                  <!-- Standard From/To Pattern -->
                  <div v-if="change && typeof change === 'object' && 'from' in change && 'to' in change">
                    <div v-if="key === 'items'" class="space-y-1">
                      <div class="grid grid-cols-2 gap-2 text-[10px]">
                        <div
                          class="bg-red-50 dark:bg-red-950/20 p-1.5 rounded-lg border border-red-100 dark:border-red-900/30">
                          <div class="font-bold text-red-600 dark:text-red-400 mb-1 flex items-center gap-1">
                            <UIcon name="i-lucide-minus-circle" />
                            {{ $t('common.old') }}
                          </div>
                          <div v-for="i in (change.from as any[])" :key="i.itemId" class="truncate opacity-80">
                            {{ i.quantity }}x {{ i.itemName || i.sku }}
                          </div>
                        </div>
                        <div
                          class="bg-green-50 dark:bg-green-950/20 p-1.5 rounded-lg border border-green-100 dark:border-green-900/30">
                          <div class="font-bold text-green-600 dark:text-green-400 mb-1 flex items-center gap-1">
                            <UIcon name="i-lucide-plus-circle" />
                            {{ $t('common.new') }}
                          </div>
                          <div v-for="i in (change.to as any[])" :key="i.itemId" class="truncate font-medium">
                            {{ i.quantity }}x {{ i.itemName || i.sku }}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div v-else class="flex items-center gap-2 flex-wrap">
                      <span
                        class="bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-gray-500 line-through decoration-1">
                        {{ typeof change.from === 'object' ? JSON.stringify(change.from) : (change.from || '-') }}
                      </span>
                      <UIcon name="i-lucide-move-right" class="w-3 h-3 text-gray-400" />
                      <span
                        class="bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 px-1.5 py-0.5 rounded font-medium">
                        {{ typeof change.to === 'object' ? JSON.stringify(change.to) : (change.to || '-') }}
                      </span>
                    </div>
                  </div>

                  <!-- Custom Array/Object Rendering -->
                  <div v-else
                    class="bg-gray-50 dark:bg-gray-800/50 p-2 rounded-lg border border-gray-100 dark:border-gray-800">
                    <pre
                      class="whitespace-pre-wrap break-all opacity-80">{{ typeof change === 'object' ? JSON.stringify(change, null, 2) : change }}</pre>
                  </div>
                </div>
              </div>
            </div>
          </UCard>
        </template>
        <div v-if="loading" class="space-y-2">
          <UCard v-for="i in (historyItems.length ? 2 : 5)" :key="i" :ui="{ body: 'p-3 sm:p-3' }">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-2">
                <USkeleton class="h-6 w-6 rounded-full" />
                <div class="flex flex-col gap-1">
                  <USkeleton class="h-4 w-32" />
                  <USkeleton class="h-3 w-20" />
                </div>
              </div>
              <div class="flex flex-col items-end gap-1">
                <USkeleton class="h-5 w-16" />
                <USkeleton class="h-3 w-12" />
              </div>
            </div>
          </UCard>
        </div>
        <div v-if="!loading && !isForbidden && !error && historyItems.length === 0"
          class="p-8 flex flex-col items-center justify-center gap-3 text-center text-gray-500">
          <UIcon name="i-lucide-history" class="w-8 h-8 text-gray-300" />
          <div class="text-sm">{{ $t('common.no_data', 'No history data') }}</div>
          <UButton icon="i-lucide-refresh-cw" variant="soft" color="neutral" size="md" @click="refetch">
            {{ $t('common.refresh', 'Refresh') }}
          </UButton>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveModal>
</template>
