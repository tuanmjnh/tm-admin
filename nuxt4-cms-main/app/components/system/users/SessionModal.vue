<script setup lang="ts">
import { useClipboard } from '@vueuse/core'

const props = defineProps<{
  modelValue?: boolean
  user: Models.User
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})
const { copy } = useClipboard()
const { locale, t } = useI18n()
const toast = useToast()
const { currentRights } = usePermission()
const { fetchSessions, revokeSession, revokeAllSessions, deleteSession, sessions, canLoadMoreSessions, loading, currentSessionId } = useAdminUser()

// API Fetch & Management
const fetchAllSessions = (reset = false) => {
  if (props.user) {
    fetchSessions(props.user._id, reset)
  }
}

// Watchers
watch(() => props.user, (newUser) => {
  if (newUser && isOpen.value) {
    fetchAllSessions(true)
  }
})

watch(isOpen, (val) => {
  if (val && props.user) {
    fetchAllSessions(true)
  }
})

// Columns for GridList
const columns = computed(() => [
  { key: 'device', label: t('common.device'), slot: 'device', class: 'flex-1 min-w-0' },
  { key: 'location', label: t('common.location'), slot: 'location', class: 'w-48 flex-none' },
  { key: 'lastActive', label: t('common.active'), slot: 'lastActive', class: 'w-40 flex-none justify-end', rowClass: 'justify-end' }
])

const loadMore = () => {
  if (canLoadMoreSessions.value && !loading.value.sessions && props.user) {
    fetchSessions(props.user._id)
  }
}

// Actions
const copySessionId = (sessionId: string) => {
  copy(sessionId)
  toast.add({ title: t('users.session_id_copied'), color: 'success', icon: 'i-lucide-circle-check' })
}

const showRevokeModal = ref(false)
const showRevokeAllModal = ref(false)
const showDeleteConfirmModal = ref(false)
const sessionToRevoke = ref<string | null>(null)
const sessionToDelete = ref<string | null>(null)

const confirmRevoke = (sessionId: string) => {
  sessionToRevoke.value = sessionId
  showRevokeModal.value = true
}

const confirmDelete = (sessionId: string) => {
  sessionToDelete.value = sessionId
  showDeleteConfirmModal.value = true
}

const handleRevoke = async () => {
  if (!sessionToRevoke.value) return
  try {
    await revokeSession(props.user._id, sessionToRevoke.value)
  } catch (error: any) {
    // handled in composable
  } finally {
    showRevokeModal.value = false
    sessionToRevoke.value = null
  }
}

const handleRevokeAll = async () => {
  try {
    await revokeAllSessions(props.user._id)
  } catch (error: any) {
    // handled in composable
  } finally {
    showRevokeAllModal.value = false
  }
}

const handleDelete = async () => {
  if (!sessionToDelete.value) return
  try {
    await deleteSession(props.user._id, sessionToDelete.value)
  } catch (error: any) {
    // handled in composable
  } finally {
    showDeleteConfirmModal.value = false
    sessionToDelete.value = null
  }
}

// Helper to provide action options for dropdowns
const getActionOptions = (session: any) => {
  const isCurrent = session.isCurrent
  const hasRevokePermission = (currentRights.value as any).revoke_sessions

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
    ...(hasRevokePermission && session.isActive ? [{
      label: t('users.revoke'),
      icon: 'i-lucide-shield-off',
      color: 'warning' as const,
      onClick: () => confirmRevoke(session._id)
    }] : []),
    ...(hasRevokePermission ? [{
      label: t('common.delete'),
      icon: 'i-lucide-trash',
      color: 'error' as const,
      onClick: () => confirmDelete(session._id)
    }] : [])
  ]]
}
</script>

<template>
  <LazyBaseResponsiveModal v-model="isOpen" :title="$t('common.active_sessions')" :description="user?.username"
    size="xl">
    <template #body>
      <LazyGridList :items="sessions" :columns="columns" :loading="loading.sessions" hide-header viewMode="grid"
        grid-cols="grid-cols-1 sm:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1" :action-options="getActionOptions"
        @load-more="loadMore" @refresh="fetchAllSessions(true)">
        <!-- Custom Device Column -->
        <template #device="{ item }">
          <div class="flex items-center gap-3 w-full min-w-0">
            <div class="p-2 bg-gray-100 dark:bg-gray-800 rounded-full flex shrink-0">
              <UIcon :name="item.userAgent ? parseUserAgent(item.userAgent).icon : 'i-lucide-monitor'"
                class="w-5 h-5" />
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
              <div class="text-xs text-gray-400 font-mono truncate hidden lg:block w-full" :title="item.userAgent">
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
            <NuxtTime v-if="item.lastActiveAt" :datetime="item.lastActiveAt" relative :locale="locale" />
            <span v-else>N/A</span>
          </div>
        </template>

        <!-- Mobile Content Slot -->
        <template #mobile-content="{ item }">
          <div class="flex items-center gap-3 mb-1">
            <div class="p-2 bg-gray-100 dark:bg-gray-800 rounded-full flex shrink-0 mt-1">
              <UIcon :name="item.userAgent ? parseUserAgent(item.userAgent).icon : 'i-lucide-monitor'"
                class="w-5 h-5" />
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
                <NuxtTime v-if="item.lastActiveAt" :datetime="item.lastActiveAt" relative :locale="locale" />
                <span v-else>N/A</span>
              </div>
            </div>
          </div>
          <div class="text-xs text-gray-400 font-mono truncate hidden lg:block w-full" :title="item.userAgent">
            {{ item.userAgent }}
          </div>
        </template>
      </LazyGridList>

      <!-- Revoke Single Session -->
      <LazyBaseConfirmModal v-model="showRevokeModal" :title="$t('confirm.title')"
        :description="$t('users.revoke_confirm')" :confirm-label="$t('users.revoke')"
        :cancel-label="$t('common.cancel')" color="warning" @confirm="handleRevoke" />

      <!-- Delete Single Session -->
      <LazyBaseConfirmModal v-model="showDeleteConfirmModal" :title="$t('confirm.title')"
        :description="$t('users.delete_session_confirm')" :confirm-label="$t('common.delete')"
        :cancel-label="$t('common.cancel')" color="error" @confirm="handleDelete" />

      <!-- Revoke All Sessions -->
      <LazyBaseConfirmModal v-model="showRevokeAllModal" :title="$t('confirm.title')"
        :description="$t('users.revoke_all_confirm')" :confirm-label="$t('users.revoke_all')"
        :cancel-label="$t('common.cancel')" color="error" @confirm="handleRevokeAll" />
    </template>

    <template #footer>
      <div class="flex items-center justify-between w-full">
        <div class="text-[11px] sm:text-xs text-gray-500 font-medium">
          {{ sessions.length || 0 }} {{ $t('common.records') }}
        </div>
        <div class="flex gap-2">
          <UButton secondary :label="$t('common.close')" variant="ghost" @click="isOpen = false" />
          <UButton v-if="sessions.length && (currentRights as any).revoke_sessions" color="error" variant="soft"
            icon="i-lucide-shield-alert" :label="$t('users.revoke_all')" @click="showRevokeAllModal = true" />
        </div>
      </div>
    </template>
  </LazyBaseResponsiveModal>
</template>
