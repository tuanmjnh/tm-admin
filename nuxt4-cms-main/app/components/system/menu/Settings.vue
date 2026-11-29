<script setup lang="ts">
import { storeToRefs } from 'pinia'
const { builderSettings, updateMenuSettings, currentMenu } = useAdminMenu()
const { store: roleStore, fetchRoles } = useAdminRole()
const { roles } = storeToRefs(roleStore)

const props = defineProps<{
  modelValue: boolean
}>()
const emit = defineEmits(['update:modelValue'])

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

onMounted(() => {
  if (!roles.value.length) {
    fetchRoles({}, true)
  }
})

const handleSubmit = async () => {
  if (currentMenu.value?._id) {
    await updateMenuSettings(currentMenu.value._id, builderSettings.value)
  }
  isOpen.value = false
}
</script>

<template>
  <LazyBaseResponsiveSlideover v-model:open="isOpen" :title="$t('menu.settings')"
    :description="$t('menu.settings_desc')">
    <template #body>
      <div class="flex flex-col gap-6">
        <!-- Feature 1: Auto Add Pages -->
        <div
          class="flex items-start justify-between gap-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
          <div class="flex gap-3 items-center">
            <div
              class="p-2 bg-white dark:bg-gray-900 rounded-md border border-gray-200 dark:border-gray-700 flex items-center">
              <UIcon name="i-lucide-file-plus-2" class="w-5 h-5 text-gray-500" />
            </div>
            <div>
              <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('menu.auto_add_pages') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('menu.auto_add_pages_desc') }}</p>
            </div>
          </div>
          <USwitch v-model="builderSettings.autoAddPages" />
        </div>
        <!-- Feature 2: Show Title -->
        <div
          class="flex items-start justify-between gap-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
          <div class="flex gap-3 items-center">
            <div
              class="p-2 bg-white dark:bg-gray-900 rounded-md border border-gray-200 dark:border-gray-700 flex items-center">
              <UIcon name="i-lucide-eye" class="w-5 h-5 text-gray-500" />
            </div>
            <div>
              <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('menu.show_title') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('menu.show_title_desc') }}</p>
            </div>
          </div>
          <USwitch v-model="builderSettings.showTitle" />
        </div>
        <!-- Feature 3: Default Visible -->
        <div
          class="flex items-start justify-between gap-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
          <div class="flex gap-3 items-center">
            <div
              class="p-2 bg-white dark:bg-gray-900 rounded-md border border-gray-200 dark:border-gray-700 flex items-center">
              <UIcon name="i-lucide-check-square" class="w-5 h-5 text-gray-500" />
            </div>
            <div>
              <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('menu.default_visible') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('menu.default_visible_desc') }}</p>
            </div>
          </div>
          <USwitch v-model="builderSettings.defaultVisible" />
        </div>
        <!-- Feature 4: Access Control -->
        <div class="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
          <div class="flex gap-3 mb-3">
            <div
              class="p-2 bg-white dark:bg-gray-900 rounded-md border border-gray-200 dark:border-gray-700 flex items-center">
              <UIcon name="i-lucide-shield-check" class="w-5 h-5 text-gray-500" />
            </div>
            <div>
              <h4 class="font-medium text-gray-900 dark:text-white text-sm">{{ $t('menu.access_control') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('menu.access_control_desc') }}</p>
            </div>
          </div>
          <div class="space-y-3">
            <LazySystemMenuPermissionTypeSelect v-model="builderSettings.permissionType"
              v-model:roles-model="builderSettings.defaultRoles" />
          </div>
        </div>
        <div
          class="flex gap-3 p-4 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-800 w-full text-blue-700 dark:text-blue-300">
          <UIcon name="i-lucide-info" class="w-5 h-5 shrink-0 mt-0.5" />
          <div class="text-xs leading-relaxed">
            <strong>{{ $t('menu.note_multilang_title') }}</strong><br />
            {{ $t('menu.note_multilang_desc') }}
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <!-- <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isOpen = false" /> -->
      <UButton block color="primary" variant="soft" :label="$t('menu.save_settings')" @click="handleSubmit" />
    </template>
  </LazyBaseResponsiveSlideover>
</template>
