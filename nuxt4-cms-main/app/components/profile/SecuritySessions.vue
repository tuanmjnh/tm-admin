<script setup lang="ts">
import { useClipboard } from '@vueuse/core'

const { copy } = useClipboard()
const { locale, t } = useI18n()
const toast = useToast()
const { sessions,
  sessionsLoading,
  canLoadMoreSessions,
  currentSessionId,
  fetchSessions,
  revokeSession,
  deleteSession,
  revokeAllSessions
} = useAuth()

defineProps<{
  user: any
}>()

const loadMore = () => {
  if (canLoadMoreSessions.value && !sessionsLoading.value) {
    fetchSessions()
  }
}

onMounted(() => {
  fetchSessions(true)
})

// Columns for GridList
const columns = computed(() => [
  { key: 'device', label: t('common.device'), slot: 'device', class: 'flex-1 min-w-0' },
  { key: 'location', label: t('common.location'), slot: 'location', class: 'w-48 flex-none' },
  { key: 'lastActive', label: t('common.active'), slot: 'lastActive', class: 'w-40 flex-none justify-end', rowClass: 'justify-end' },
  { key: 'actions', label: '', slot: 'actions', class: 'w-24 flex-none justify-end' }
])

// Actions
const copySessionId = (sessionId: string) => {
  copy(sessionId)
  toast.add({ title: t('users.session_id_copied'), color: 'success', icon: 'i-lucide-circle-check' })
}

const showRevokeModal = ref(false)
const showRevokeAllModal = ref(false)
const sessionToRevoke = ref<string | null>(null)

const confirmRevoke = async () => {
  if (!sessionToRevoke.value) return
  const success = await revokeSession(sessionToRevoke.value)
  if (success) {
    showRevokeModal.value = false
    sessionToRevoke.value = null
  }
}

const showDeleteConfirmModal = ref(false)
const sessionToDelete = ref<string | null>(null)

const confirmDeleteAction = (sessionId: string) => {
  sessionToDelete.value = sessionId
  showDeleteConfirmModal.value = true
}

const handleDelete = async () => {
  if (!sessionToDelete.value) return
  const success = await deleteSession(sessionToDelete.value)
  if (success) {
    showDeleteConfirmModal.value = false
    sessionToDelete.value = null
  }
}

const confirmRevokeAll = async () => {
  const success = await revokeAllSessions()
  if (success) {
    showRevokeAllModal.value = false
  }
}

// Helper to provide action options for dropdowns (desktop & mobile)
const getActionOptions = (session: any) => {
  return [[
    {
      label: t('common.copy'),
      icon: 'i-lucide-copy',
      onClick: () => copySessionId(session._id)
    },
    {
      label: t('common.copy_ip'),
      icon: 'i-lucide-globe',
      onClick: () => {
        copy(session.ip || '')
        toast.add({ title: t('common.ip_copied'), color: 'success', icon: 'i-lucide-circle-check' })
      }
    },
    {
      label: t('common.copy_user_agent'),
      icon: 'i-lucide-monitor',
      onClick: () => {
        copy(session.userAgent || '')
        toast.add({ title: t('common.user_agent_copied'), color: 'success', icon: 'i-lucide-circle-check' })
      }
    },
    ...(session.isActive ? [{
      label: t('users.revoke'),
      icon: 'i-lucide-shield-off',
      color: 'warning' as const,
      onClick: () => {
        sessionToRevoke.value = session._id
        showRevokeModal.value = true
      }
    }] : []),
    {
      label: t('common.delete'),
      icon: 'i-lucide-trash',
      color: 'error' as const,
      onClick: () => confirmDeleteAction(session._id)
    }
  ]]
}
</script>

