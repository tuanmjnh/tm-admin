<script setup lang="ts">
const { connects, loading, fetchConnects, disconnectConnect, connectProvider, toggleConnectStatus } = useAdminConnect()
const { fetchOptions } = useSystemData()
const providersList = await fetchOptions('connect_provider')
const { getLocalizedValue } = useContentLocale()
// Check callback logic
const route = useRoute()
const toast = useToast()
const selectedProvider = ref<any>(null)
const showCloudinaryModal = ref(false)
const quickStates = reactive<Record<string, boolean>>({})
const showConfirmDisconnect = ref(false)
const providerToDisconnect = ref<any>(null)

// Initialize quick connect states from provider metadata
if (providersList) {
  providersList.forEach((p: any) => {
    if (p.meta?.allowQuickConnect) {
      quickStates[p.code.toLowerCase()] = true
    }
  })
}

const onConnect = async (provider: any) => {
  try {
    if (provider.meta.allowQuickConnect && quickStates[provider.key]) {
      const res = await connectProvider(provider.key, { isQuick: true })
      if (res?.connect) {
        toast.add({ title: $t('success.connect') || 'Connected successfully', color: 'success' })
        await fetchConnects({ refresh: true })
      }
    } else if (provider.key === 'cloudinary') {
      selectedProvider.value = provider
      showCloudinaryModal.value = true
    } else {
      await connectProvider(provider.key)
    }
  } catch (error: any) {
    toast.add({
      title: $t('error.connect') || 'Connection failed',
      description: error.data?.message || error.message,
      color: 'error'
    })
  }
}

// Computed list of providers with status
const providers = computed(() => {
  const list = providersList || []
  return list.map((p: any) => {
    // Find matching connection in DB
    const connection = connects.value.find(c => c.key === p.code.toLowerCase())
    return {
      title: getLocalizedValue(p.title),
      code: p.code,
      key: p.code.toLowerCase(),
      // Use existing connection or placeholder
      connection: connection || null,
      isConnected: !!(connection && (connection.isConnected ?? connection.config?.connected)),
      isActive: connection?.isActive ?? false,
      connectedEmail: connection?.profile?.email,
      description: getLocalizedValue(p.description),
      meta: p.meta || {}
    }
  })
})

const onToggleActive = async (provider: any) => {
  if (provider.connection?._id) {
    await toggleConnectStatus(provider.connection._id, !provider.isActive)
  }
}

const onDisconnect = (provider: any) => {
  providerToDisconnect.value = provider
  showConfirmDisconnect.value = true
}

const confirmDisconnect = async () => {
  if (providerToDisconnect.value?.connection?._id) {
    await disconnectConnect(providerToDisconnect.value.connection._id)
    showConfirmDisconnect.value = false
  }
}

const cloudinaryRef = ref<any>(null)

// Initial Fetch
onMounted(() => {
  fetchConnects({ refresh: true })
})
</script>

