<script setup lang="ts">
const props = defineProps<{
  user?: any
}>()

const { t } = useI18n()
const toast = useToast()
const { list, register, remove } = usePasskey()

const passkeys = ref<PasskeyInfo[]>([])
const loading = ref(false)
const addLoading = ref(false)
const deleteLoading = ref(false)

const deleteModalOpen = ref(false)
const targetPasskey = ref<PasskeyInfo | null>(null)

const fetchPasskeys = async () => {
  loading.value = true
  try {
    passkeys.value = await list()
  } catch (error: any) {
    console.error('Failed to load passkeys:', error)
  } finally {
    loading.value = false
  }
}

const onAddPasskey = async () => {
  if (addLoading.value) return
  addLoading.value = true
  try {
    const newPasskey = await register()
    passkeys.value.unshift(newPasskey)
    toast.add({
      title: t('profile.passkeyAdded'),
      color: 'success'
    })
  } catch (error: any) {
    if (error?.name === 'NotAllowedError') {
      toast.add({ title: t('profile.passkeyCancelled'), color: 'neutral' })
    } else {
      toast.add({
        title: t('common.error'),
        description: error.message || t('profile.passkeyCreateFailed'),
        color: 'error'
      })
    }
  } finally {
    addLoading.value = false
  }
}

const openDeleteModal = (pk: PasskeyInfo) => {
  targetPasskey.value = pk
  deleteModalOpen.value = true
}

const confirmDeletePasskey = async () => {
  if (!targetPasskey.value || deleteLoading.value) return
  deleteLoading.value = true
  try {
    await remove(targetPasskey.value.credentialId)
    passkeys.value = passkeys.value.filter(p => p.credentialId !== targetPasskey.value?.credentialId)
    toast.add({
      title: t('profile.passkeyDeleted'),
      color: 'success'
    })
    deleteModalOpen.value = false
    targetPasskey.value = null
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.message || t('profile.passkeyDeleteFailed'),
      color: 'error'
    })
  } finally {
    deleteLoading.value = false
  }
}

onMounted(() => {
  fetchPasskeys()
})
</script>

<template>
  <UCard :ui="{ header: 'flex items-center justify-between' }">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-fingerprint" class="size-5 text-primary" />
        <h3 class="text-lg font-semibold">{{ $t('profile.passkeysTitle') }}</h3>
      </div>
      <UButton icon="i-lucide-plus" size="sm" color="primary" variant="soft" :label="$t('profile.passkeyAdd')"
        :loading="addLoading" @click="onAddPasskey" />
    </template>

    <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">{{ $t('profile.passkeysDesc') }}</p>

    <div v-if="loading" class="flex justify-center py-6">
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-gray-400" />
    </div>

    <div v-else-if="!passkeys.length" class="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">
      {{ $t('profile.noPasskeys') }}
    </div>

    <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800">
      <li v-for="pk in passkeys" :key="pk.id" class="flex items-center justify-between gap-3 py-3">
        <div class="min-w-0">
          <p class="text-sm font-medium text-gray-900 dark:text-white truncate">
            {{ pk.deviceName || $t('profile.passkeyDefaultName') }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ $t('profile.passkeyCreated') }}: {{ new Date(pk.createdAt).toLocaleDateString() }}
            <template v-if="pk.lastUsedAt">
              · {{ $t('profile.passkeyLastUsed') }}: {{ new Date(pk.lastUsedAt).toLocaleDateString() }}
            </template>
          </p>
        </div>
        <UButton icon="i-lucide-trash-2" size="xs" color="error" variant="ghost"
          :aria-label="$t('profile.passkeyDelete')" @click="openDeleteModal(pk)" />
      </li>
    </ul>

    <!-- Delete Confirmation Modal -->
    <UModal v-model:open="deleteModalOpen" :title="$t('profile.passkeyDelete')">
      <template #body>
        <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t('profile.passkeyDeleteConfirm') }}</p>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="soft" :label="$t('common.cancel')"
            @click="deleteModalOpen = false; targetPasskey = null" />
          <UButton color="error" :label="$t('profile.passkeyDelete')" :loading="deleteLoading"
            @click="confirmDeletePasskey" />
        </div>
      </template>
    </UModal>
  </UCard>
</template>
