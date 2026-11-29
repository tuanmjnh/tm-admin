<script setup lang="ts">
// Permissions
const { user } = useAuth()
const { t } = useI18n()
const localePath = useLocalePath()
const toast = useToast()

onMounted(() => {
  if (!user.value?.isRoot) {
    navigateTo(localePath('/'))
  }
})

const moduleGroups = [
  {
    label: 'seed.groups.system',
    key: 'system',
    icon: 'i-lucide-settings-2',
    items: [
      { name: 'seed.items.system-configs', key: 'system-configs', icon: 'i-lucide-settings' },
      { name: 'seed.items.system-data', key: 'system-data', icon: 'i-lucide-database' },
      { name: 'seed.items.routes', key: 'routes', icon: 'i-lucide-router' },
      { name: 'seed.items.roles', key: 'roles', icon: 'i-lucide-shield-check' },
      { name: 'seed.items.counters', key: 'counters', icon: 'i-lucide-hash' }
    ]
  },
  {
    label: 'seed.groups.org',
    key: 'org',
    icon: 'i-lucide-building',
    items: [
      { name: 'seed.items.company', key: 'company', icon: 'i-lucide-building-2' },
      { name: 'seed.items.users', key: 'users', icon: 'i-lucide-users' },
      { name: 'seed.items.hr', key: 'hr', icon: 'i-lucide-contact-2' },
      { name: 'seed.items.notifications', key: 'notifications', icon: 'i-lucide-bell' }
    ]
  },
  {
    label: 'seed.groups.content',
    key: 'content',
    icon: 'i-lucide-layout-dashboard',
    items: [
      { name: 'seed.items.content-categories', key: 'content-categories', icon: 'i-lucide-folder-tree' },
      { name: 'seed.items.posts', key: 'posts', icon: 'i-lucide-file-text' },
      { name: 'seed.items.pages', key: 'pages', icon: 'i-lucide-file' },
      { name: 'seed.items.menus', key: 'menus', icon: 'i-lucide-menu' }
    ]
  },
  {
    label: 'seed.groups.catalog',
    key: 'catalog',
    icon: 'i-lucide-shopping-bag',
    items: [
      { name: 'seed.items.item-categories', key: 'item-categories', icon: 'i-lucide-list-tree' },
      { name: 'seed.items.attributes', key: 'attributes', icon: 'i-lucide-sliders-horizontal' },
      { name: 'seed.items.options', key: 'options', icon: 'i-lucide-list-checks' },
      { name: 'seed.items.keywords', key: 'keywords', icon: 'i-lucide-tags' },
      { name: 'seed.items.items', key: 'items', icon: 'i-lucide-package' }
    ]
  },
  {
    label: 'seed.groups.sales',
    key: 'sales',
    icon: 'i-lucide-handshake',
    items: [
      { name: 'seed.items.customers', key: 'customers', icon: 'i-lucide-user-check' },
      { name: 'seed.items.customer-segments', key: 'customer-segments', icon: 'i-lucide-users-round' },
      { name: 'seed.items.orders', key: 'orders', icon: 'i-lucide-receipt' },
      { name: 'seed.items.quotations', key: 'quotations', icon: 'i-lucide-file-text' }
    ]
  },
  {
    label: 'seed.groups.inventory',
    key: 'inventory',
    icon: 'i-lucide-truck',
    items: [
      { name: 'seed.items.warehouses', key: 'warehouses', icon: 'i-lucide-warehouse' },
      { name: 'seed.items.suppliers', key: 'suppliers', icon: 'i-lucide-factory' },
      { name: 'seed.items.purchase-orders', key: 'purchase-orders', icon: 'i-lucide-clipboard-list' },
      { name: 'seed.items.shipping', key: 'shipping', icon: 'i-lucide-truck' }
    ]
  }
]

const loadingKey = ref<string | null>(null)
const resetMode = ref(false)

const confirmModal = reactive({
  isOpen: false,
  title: '',
  description: '',
  color: 'primary' as 'primary' | 'error' | 'warning' | 'info' | 'success',
  onConfirm: () => { }
})

const runSeed = (moduleKey: string) => {
  const modeText = resetMode.value ? t('seed.drop_mode') : t('seed.seed_mode')

  confirmModal.title = t('seed.confirm_seed_title')
  confirmModal.description = t('seed.confirm_seed_desc', { mode: modeText, module: moduleKey })
  confirmModal.color = resetMode.value ? 'error' : 'primary'
  confirmModal.onConfirm = async () => {
    loadingKey.value = moduleKey
    try {
      const res = await $api<IApiResponse<any>>(`/api/v1/root/seed/${moduleKey}`, {
        method: 'POST',
        body: { reset: resetMode.value }
      })
      toast.add({ title: t('seed.success'), description: res.message, color: 'success' })
    } catch (error: any) {
      toast.add({ title: t('seed.error'), description: error.message || t('seed.seed_failed'), color: 'error' })
    } finally {
      loadingKey.value = null
      confirmModal.isOpen = false
    }
  }
  confirmModal.isOpen = true
}