<template>
  <div class="h-full flex flex-col min-h-0 relative">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-4 sm:px-6">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <div class="flex flex-col min-w-0">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase">
            {{ $t('connect.title') }}
          </h1>
          <div class="text-[10px] md:text-xs text-gray-500 font-normal line-clamp-1 md:line-clamp-none">
            {{ $t('connect.description') }}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <UButton icon="i-lucide-refresh-cw" :loading="loading.list" variant="soft" color="neutral"
          class="hidden sm:flex" :label="$t('common.refresh')" @click="fetchConnects({ refresh: true })" />
      </div>
    </div>

    <UScrollArea class="flex-1" :ui="{ viewport: 'p-4 sm:p-6' }">
      <div class="max-w-5xl mx-auto pb-12">
        <!-- Grid List -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div v-for="provider in providers" :key="provider.code"
            class="group relative bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 transition-all duration-300 hover:shadow-lg hover:border-primary-500/30 dark:hover:border-primary-400/30 flex flex-col">
            <div class="flex items-start justify-between mb-4">
              <div class="flex items-center gap-3">
                <!-- Icon -->
                <div class="p-2.5 rounded-xl transition-all duration-300" :class="[
                  provider.isConnected
                    ? 'bg-primary-50/50 dark:bg-primary-900/20 shadow-sm shadow-primary-500/10'
                    : 'bg-gray-50 dark:bg-gray-800 group-hover:bg-primary-50 dark:group-hover:bg-primary-900/10'
                ]" :style="provider.isConnected ? { backgroundColor: `${provider.meta.color}15` } : {}">
                  <UIcon :name="provider.meta.icon || 'i-lucide-box'" class="w-7 h-7 transition-all duration-300"
                    :class="[
                      provider.isConnected
                        ? 'scale-110'
                        : 'text-gray-400 dark:text-gray-500 group-hover:text-primary-600 dark:group-hover:text-primary-400'
                    ]"
                    :style="provider.isConnected ? { color: provider.meta.color, filter: `drop-shadow(0 0 8px ${provider.meta.color}60)` } : {}" />
                </div>

                <h3
                  class="font-bold text-lg text-gray-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                  {{ provider.title }}
                </h3>
              </div>

              <!-- Status Badge -->
              <UBadge v-if="provider.isConnected" color="success" variant="subtle" size="sm"
                class="rounded-full px-3 py-1">
                {{ $t('connect.connected') }}
              </UBadge>
              <UBadge v-else color="neutral" variant="subtle" size="sm" class="rounded-full px-3 py-1 opacity-60">
                {{ $t('connect.not_connected') }}
              </UBadge>
            </div>

            <div>
              <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                {{ provider.description || `Integrate your ${provider.title} account to sync data and automate
                workflows.` }}
              </p>

              <div v-if="provider.isConnected && provider.connectedEmail"
                class="flex items-center gap-2 mb-4 p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                <UIcon name="i-lucide-user" class="w-4 h-4 text-gray-400" />
                <span class="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">
                  {{ provider.connectedEmail }}
                </span>
              </div>
            </div>

            <div class="mt-auto pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <div class="flex items-center gap-3">
                <USwitch v-if="provider.isConnected" :model-value="provider.isActive"
                  @update:model-value="onToggleActive(provider)" size="sm" :loading="loading.action" />
                <span class="text-xs text-gray-400 font-medium">
                  {{ provider.meta.category || 'Utility' }}
                </span>
              </div>

              <template v-if="provider.isConnected">
                <UButton color="error" variant="ghost" size="sm" icon="i-lucide-log-out" :loading="loading.action"
                  class="hover:bg-error-50 dark:hover:bg-error-950/30" :label="$t('connect.disconnect')"
                  @click="onDisconnect(provider)">
                </UButton>
              </template>
              <template v-else>
                <div class="flex items-center gap-4">
                  <UCheckbox v-if="provider.meta.allowQuickConnect" v-model="quickStates[provider.key]"
                    :label="$t('connect.quick_connect')" class="text-xs" :disabled="loading.action" />
                  <UButton color="primary" variant="soft" size="sm" icon="i-lucide-link"
                    class="transition-transform origin-right" :label="$t('connect.connect')" :loading="loading.action"
                    @click="onConnect(provider)">
                  </UButton>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- Modal -->
        <LazyBaseResponsiveModal v-if="selectedProvider?.key === 'cloudinary'" v-model:open="showCloudinaryModal"
          :close="false" :title="selectedProvider?.title || 'Connect Cloudinary'">
          <template #body>
            <LazySystemConnectCloudinary ref="cloudinaryRef" :provider="selectedProvider"
              @success="fetchConnects({ refresh: true }); showCloudinaryModal = false" />
          </template>
          <template #footer>
            <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showCloudinaryModal = false">
            </UButton>
            <UButton color="primary" variant="soft"
              :label="cloudinaryRef?.loading ? $t('connect.connecting') : $t('connect.connect')"
              :loading="cloudinaryRef?.loading" @click="cloudinaryRef?.submit">
            </UButton>
          </template>
        </LazyBaseResponsiveModal>

        <!-- Disconnect Confirm Modal -->
        <LazyBaseConfirmModal v-model="showConfirmDisconnect"
          :title="$t('connect.disconnect_confirm_title') || 'Confirm Disconnection'"
          :description="$t('connect.disconnect_confirm_desc', { name: providerToDisconnect?.title })"
          :cancel-label="$t('common.cancel')" :confirm-label="$t('connect.disconnect')" color="error"
          :loading="loading.action" @confirm="confirmDisconnect" />
      </div>
    </UScrollArea>
  </div>
  <!-- Absolute Footer (Glassmorphism) - Mobile Only -->
  <div
    class="sm:hidden absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-center gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <UButton icon="i-lucide-refresh-cw" :loading="loading.list" variant="soft" color="primary"
      class="w-full justify-center" :label="$t('common.refresh') || 'Refresh'"
      @click="fetchConnects({ refresh: true })" />
  </div>
</template>
