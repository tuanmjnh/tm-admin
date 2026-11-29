<script setup lang="ts">
import type { BroadcastNotificationInput } from '~~/shared/schemas/notification'
// Props & Emitter
const props = defineProps<{
  notification?: BroadcastNotificationInput | null
  loading?: boolean
}>()

const emit = defineEmits(['submit'])

// DI
const { t } = useI18n()
const { getInitialFormData, schema } = useAdminNotification()
const { store: roleStore, loading: loadingRoles, fetchRoles } = useAdminRole()
const { roles } = storeToRefs(roleStore)
const { users, fetchUsers } = useAdminUser()

// State
const state = reactive<BroadcastNotificationInput>(getInitialFormData())
const searchRoles = async (query: string) => {
  if (!query) return roles.value
  const q = query.toLowerCase()
  return roles.value.filter(item => {
    const titleMatch = item.title?.toLowerCase().includes(q)
    const codeMatch = item.code?.toLowerCase().includes(q)
    const descMatch = item.description?.toLowerCase().includes(q)

    return titleMatch || codeMatch || descMatch
  })
}

const getUserDisplay = (idsStr?: string) => {
  if (!idsStr) return ''
  const ids = idsStr.split(',').map(i => i.trim())
  return ids.map(id => {
    const u = users.value.find(user => user._id === id)
    return u ? `@${u.username}` : id
  }).join(', ')
}

// Options
const typeOptions = computed(() => [
  { label: t('notification.system'), value: 'system' },
  { label: t('notification.website'), value: 'website' },
  { label: t('notification.order'), value: 'order' },
  { label: t('notification.inventory'), value: 'inventory' },
  { label: t('notification.user'), value: 'user' },
  { label: t('notification.promotion'), value: 'promotion' }
])

const priorityOptions = computed(() => [
  { label: t('notification.low'), value: 'low' },
  { label: t('notification.normal'), value: 'normal' },
  { label: t('notification.high'), value: 'high' }
])

const recipientOptions = computed(() => [
  { label: t('notification.all_users'), value: 'all' },
  { label: t('notification.specific_role'), value: 'role' },
  { label: t('notification.specific_users'), value: 'users' }
])

// Methods
const onSubmit = async () => {
  // Transform data before emitting if needed
  // The parent handles the actual broadcast logic
  emit('submit', { ...state })
}

// Watchers
watch(() => props.notification, (newVal) => {
  if (newVal) {
    Object.assign(state, JSON.parse(JSON.stringify(newVal)))
  } else {
    Object.assign(state, getInitialFormData())
  }
}, { immediate: true })

onMounted(() => {
  if (!roles.value.length) {
    fetchRoles({}, true)
  }
  if (!users.value.length) {
    fetchUsers({}, true)
  }
})

// User Selector
const showUserList = ref(false)
const targetField = ref<'userIds' | 'excludeUserIds'>('userIds')

const openUserSelector = (field: 'userIds' | 'excludeUserIds') => {
  targetField.value = field
  showUserList.value = true
}

// Expose submit for external triggering
const formRef = ref()
defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" class="space-y-4" :disabled="loading" @submit="onSubmit">
    <UFormField :label="$t('common.title')" name="title" required :hint="`${state.title?.length || 0}/150`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="state.title" :placeholder="$t('common.title')" autofocus v-format-text:first class="w-full"
        :maxlength="150" />
    </UFormField>

    <UFormField :label="$t('common.message')" name="message" required :hint="`${state.message?.length || 0}/1000`"
      :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="state.message" :placeholder="$t('common.message')" :rows="4" v-format-text:first
        class="w-full" :maxlength="1000" />
    </UFormField>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <UFormField :label="$t('common.type')" name="type">
        <USelect v-model="state.type" :items="typeOptions" option-attribute="label" class="w-full" />
      </UFormField>

      <UFormField :label="$t('common.priority')" name="priority">
        <USelect v-model="state.priority" :items="priorityOptions" option-attribute="label" class="w-full" />
      </UFormField>
    </div>

    <UFormField :label="$t('common.action_url')" name="actionUrl">
      <UInput v-model="state.actionUrl" placeholder="https://..." icon="i-lucide-link" v-format-text class="w-full" />
    </UFormField>

    <!-- Expires At -->
    <UFormField :label="$t('common.expired_at')" name="expiresAt">
      <InputsInputDate v-model="state.expiresAt" :min-value="new Date().getTime()" />
    </UFormField>

    <USeparator :label="$t('notification.recipients')" />

    <UFormField name="recipientType">
      <URadioGroup v-model="state.recipientType" :items="recipientOptions" option-attribute="label" />
    </UFormField>

    <template v-if="state.recipientType === 'role'">
      <UFormField :label="$t('roles.title')" name="roles" required>
        <USelectMenu v-model="state.roles" :items="roles" value-key="_id" label-key="title" multiple searchable
          class="w-full" :loading="loadingRoles.list"
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
          :placeholder="$t('roles.select')" :filter-fields="['title', 'code', 'description']" :search="searchRoles">
          <template #item="{ item }">
            <div class="flex flex-col gap-0.5 w-full">
              <div class="flex items-center justify-between w-full">
                <span class="font-medium">{{ item.title }}</span>
                <UBadge variant="soft" size="xs" color="neutral" class="font-mono text-[9px]">
                  {{ item.code }}
                </UBadge>
              </div>
              <span v-if="item.description" class="text-[11px] text-gray-500 line-clamp-1">
                {{ item.description }}
              </span>
            </div>
          </template>
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>
    </template>

    <template v-if="state.recipientType === 'users'">
      <UFormField :label="$t('notification.user_ids')" name="userIds" required>
        <UInput :model-value="getUserDisplay(state.userIds)" placeholder="id1, id2, id3" readonly class="w-full">
          <template #trailing>
            <UButton icon="i-lucide-list" color="neutral" variant="ghost" size="xs"
              @click="openUserSelector('userIds')" />
          </template>
        </UInput>
      </UFormField>
    </template>

    <UFormField :label="$t('notification.exclude_user_ids')" name="excludeUserIds">
      <UInput :model-value="getUserDisplay(state.excludeUserIds)" placeholder="id1, id2" readonly class="w-full">
        <template #trailing>
          <UButton icon="i-lucide-list" color="neutral" variant="ghost" size="xs"
            @click="openUserSelector('excludeUserIds')" />
        </template>
      </UInput>
    </UFormField>
  </UForm>

  <!-- User Selector Slideover -->
  <LazyBaseResponsiveSlideover v-model="showUserList" :title="$t('users.select')">
    <template #body>
      <LazyNotificationUserListSelection v-if="showUserList"
        :model-value="targetField === 'userIds' ? state.userIds : state.excludeUserIds"
        @update:model-value="(val) => state[targetField] = val" />
    </template>

    <template #footer>
      <div class="flex justify-between items-center w-full">
        <span class="text-xs text-gray-500">
          {{(state[targetField] || '').split(',').filter(i => i.trim()).length}} {{ $t('common.selected') }}
        </span>
        <div class="flex gap-2">
          <UButton color="neutral" variant="soft" :label="$t('common.clear')" @click="state[targetField] = ''"
            :disabled="!state[targetField]" />
          <UButton color="primary" variant="soft" :label="$t('common.confirm')" @click="showUserList = false" />
        </div>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
