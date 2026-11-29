<script setup lang="ts">
const props = defineProps<{
  id: string
}>()

const emit = defineEmits<{
  (e: 'reply'): void
  (e: 'delete'): void
}>()

const { getMailDetail, loading } = useAdminMail()
const { formatDateTime } = useDateTime()

const data = ref<any>(null)
const error = ref<any>(null)

const fetchDetail = async () => {
  error.value = null
  const res = await getMailDetail(props.id)
  if (res) data.value = res
  else error.value = { message: 'Failed to load content' }
}

onMounted(() => {
  fetchDetail()
})

watch(() => props.id, () => {
  fetchDetail()
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Scrollable Detail Body -->
    <UScrollArea class="flex-1 min-h-0">
      <div class="max-w-4xl mx-auto p-6 lg:p-10">
        <div v-if="loading.item" class="space-y-6">
          <USkeleton class="h-10 w-3/4 rounded-lg" />
          <USkeleton class="h-6 w-1/4 rounded-lg" />
          <div class="space-y-3 pt-8 border-t border-gray-100 dark:border-gray-800">
            <USkeleton class="h-4 w-full rounded" />
            <USkeleton class="h-4 w-full rounded" />
            <USkeleton class="h-4 w-4/5 rounded" />
          </div>
        </div>

        <div v-else-if="error"
          class="flex flex-col items-center justify-center py-20 bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 shadow-sm">
          <UIcon name="i-lucide-triangle-alert" class="w-12 h-12 text-error-400 mb-4" />
          <p class="text-sm font-medium text-gray-900 dark:text-white mb-2">{{ $t('common.failed_to_load') }}</p>
          <p class="text-xs text-gray-500 mb-6">{{ error.message }}</p>
          <UButton color="neutral" variant="outline" :label="$t('common.refresh')" size="sm" @click="fetchDetail" />
        </div>

        <div v-else-if="data" class="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <!-- Subject Section -->
          <div class="mb-8">
            <div class="flex items-center gap-3 mb-4 flex-wrap">
              <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white leading-tight">
                {{ data.subject }}
              </h1>
              <UBadge v-if="data?.labelIds?.includes('INBOX')" color="primary" variant="subtle" size="sm" class="shrink-0">
                {{ $t('mail.inbox') }}
              </UBadge>
            </div>

            <div
              class="flex items-start gap-4 p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-transparent shadow-sm">
              <UAvatar :alt="data.from.split('<')[0].trim() || 'User'" size="lg" class="ring-2 ring-primary-500/10" />
              <div class="flex-1 min-w-0">
                <div class="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-1">
                  <div class="flex flex-col min-w-0">
                    <span class="font-bold text-gray-900 dark:text-white truncate">
                      {{ data.from.split('<')[0].trim() }} </span>
                        <span class="text-xs text-gray-500 truncate lowercase">
                          {{ data.from.match(/<([^>]+)>/)?.[1] || data.from }}
                        </span>
                  </div>
                  <span class="text-[11px] font-medium text-gray-400 lg:text-right shrink-0">
                    {{ formatDateTime(data.date) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Email Content Body -->
          <div
            class="bg-transparent rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-8 overflow-hidden">
            <div v-if="data.body"
              class="prose dark:prose-invert prose-sm lg:prose-base max-w-none text-gray-800 dark:text-gray-200! wrap-break-word selection:bg-primary-500/30"
              v-html="data.body" />
            <div v-else class="text-sm text-gray-500 italic flex items-center gap-2 p-10 justify-center">
              <UIcon name="i-lucide-info" class="w-4 h-4" /> {{ $t('mail.no_html_content') }}
            </div>
          </div>
        </div>
      </div>
    </UScrollArea>
  </div>
</template>

<style scoped>
:deep(.prose) {
  /* Ensure images in HTML don't overflow */
  max-width: 100%;
}

:deep(.prose img) {
  max-width: 100%;
  height: auto;
  border-radius: 12px;
}

:deep(.prose pre) {
  background: #f8fafc;
  padding: 1rem;
  border-radius: 12px;
  overflow-x: auto;
}

.dark :deep(.prose pre) {
  background: #0f172a;
}
</style>
