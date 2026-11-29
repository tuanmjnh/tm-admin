<script setup lang="ts">
/**
 * CMS Mail Management Page
 * Handles Gmail integration (OAuth) with Cursor-based pagination
 */

// Mail Composable & Store
const { mails: list, loading, canLoadMore, fetchMails, deleteMail } = useAdminMail()
const { formatDateTime } = useDateTime()

// Filters
const filter = reactive({
  q: '',
  limit: 20
})

// Selection State
const selectedItems = ref<any[]>([])

// Quick View and Compose State
const selectedMailId = ref<string | null>(null)
const isDetailOpen = ref(false)
const isComposeOpen = ref(false)
const composeData = ref<any>(null)

// Confirmation Modal State
const showConfirmModal = ref(false)
const actionType = ref<'delete'>('delete')

const openDetail = (item: any) => {
  selectedMailId.value = item.id
  isDetailOpen.value = true
}

const openCompose = (item?: any) => {
  if (item) {
    // Reply Mode
    const replySubject = item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}`
    composeData.value = {
      to: item.from.match(/<([^>]+)>/)?.[1] || item.from,
      subject: replySubject,
      threadId: item.threadId,
      body: `\n\n--- On ${formatDateTime(item.date)}, ${item.from} wrote: ---\n\n${item.snippet}`
    }
  } else {
    // New Mail
    composeData.value = null
  }
  isComposeOpen.value = true
}

const confirmAction = (type: 'delete', items: any | any[]) => {
  selectedItems.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (!selectedItems.value.length) return
  try {
    for (const item of selectedItems.value) {
      await deleteMail(item.id)
    }
  } finally {
    selectedItems.value = []
    showConfirmModal.value = false
    refresh()
  }
}

const refresh = async () => {
  await fetchMails({ q: filter.q || undefined, limit: filter.limit }, true)
  selectedItems.value = []
}

const onLoadMore = async () => {
  if (!loading.value.list && canLoadMore.value) {
    await fetchMails({ q: filter.q || undefined, limit: filter.limit }, false)
  }
}

// Initial Load
onMounted(async () => {
  await refresh()
})

const selectedMail = computed(() => list.value.find((m: any) => m.id === selectedMailId.value))
const mailFormRef = ref<any>(null)

const onDetailReply = () => {
  if (selectedMail.value) {
    isDetailOpen.value = false
    openCompose(selectedMail.value)
  }
}

const onDetailDelete = () => {
  if (selectedMail.value) {
    confirmAction('delete', selectedMail.value)
    isDetailOpen.value = false
  }
}

const handleSuccess = () => {
  isComposeOpen.value = false
  refresh()
}
</script>

<template>
  <div class="flex flex-col h-full bg-transparent overflow-hidden relative">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 px-0.5 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 shrink-0">
      <div class="flex items-center gap-2 truncate text-primary">
        <div class="flex flex-col min-w-0">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic">
            {{ $t('mail.management') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('mail.management_desc') }}
          </div>
        </div>
      </div>
    </div>

    <!-- Search Bar -->
    <div class="px-0.5 py-3 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md shrink-0">
      <div class="flex flex-row gap-2.5 items-center">
        <!-- Input grows, buttons stay fixed size -->
        <UInput v-model="filter.q" :placeholder="$t('mail.search_placeholder')" icon="i-lucide-search"
          class="flex-1 min-w-0 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl" size="sm" @keyup.enter="refresh"
          variant="none" />

        <div class="flex gap-2 shrink-0">
          <!-- Refresh icon always -->
          <UButton icon="i-lucide-refresh-cw" variant="soft" color="neutral" :loading="loading.list" size="sm"
            class="rounded-lg shadow-sm" @click="refresh" />

          <!-- Compose button: Icon on mobile, Icon+Label on Desktop -->
          <UButton icon="i-lucide-pencil" color="primary" size="sm" variant="soft" :label="$t('mail.compose')"
            :ui="{ label: 'hidden sm:inline-flex' }" @click="openCompose()">
          </UButton>
        </div>
      </div>
    </div>

    <!-- Main Content Area -->
    <div class="flex-1 min-h-0 overflow-hidden">
      <LazyMailList :items="list" :loading="loading.list" v-model:selected="selectedItems" @click="openDetail"
        @reply="openCompose" @delete="(item) => confirmAction('delete', item)" @load-more="onLoadMore" />
    </div>

    <!-- Absolute Footer (Glassmorphism) -->
    <div
      class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px] z-30">
      <!-- Left: Counts & Loader -->
      <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
        <span v-if="selectedItems.length" class="text-primary-500">{{ selectedItems.length }}</span>
        <span v-if="selectedItems.length">/</span>
        <span>{{ list.length || 0 }} {{ $t('mail.emails') }}</span>
        <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
          <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
          <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
        </div>
        <div v-else-if="!canLoadMore && list.length > 0"
          class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
          <UIcon name="i-lucide-check-circle" class="size-3.5" />
          {{ $t('common.no_more_data') }}
        </div>
      </div>

      <!-- Right: Actions -->
      <div class="flex items-center justify-end gap-3">
        <template v-if="selectedItems.length">
          <UButton :label="$t('common.deselect')" variant="ghost" color="neutral" size="sm"
            @click="selectedItems = []" />
          <UChip :text="selectedItems.length" color="error" size="2xl" :ui="{ base: 'text-white w-4 h-4' }">
            <UButton icon="i-lucide-trash" :label="$t('mail.move_to_trash')" :ui="{ label: 'hidden sm:inline-flex' }"
              color="error" variant="soft" size="sm" @click="confirmAction('delete', selectedItems)" />
          </UChip>
        </template>
      </div>
    </div>

    <!-- Confirmation Modal -->
    <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t('confirm.trash_title')" :description="selectedItems.length > 1
      ? $t('confirm.trash_desc_count', [selectedItems.length])
      : $t('confirm.trash_desc_name', [$t('mail.this_email')])
      " :confirm-label="$t('confirm.trash_action')" :cancel-label="$t('common.cancel')" color="error"
      @confirm="onExecuteAction" @cancel="showConfirmModal = false" />

    <!-- Details Slideover -->
    <LazyBaseResponsiveSlideover v-model="isDetailOpen" :title="$t('common.details')"
      :description="selectedMail?.subject" :ui="{ content: 'w-screen sm:max-w-4xl' }">
      <template #body>
        <LazyMailDetails v-if="selectedMailId" :id="selectedMailId" @reply="onDetailReply" @delete="onDetailDelete" />
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton color="error" variant="ghost" icon="i-lucide-trash" :label="$t('common.delete')"
            @click="onDetailDelete" />
          <UButton color="primary" variant="soft" icon="i-lucide-reply" :label="$t('mail.reply')"
            @click="onDetailReply" />
        </div>
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Compose/Reply Slideover -->
    <LazyBaseResponsiveSlideover v-model="isComposeOpen"
      :title="composeData?.threadId ? $t('mail.reply_message') : $t('mail.compose_email')"
      :description="composeData?.subject || $t('mail.compose_email_desc')" :ui="{ content: 'w-screen sm:max-w-3xl' }">
      <template #body>
        <LazyMailFormBase ref="mailFormRef" :initial-data="composeData" @cancel="isComposeOpen = false"
          @success="handleSuccess" />
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton color="neutral" variant="ghost" :label="$t('common.discard')" @click="isComposeOpen = false" />
          <UButton color="primary" icon="i-lucide-send" variant="soft" :label="$t('mail.send_email')"
            @click="() => mailFormRef?.submit()" />
        </div>
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
