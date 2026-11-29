<script setup lang="ts">
const props = defineProps<{
  userId?: string
  item?: any
}>()

const { t } = useI18n()
const { formatDate } = useDateTime()
const { fetchUser, loading, fetchStaffProfile } = useAdminUser()

const currentItem = ref<any>(props.item || null)
const staffProfileData = ref<any>(null)

const init = async () => {
  if (props.userId) {
    const data = await fetchUser(props.userId)
    currentItem.value = data
  }

  if (currentItem.value && currentItem.value.type !== 'customer' && currentItem.value.type !== 'supplier') {
    staffProfileData.value = await fetchStaffProfile(currentItem.value._id)
  }
}

onMounted(() => {
  init()
})

watch(() => props.userId, () => {
  init()
})

const getStatusColor = (active?: boolean) => {
  return active ? 'success' : 'neutral'
}

const tabs = computed(() => {
  const baseTabs = [
    { label: t('profile.personal_info'), icon: 'i-lucide-user', slot: 'profile' }
  ]

  if (currentItem.value && currentItem.value.type !== 'customer' && currentItem.value.type !== 'supplier') {
    baseTabs.push({ label: t('users.professional_info'), icon: 'i-lucide-briefcase', slot: 'staff' })
  }

  return baseTabs
})

defineEmits(['close'])
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Loading -->
    <div v-if="loading.item" class="p-6 space-y-6">
      <div class="flex gap-6">
        <USkeleton class="w-24 h-24 rounded-full" />
        <div class="flex-1 space-y-4 py-2">
          <USkeleton class="h-8 w-1/2" />
          <USkeleton class="h-4 w-1/4" />
        </div>
      </div>
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <!-- Data -->
    <div v-else-if="currentItem" class="flex flex-col flex-1 min-h-0">
      <!-- Header / Profile Summary -->
      <div class="pb-6 shrink-0 pt-2">
        <div class="flex gap-4 md:gap-6 items-center">
          <div class="relative">
            <UAvatar :src="getImage(currentItem.profile?.avatar)"
              :alt="currentItem.profile?.fullName || currentItem.username" size="3xl"
              class="w-20 h-20 md:w-24 md:h-24 ring-4 ring-gray-50 dark:ring-gray-800 shadow-sm rounded-2xl" />
            <div class="absolute -bottom-1 -right-1">
              <UBadge :color="getStatusColor(currentItem.isActive)" size="xs" variant="solid"
                class="rounded-full h-4 w-4 p-0 flex items-center justify-center border-2 border-white dark:border-gray-950" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div class="flex flex-col md:flex-row md:items-center gap-x-2 gap-y-1">
              <h3 class="text-base md:text-xl font-black text-gray-900 dark:text-gray-100 leading-tight truncate">
                {{ currentItem.profile?.fullName || currentItem.username }}
              </h3>
              <UBadge size="sm" variant="soft" color="primary" class="w-fit font-bold uppercase tracking-wider">
                {{ $t(`users.types.${currentItem.type || 'system'}`) }}
              </UBadge>
            </div>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-500">
              <div class="flex items-center gap-1.5 min-w-0">
                <UIcon name="i-lucide-user" class="w-4 h-4 text-gray-400" />
                <span class="truncate">@{{ currentItem.username }}</span>
              </div>
              <div class="flex items-center gap-1.5 min-w-0">
                <UIcon name="i-lucide-mail" class="w-4 h-4 text-gray-400" />
                <span class="truncate">{{ currentItem.email }}</span>
              </div>
            </div>
            <div v-if="currentItem.roleId" class="flex flex-wrap gap-1.5 mt-3">
              <UBadge color="primary" variant="subtle" size="xs" class="font-bold capitalize">
                {{ typeof currentItem.roleId === 'object' ? (currentItem.roleId.title || currentItem.roleId.name) :
                  currentItem.roleId }}
              </UBadge>
            </div>
          </div>
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col p-4 md:p-6 pt-2">
        <UTabs :items="tabs" class="w-full h-full flex flex-col"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 pt-4 overflow-y-auto custom-scrollbar pr-2' }">
          <template #profile>
            <div class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Basic Info -->
                <div class="space-y-6">
                  <div class="space-y-3">
                    <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      <UIcon name="i-lucide-info" class="text-primary-500" />
                      {{ $t('common.basic_info') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('users.gender') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300 capitalize">
                            {{ $t(`common.${currentItem.profile?.gender || 'other'}`) }}</span>
                          <UIcon name="i-lucide-user" class="size-3 text-gray-400" />
                        </div>
                      </div>
                      <div v-if="currentItem.profile?.phone" class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('users.phone') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ formatPhoneNumber(currentItem.profile.phone) }}
                          </span>
                          <UIcon name="i-lucide-phone" class="size-3 text-gray-400" />
                        </div>
                      </div>
                      <div v-if="currentItem.profile?.birthday" class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('users.birthday') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ currentItem.profile.birthday ? formatDate(currentItem.profile.birthday) : '-' }}
                          </span>
                          <UIcon name="i-lucide-cake" class="size-3 text-gray-400" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="currentItem.profile?.address" class="space-y-3">
                    <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      <UIcon name="i-lucide-map-pin" class="text-primary-500" />
                      {{ $t('common.address') }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800">
                      <div class="text-xs text-gray-500 dark:text-gray-300 italic">
                        {{ currentItem.profile.address }}
                        <div v-if="currentItem.profile.city || currentItem.profile.country"
                          class="mt-1 font-bold not-italic">
                          {{ [currentItem.profile.city, currentItem.profile.country].filter(Boolean).join(', ') }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Biography & System -->
                <div class="space-y-6">
                  <div class="space-y-3">
                    <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      <UIcon name="i-lucide-notebook" class="text-primary-500" />
                      {{ $t('users.bio') || 'Biography' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 min-h-[100px] text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                      {{ currentItem.profile?.bio || $t('common.no_description') }}
                    </div>
                  </div>

                  <div class="space-y-3">
                    <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      <UIcon name="i-lucide-settings-2" class="text-primary-500" />
                      {{ $t('users.system_info') || 'System Information' }}
                    </div>
                    <div
                      class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3">
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('common.created_at') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ formatDate(currentItem.createdAt) }}
                          </span>
                          <UIcon name="i-lucide-calendar" class="size-3 text-gray-400" />
                        </div>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('users.last_login') }}
                        </span>
                        <div v-if="currentItem.lastLoginAt" class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ formatDate(currentItem.lastLoginAt) }}
                          </span>
                          <UIcon name="i-lucide-calendar-check" class="size-3 text-gray-400" />
                        </div>
                        <div v-else class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ $t('users.not_login') }}
                          </span>
                          <UIcon name="i-lucide-calendar-x" class="size-3 text-gray-400" />
                        </div>
                      </div>
                      <div class="flex justify-between text-xs">
                        <span class="text-xs text-gray-400 font-bold tracking-tighter">
                          {{ $t('users.last_login_ip') }}
                        </span>
                        <div class="flex items-center gap-1">
                          <span class="font-medium text-gray-500 dark:text-gray-300">
                            {{ currentItem.lastLoginIp || '-' }}
                          </span>
                          <UIcon name="i-lucide-map-pin" class="size-3 text-gray-400" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template v-if="currentItem.type !== 'customer' && currentItem.type !== 'supplier'" #staff>
            <div class="space-y-6">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  class="p-4 bg-primary-50 dark:bg-primary-950/30 rounded-2xl border border-primary-100 dark:border-primary-900/50 flex flex-col gap-1">
                  <span class="text-[9px] uppercase font-bold text-gray-400 tracking-widest">
                    {{ $t('users.position_code') }}
                  </span>
                  <span class="text-lg font-black text-gray-900 dark:text-white capitalize">
                    {{ staffProfileData?.positionCode || '-' }}
                  </span>
                </div>
                <div
                  class="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 flex flex-col gap-1">
                  <span class="text-[9px] uppercase font-bold text-gray-400 tracking-widest">
                    {{ $t('users.work_status') }}
                  </span>
                  <UBadge
                    :color="staffProfileData?.workStatus === 'official' ? 'success' : staffProfileData?.workStatus === 'resigned' ? 'error' : 'warning'"
                    variant="soft" size="sm" class="w-fit font-bold capitalize">
                    {{ staffProfileData?.workStatus ? $t(`users.${staffProfileData.workStatus}`) : '-' }}
                  </UBadge>
                </div>
              </div>

              <div class="space-y-3">
                <div class="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  <UIcon name="i-lucide-file-text" class="text-primary-500" />
                  {{ $t('users.job_description') }}
                </div>
                <div
                  class="p-5 bg-gray-50/50 dark:bg-gray-800/20 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-sm leading-relaxed text-gray-600 dark:text-gray-400 min-h-[150px]">
                  {{ staffProfileData?.jobDescription || $t('common.no_description') }}
                </div>
              </div>
            </div>
          </template>
        </UTabs>
      </div>
    </div>
  </div>
</template>