<template>
  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="sessions" :columns="columns" :loading="sessionsLoading" :action-options="getActionOptions"
      @load-more="loadMore" @refresh="fetchSessions(true)">
      <!-- Custom Device Column -->
      <template #device="{ item }">
        <div class="flex items-center gap-3 w-full min-w-0">
          <div class="p-2 bg-gray-100 dark:bg-gray-800 rounded-full flex shrink-0">
            <UIcon :name="item.userAgent ? parseUserAgent(item.userAgent).icon : 'i-lucide-monitor'" class="w-5 h-5" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-medium truncate block max-w-full">
                {{ item.userAgent ? parseUserAgent(item.userAgent).readable : 'Unknown Device' }}
              </span>
              <UBadge v-if="item.isCurrent" color="primary" size="xs" variant="subtle">
                {{ $t('common.this_device') }}
              </UBadge>
              <UBadge v-else-if="item.isActive" color="success" size="xs" variant="subtle">
                {{ $t('common.active') }}
              </UBadge>
              <UBadge v-else color="neutral" size="xs" variant="subtle">
                {{ $t('common.revoked') }}
              </UBadge>
            </div>
            <div class="text-xs text-gray-500 font-mono truncate hidden lg:block w-full" :title="item.userAgent">
              {{ item.userAgent }}
            </div>
          </div>
        </div>
      </template>

      <!-- Location Column -->
      <template #location="{ item }">
        <div class="flex flex-col text-sm">
          <span class="font-mono text-xs text-gray-500">{{ item.ip || 'N/A' }}</span>
        </div>
      </template>

      <!-- Last Active Column -->
      <template #lastActive="{ item }">
        <div class="text-sm text-gray-500">
          <NuxtTime :datetime="item.lastActiveAt" relative :locale="locale" />
        </div>
      </template>

      <!-- Mobile Content Slot -->
      <template #mobile-content="{ item }">
        <div class="flex items-center gap-3 mb-1">
          <div class="p-2 bg-gray-100 dark:bg-gray-800 rounded-full flex shrink-0 mt-1">
            <UIcon :name="item.userAgent ? parseUserAgent(item.userAgent).icon : 'i-lucide-monitor'" class="w-5 h-5" />
          </div>
          <div class="flex-1 min-w-0 space-y-1">
            <div class="flex items-center gap-2 flex-wrap pr-6">
              <span class="font-medium text-sm">
                {{ item.userAgent ? parseUserAgent(item.userAgent).readable : 'Unknown Device' }}
              </span>
              <UBadge v-if="item.isCurrent" color="primary" size="xs" variant="subtle">
                {{ $t('common.this_device') }}
              </UBadge>
              <UBadge v-else-if="item.isActive" color="success" size="xs" variant="subtle">
                {{ $t('common.active') }}
              </UBadge>
              <UBadge v-else color="neutral" size="xs" variant="subtle">
                {{ $t('common.revoked') }}
              </UBadge>
            </div>

            <div class="flex items-center gap-2 text-xs text-gray-500">
              <UIcon name="i-lucide-globe" class="w-3 h-3" />
              <span class="font-mono">{{ item.ip || 'N/A' }}</span>
            </div>

            <div class="flex items-center gap-2 text-xs text-gray-500">
              <UIcon name="i-lucide-clock" class="w-3 h-3" />
              <NuxtTime :datetime="item.lastActiveAt" relative :locale="locale" />
            </div>
          </div>
        </div>
        <div class="text-xs text-gray-500 font-mono truncate w-full" :title="item.userAgent">
          {{ item.userAgent }}
        </div>
      </template>

      <!-- Actions slot for desktop override if needed, but actionOptions handles dropdown -->
      <!-- We can just rely on actionOptions for consistent dropdown behavior -->
    </LazyGridList>
  </div>

  <!-- Revoke Single Session -->
  <LazyBaseConfirmModal v-model="showRevokeModal" :title="$t('confirm.title')" :description="$t('users.revoke_confirm')"
    :confirm-label="$t('users.revoke')" :cancel-label="$t('common.cancel')" color="warning" @confirm="confirmRevoke" />

  <!-- Delete Single Session -->
  <LazyBaseConfirmModal v-model="showDeleteConfirmModal" :title="$t('confirm.title')"
    :description="$t('users.delete_session_confirm')" :confirm-label="$t('common.delete')"
    :cancel-label="$t('common.cancel')" color="error" @confirm="handleDelete" />

  <!-- Revoke All Sessions -->
  <LazyBaseConfirmModal v-model="showRevokeAllModal" :title="$t('confirm.title')"
    :description="$t('users.revoke_all_confirm')" :confirm-label="$t('users.revoke_all')"
    :cancel-label="$t('common.cancel')" color="error" @confirm="confirmRevokeAll" />

  <!-- Absolute Footer -->
  <LazySharedAbsoluteFooter v-if="sessions.length">
    <template #left>
      <div class="flex items-center gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
        <span>{{ sessions.length || 0 }} {{ $t('common.records') }}</span>
        <div v-if="sessionsLoading" class="flex items-center gap-1.5 text-primary-500 pl-2">
          <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
          <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
        </div>
      </div>
    </template>
    <template #right>
      <UButton color="error" variant="soft" icon="i-lucide-shield-alert" :label="$t('users.revoke_all')"
        @click="showRevokeAllModal = true" class="w-full sm:w-auto" />
    </template>
  </LazySharedAbsoluteFooter>
</template>
