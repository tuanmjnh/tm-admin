<script setup lang="ts">
import type { RoleInput } from '~~/shared/schemas/role'

const props = defineProps<{
  modelValue?: RoleInput
  loading?: boolean
  isEditing?: boolean
  routeTree?: any[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
  (e: 'submit'): void
  (e: 'cancel'): void
}>()

const form = computed({
  get: () => props.modelValue || {
    code: '',
    title: '',
    description: '',
    allowedRoutes: [] as string[],
    types: [] as string[],
    color: '#3b82f6',
    icon: 'i-lucide-shield',
    isDefault: false
  },
  set: (value) => emit('update:modelValue', value)
})

watch(() => form.value.title, (newTitle) => {
  if (!props.isEditing && newTitle) {
    form.value.code = toCode(newTitle)
  }
})

const permissionTree = computed(() => props.routeTree || [])
const chip = computed(() => ({ backgroundColor: form.value.color || '#3b82f6' }))
const searchQuery = ref('')
const formRef = ref<HTMLFormElement>()
const treeRef = ref()

const getAllRouteIds = (nodes: any[]): string[] => {
  let ids: string[] = []
  nodes.forEach(node => {
    if (node._id) ids.push(node._id)
    if (node.children) ids = ids.concat(getAllRouteIds(node.children))
  })
  return ids
}

const findParentIds = (nodes: any[], targetId: string, parents: string[] = []): string[] | null => {
  for (const node of nodes) {
    if (node._id === targetId) return parents
    if (node.children) {
      const result = findParentIds(node.children, targetId, [...parents, node._id])
      if (result) return result
    }
  }
  return null
}

const getDashboardNodeId = (nodes: any[]): string | undefined => {
  for (const node of nodes) {
    if (node.path === '/') return node._id
    if (node.children) {
      const id = getDashboardNodeId(node.children)
      if (id) return id
    }
  }
}

const getNotifyNodeId = (nodes: any[]): string | undefined => {
  for (const node of nodes) {
    if (node.path === '/notify') return node._id
    if (node.children) {
      const id = getNotifyNodeId(node.children)
      if (id) return id
    }
  }
}

const dashboardId = computed(() => getDashboardNodeId(permissionTree.value))
const notifyId = computed(() => getNotifyNodeId(permissionTree.value))

const allowedRoutesProxy = computed({
  get: () => {
    const current = form.value.allowedRoutes || []
    let result = [...current]
    if (dashboardId.value && !result.includes(dashboardId.value)) {
      result.push(dashboardId.value)
    }
    if (notifyId.value && !result.includes(notifyId.value)) {
      result.push(notifyId.value)
    }
    return result
  },
  set: (val) => {
    let newVal = [...val]
    if (dashboardId.value && !newVal.includes(dashboardId.value)) {
      newVal.push(dashboardId.value)
    }
    if (notifyId.value && !newVal.includes(notifyId.value)) {
      newVal.push(notifyId.value)
    }
    emit('update:modelValue', { ...form.value, allowedRoutes: newVal })
  }
})

const allRouteIds = computed(() => getAllRouteIds(permissionTree.value))
const isAllSelected = computed(() => {
  return allRouteIds.value.length > 0 && allowedRoutesProxy.value.length === allRouteIds.value.length
})

const handleToggleAll = () => {
  if (isAllSelected.value) {
    // Keep dashboard and notify selected even when unchecking all
    const keepIds = []
    if (dashboardId.value) keepIds.push(dashboardId.value)
    if (notifyId.value) keepIds.push(notifyId.value)
    allowedRoutesProxy.value = keepIds
  } else {
    allowedRoutesProxy.value = [...allRouteIds.value]
  }
}

const onNodeSelect = ({ node, isSelected }: { node: any, isSelected: boolean }) => {
  if (node.path === '/' || node.path === '/notify') return // Prevent toggling dashboard and notify

  if (isSelected) {
    // When selecting a node, also select all parents and children
    const parentIds = findParentIds(permissionTree.value, node._id) || []
    const childIds = getAllRouteIds(node.children || [])
    const newIds = new Set([...allowedRoutesProxy.value, node._id, ...parentIds, ...childIds])
    allowedRoutesProxy.value = Array.from(newIds)
  } else {
    // When deselecting a node, also deselect all children
    const childIds = getAllRouteIds(node.children || [])
    const removeIds = new Set([node._id, ...childIds])
    allowedRoutesProxy.value = allowedRoutesProxy.value.filter((id: string) => !removeIds.has(id))
  }
}

const filterNodes = (nodes: any[], query: string): any[] => {
  if (!query) return nodes
  return nodes.reduce((acc, node) => {
    const matches = node.label.toLowerCase().includes(query.toLowerCase())
    const children = node.children ? filterNodes(node.children, query) : []

    if (matches || children.length > 0) {
      acc.push({ ...node, children })
    }
    return acc
  }, [] as any[])
}

const { schema, validate } = useAdminRole()
const { fetchOptions, getOptionsList } = useSystemData()
const { getLocalizedValue } = useContentLocale()

const userTypeOptions = computed(() => {
  const items = getOptionsList('user_type')
  return items.map((i: any) => ({
    label: getLocalizedValue(i.title),
    value: i.code,
    icon: i.meta?.icon,
    color: i.meta?.color
  }))
})

onMounted(() => {
  fetchOptions('user_type')
})

const filteredPermissions = computed(() => {
  return filterNodes(permissionTree.value, searchQuery.value)
})

const getTypeConfig = (type: string) => {
  return userTypeOptions.value.find(t => t.value === type)
}

const isSidebarOpen = ref(false)
const openSidebar = () => {
  isSidebarOpen.value = true
}

defineExpose({
  submit: () => formRef.value?.submit(),
  openSidebar,
  isSidebarOpen
})
</script>

<template>
  <UForm ref="formRef" :state="form" :schema="schema" :validate="validate" :validate-on="['blur']"
    @submit="emit('submit')" class="grid grid-cols-1 md:grid-cols-12 gap-6">
    <div class="md:col-span-4 space-y-4">
      <h3 class="font-medium text-gray-900 dark:text-white mb-2">{{ $t('roles.info') || $t('common.info') }}</h3>
      <div class="grid grid-cols-2 gap-4">
        <UFormField :label="$t('common.name')" name="title" required class="col-span-2"
          :hint="`${form.title?.length || 0}/50`" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="form.title" :placeholder="$t('roles.name')" class="w-full" :maxlength="50"
            v-format-text:first />
        </UFormField>
        <UFormField v-if="!isEditing" :label="$t('common.code')" name="code" required class="col-span-2">
          <UInput v-model="form.code" :placeholder="$t('roles.code')" class="w-full" :maxlength="50"
            :disabled="isEditing" />
        </UFormField>
        <UFormField :label="$t('common.icon')" name="icon">
          <LazyInputsIconSelector v-model="form.icon" mode="popover" />
        </UFormField>
        <UFormField :label="$t('common.color')" name="color">
          <UPopover>
            <UButton color="neutral" variant="outline" class="w-full justify-start">
              <template #leading>
                <span :style="chip" class="size-3 rounded-full shadow-sm" />
              </template>
              {{ form.color || $t('common.choose_color') }}
            </UButton>
            <template #content>
              <UColorPicker v-model="form.color" class="p-2" />
            </template>
          </UPopover>
        </UFormField>
        <UFormField :label="$t('common.description')" name="description" class="col-span-2"
          :hint="`${form.description?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
          <UTextarea v-model="form.description" :placeholder="$t('roles.desc')" :rows="3" class="w-full"
            :maxlength="255" v-format-text:first />
        </UFormField>
        <UFormField :label="$t('users.type')" name="types" class="col-span-2">
          <USelectMenu v-model="form.types" :items="userTypeOptions" value-key="value" multiple class="w-full"
            :placeholder="$t('common.select')"
            :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
            <template #item-leading="{ item }">
              <UIcon :name="item.icon" class="size-4" :style="{ color: item.color }" />
            </template>
            <template #empty>{{ $t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>
        <div class="hidden md:flex pt-2">
          <UCheckbox v-model="form.isDefault" :label="$t('roles.default_role')" :help="$t('roles.default_help')" />
        </div>
        <UFormField :label="$t('system.permissions')" name="types" class="col-span-2 md:hidden pt-4">
          <UButton color="neutral" variant="soft" icon="i-lucide-shield-check" block class="justify-between h-12"
            @click="openSidebar">
            <span class="font-bold uppercase tracking-tight text-xs">{{ $t('system.permissions') }}</span>
            <template #trailing>
              <UBadge color="primary" variant="soft" class="font-black text-[10px] min-w-6 text-center">
                {{ (form.allowedRoutes?.length || 0) }}
              </UBadge>
            </template>
          </UButton>
        </UFormField>
        <!-- Mobile Permissions Button -->
        <UFormField class="md:hidden pt-2">
          <UCheckbox v-model="form.isDefault" :label="$t('roles.default_role')" :help="$t('roles.default_help')" />
        </UFormField>
      </div>
    </div>
    <div class="hidden md:block md:col-span-8">
      <div class="flex justify-between items-center mb-2">
        <label class="text-sm font-medium text-gray-700 dark:text-gray-200">{{ $t('system.permissions') }}</label>
        <div class="flex gap-2">
          <UInput v-model="searchQuery" icon="i-lucide-search" :placeholder="$t('common.search')" size="xs"
            class="w-48" />
          <UTooltip :text="$t('common.expand_collapse_all')">
            <UButton :icon="treeRef?.isAllExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'" color="neutral"
              variant="ghost" size="xs" @click="treeRef?.toggleAll()" />
          </UTooltip>
          <UTooltip :text="isAllSelected ? $t('common.uncheck_all') : $t('common.check_all')">
            <UButton :icon="isAllSelected ? 'i-lucide-list-checks' : 'i-lucide-check-square'" color="neutral"
              variant="ghost" size="xs" @click="handleToggleAll" />
          </UTooltip>
        </div>
      </div>
      <UFormField name="allowedRoutes" class="max-h-[40vh] sm:max-h-[76vh] overflow-y-auto">
        <LazySharedHeTreeMenu ref="treeRef" :model-value="filteredPermissions" :selected-keys="allowedRoutesProxy"
          :disabled-keys="[dashboardId, notifyId].filter(Boolean)"
          :field-names="{ id: '_id', label: 'label', children: 'children' }" :default-expand-all="false"
          :draggable="false" @node:select="onNodeSelect">
          <template #title="{ node }">
            <span class="text-sm font-medium text-gray-700 dark:text-gray-200 truncate block">
              {{ $t(`route.${node.label.toLowerCase()}`) || node.name }}
            </span>
            <span class="text-xs text-gray-500">{{ node.path }}</span>
          </template>
        </LazySharedHeTreeMenu>
      </UFormField>
    </div>

    <!-- Mobile Sidebar Slideover -->
    <LazyUSlideover v-if="isSidebarOpen" v-model:open="isSidebarOpen" :modal="false" side="right"
      :title="$t('system.permissions')" :description="form.title">
      <template #body>
        <div class="space-y-4">
          <div class="flex flex-col gap-2">
            <UInput v-model="searchQuery" icon="i-lucide-search" :placeholder="$t('common.search')" size="sm"
              class="w-full" />
            <div class="flex gap-2">
              <UButton :label="treeRef?.isAllExpanded ? $t('common.collapse_all') : $t('common.expand_all')"
                :icon="treeRef?.isAllExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'" color="neutral"
                variant="ghost" size="xs" class="flex-1 justify-center" @click="treeRef?.toggleAll()" />
              <UButton :label="isAllSelected ? $t('common.uncheck_all') : $t('common.check_all')"
                :icon="isAllSelected ? 'i-lucide-list-checks' : 'i-lucide-check-square'" color="neutral" variant="ghost"
                size="xs" class="flex-1 justify-center" @click="handleToggleAll" />
            </div>
          </div>
          <UFormField name="allowedRoutes">
            <LazySharedHeTreeMenu ref="treeRef" :model-value="filteredPermissions" :selected-keys="allowedRoutesProxy"
              :disabled-keys="[dashboardId, notifyId].filter(Boolean)"
              :field-names="{ id: '_id', label: 'label', children: 'children' }" :default-expand-all="false"
              :draggable="false" @node:select="onNodeSelect">
              <template #title="{ node }">
                <span class="text-sm font-medium text-gray-700 dark:text-gray-200 truncate block">
                  {{ $t(`route.${node.label.toLowerCase()}`) || node.name }}
                </span>
                <span class="text-xs text-gray-500">{{ node.path }}</span>
              </template>
            </LazySharedHeTreeMenu>
          </UFormField>
        </div>
      </template>
    </LazyUSlideover>
  </UForm>
</template>