const runClear = (moduleKey: string) => {
  confirmModal.title = t('seed.confirm_clear_title')
  confirmModal.description = t('seed.confirm_clear_desc', { module: moduleKey })
  confirmModal.color = 'error'
  confirmModal.onConfirm = async () => {
    loadingKey.value = `clear-${moduleKey}`
    try {
      const res = await $api<IApiResponse<any>>(`/api/v1/root/seed/${moduleKey}`, {
        method: 'DELETE',
        query: { reset: resetMode.value }
      })
      toast.add({ title: t('seed.success'), description: res.message, color: 'success' })
    } catch (error: any) {
      toast.add({ title: t('seed.error'), description: error.message || t('seed.clear_failed'), color: 'error' })
    } finally {
      loadingKey.value = null
      confirmModal.isOpen = false
    }
  }
  confirmModal.isOpen = true
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate w-full">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('seed.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('seed.description') }}
          </div>
        </div>
      </div>

      <!-- Toolbar -->
      <div class="flex items-center justify-between w-full py-2 gap-2">
        <div class="flex items-center gap-2 px-3 py-1.5 bg-gray-600/60 dark:bg-gray-800 rounded-md">
          <label class="text-xs font-medium text-white cursor-pointer whitespace-nowrap" for="reset-mode">
            {{ $t('seed.full_drop') }}
          </label>
          <USwitch v-model="resetMode" id="reset-mode" size="xs" />
        </div>

        <!-- Desktop Actions -->
        <div class="hidden md:flex items-center gap-2">
          <UButton :loading="loadingKey === 'clear-business'" color="warning" variant="soft" icon="i-lucide-eraser"
            :label="$t('seed.clean_business')" @click="runClear('clear-business')" />
          <UButton :loading="loadingKey === 'clear-all'" color="error" variant="soft" icon="i-lucide-trash-2"
            :label="$t('seed.factory_reset')" @click="runClear('clear-all')" />
          <UButton :loading="loadingKey === 'all'" color="primary" variant="soft" icon="i-lucide-play-circle"
            :label="$t('seed.seed_all')" @click="runSeed('all')" />
        </div>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      <div v-for="(group, gIndex) in moduleGroups" :key="gIndex" class="pb-5">
        <div class="flex items-center justify-between mb-3 gap-2">
          <h2 class="text-md md:text-lg font-semibold flex items-center gap-2 text-gray-800 dark:text-gray-100">
            <UIcon :name="group.icon" class="w-5 h-5 text-primary-500/70" />
            {{ $t(group.label) }}
          </h2>
          <div class="flex items-center gap-2">
            <UButton :loading="loadingKey === `clear-group:${group.key}`" :disabled="!!loadingKey" size="xs"
              color="error" variant="ghost" icon="i-lucide-trash" @click="runClear(`group:${group.key}`)">
              <span class="hidden sm:inline">{{ $t('seed.clear_group') }}</span>
            </UButton>
            <UButton :loading="loadingKey === `group:${group.key}`" :disabled="!!loadingKey" size="xs" color="primary"
              variant="soft" icon="i-lucide-play-circle" @click="runSeed(`group:${group.key}`)">
              <span class="hidden sm:inline">{{ $t('seed.seed_group') }}</span>
            </UButton>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <UCard v-for="mod in group.items" :key="mod.key"
            class="hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <UIcon :name="mod.icon" class="w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" />
                <span class="font-medium text-sm md:text-base text-gray-700 dark:text-gray-200">
                  {{ $t(mod.name) }}
                </span>
              </div>
              <div class="flex items-center gap-2 self-end sm:self-auto">
                <UButton :loading="loadingKey === `clear-${mod.key}`" :disabled="!!loadingKey" size="xs" color="error"
                  variant="ghost" icon="i-lucide-trash" @click="runClear(mod.key)" class="hover:text-error-500">
                  <span class="hidden xl:inline">{{ $t('seed.clear_module') }}</span>
                </UButton>
                <UButton :loading="loadingKey === mod.key" :disabled="!!loadingKey" size="xs" color="primary"
                  variant="soft" icon="i-lucide-play" @click="runSeed(mod.key)">
                  <span class="hidden xl:inline">{{ $t('seed.seed_module') }}</span>
                </UButton>
              </div>
            </div>
          </UCard>
        </div>
      </div>
      <div class="pb-16 md:pb-6" />
    </div>

    <!-- Absolute Footer (Glassmorphism) -->
    <div
      class="md:hidden absolute -bottom-1 left-0 right-0 z-50 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
      <UDropdownMenu :items="[
        [{ label: $t('seed.clean_business'), icon: 'i-lucide-eraser', onClick: () => runClear('clear-business') }],
        [{ label: $t('seed.factory_reset'), icon: 'i-lucide-trash-2', color: 'error', onClick: () => runClear('clear-all') }]
      ]">
        <UButton icon="i-lucide-ellipsis-vertical" variant="soft" color="neutral" />
      </UDropdownMenu>
      <UButton :loading="loadingKey === 'all'" color="primary" variant="soft" icon="i-lucide-play-circle"
        :label="$t('seed.seed_all')" class="flex-1" @click="runSeed('all')" />
    </div>
  </div>

  <LazyBaseConfirmModal v-model="confirmModal.isOpen" :title="confirmModal.title"
    :description="confirmModal.description" :color="confirmModal.color" :dismissible="false" :loading="!!loadingKey"
    :cancel-label="$t('common.cancel')" :confirm-label="$t('common.confirm')" @confirm="confirmModal.onConfirm" />
</template>
