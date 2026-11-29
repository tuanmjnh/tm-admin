<script setup lang="ts">
import { storeToRefs } from 'pinia'
import type { MenuPermissionType } from '~~/shared/schemas/menu'

const { store: roleStore, loading, fetchRoles } = useAdminRole()
const { roles } = storeToRefs(roleStore)
const { t } = useI18n()

const props = defineProps<{
  modelValue: any
  rolesModel?: any[]
}>()

const emit = defineEmits(['update:modelValue', 'update:rolesModel'])

const value = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const rolesValue = computed({
  get: () => props.rolesModel || [],
  set: (val) => emit('update:rolesModel', val)
})

onMounted(() => {
  if (!roles.value.length) {
    fetchRoles({}, true)
  }
})

const permissionTypeOptions = computed(() => [
  { label: t('menu.public_all'), value: 'public' as MenuPermissionType },
  { label: t('menu.guest_only'), value: 'guest' as MenuPermissionType },
  { label: t('menu.auth_only'), value: 'auth' as MenuPermissionType },
  { label: t('menu.auth_roles'), value: 'auth_roles' as MenuPermissionType }
])
</script>

<template>
  <div class="space-y-3">
    <USelectMenu v-model="value" :items="permissionTypeOptions"
      :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value" label-key="label"
      class="w-full" v-bind="$attrs">
      <template #leading>
        <UIcon name="i-lucide-users" class="w-4 h-4 text-gray-500" />
      </template>
      <template #empty>{{ $t('common.no_data') }}</template>
    </USelectMenu>

    <!-- Roles Selection -->
    <div v-if="value === 'auth_roles'" class="pl-2 border-l-2 border-primary-500">
      <label class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1.5">
        {{ $t('roles.title') }}
      </label>
      <USelectMenu v-model="rolesValue" :items="roles" value-key="_id" label-key="title" multiple searchable
        class="w-full" :loading="loading.list"
        :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" :placeholder="$t('roles.select')">
        <template #empty>{{ $t('common.no_data') }}</template>
      </USelectMenu>
    </div>
  </div>
</template>
