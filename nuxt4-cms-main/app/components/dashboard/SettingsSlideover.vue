<script setup lang="ts">
const { allowLocales } = useContentLocale()
const { locale, setLocale: setI18nLocale } = useI18n()
const { isSettingsOpen, direction } = useDashboard()
const { user } = useAuth()

const side = computed(() => direction.value === 'RTL' ? 'left' : 'right')
const isStorageModalOpen = ref(false)

// UI Language computed getter/setter to switch admin panel language
const uiLocale = computed({
  get: () => locale.value,
  set: (val: any) => {
    const code = (val && typeof val === 'object') ? (val.code || val.value) : val
    if (code) {
      setI18nLocale(code)
    }
  }
})
</script>

<template>
  <USlideover v-model:open="isSettingsOpen" :overlay="true" :side="side" :title="$t('settings.title')"
    :description="$t('settings.description')" :ui="{ header: 'flex items-center justify-between' }">
    <template #body>
      <div class="space-y-6">
        <!-- Language -->
        <div class="space-y-3">
          <div class="text-sm font-medium text-gray-900 dark:text-white">
            {{ $t('common.select_languages') }}
          </div>
          <ULocaleSelect v-model="uiLocale" :locales="allowLocales" class="w-full" />
        </div>

        <!-- Editor Type -->
        <div v-if="user" class="space-y-3 pb-4 border-b border-gray-100 dark:border-gray-800">
          <div class="flex items-center justify-between">
            <div class="text-sm font-medium text-gray-900 dark:text-white">
              {{ $t('setting.editor_type') }}
            </div>
            <LazySharedEditorTypeSwitch />
          </div>
        </div>

        <!-- Edit Mode -->
        <div v-if="user" class="space-y-3 pb-4">
          <div class="flex items-center justify-between">
            <div class="text-sm font-medium text-gray-900 dark:text-white">
              {{ $t('setting.edit_mode') }}
            </div>
            <LazySharedEditModeSwitch />
          </div>
        </div>

        <!-- Quick Sync Settings -->
        <div v-if="user" class="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-800">
          <div class="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
            <UIcon name="i-lucide-zap" class="size-3.5 text-primary" />
            {{ $t('common.quick_sync') }}
          </div>
          <div class="pl-5 pt-1">
            <SharedQuickSyncOptions />
          </div>
        </div>

        <!-- Storage Management -->
        <div class="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-800">
          <UButton icon="i-lucide-database" variant="outline" color="neutral" block
            class="justify-start text-xs rounded-xl" @click="isStorageModalOpen = true">
            {{ $t('settings.storage.storage_management') }}
          </UButton>
        </div>
      </div>

      <DashboardStorageSettingsModal v-model:open="isStorageModalOpen" />
    </template>
  </USlideover>
</template>
