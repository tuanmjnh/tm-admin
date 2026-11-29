<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const props = defineProps<{
  modelValue?: string
  partnerType: string
  partnerName?: string
  partnerAvatar?: string
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'update:partnerName', value: string): void
  (e: 'update:partnerAvatar', value: string): void
}>()

const partners = ref<any[]>([])
const loadingPartners = ref(false)

const searchPartners = useDebounceFn(async (q: string) => {
  // Allow empty q to fetch latest records (preloading)
  loadingPartners.value = true
  try {
    const endpoint = props.partnerType === 'Customer'
      ? '/api/v1/admin/commerce/customers'
      : '/api/v1/admin/inventory/suppliers'

    const res: any = await $api(endpoint, {
      params: {
        keyword: q || '',
        limit: 10,
        sort: { createdAt: -1 },
        fields: props.partnerType === 'Customer'
          ? 'userId'
          : 'title code phone email address thumbnail.url'
      }
    })

    if (res.success) {
      partners.value = res.data.map((p: any) => {
        if (props.partnerType === 'Customer') {
          const user = p.userId || {}
          const profile = user.profile || {}
          return {
            label: profile.fullName || user.username || user.email || p._id,
            value: p._id,
            phone: profile.phone || user.email || '',
            email: user.email || '',
            address: profile.address || '',
            avatar: {
              src: profile?.avatar?.url || '',
              alt: profile.fullName || user.username || ''
            }
          }
        }
        return {
          label: p.title || p.code || p._id,
          value: p._id,
          phone: p.phone || '',
          email: p.email || '',
          address: p.address || '',
          avatar: { src: p.thumbnail?.url || p.avatar?.url || '', alt: p.title || '' }
        }
      })
    }
  } catch (err) {
    console.error('Failed to search partners:', err)
  } finally {
    loadingPartners.value = false
  }
}, 500)

const selectedPartner = computed({
  get: () => partners.value.find(p => p.value === props.modelValue) || (props.modelValue ? {
    label: props.partnerName || props.modelValue,
    value: props.modelValue,
    avatar: { src: props.partnerAvatar || '', alt: props.partnerName || '' }
  } : null),
  set: (val: any) => {
    emit('update:modelValue', val?.value || '')
    emit('update:partnerName', val?.label || '')
    emit('update:partnerAvatar', val?.avatar?.src || '')
  }
})

// Search on mount or type change
watch(() => props.partnerType, () => {
  partners.value = []
  searchPartners('')
}, { immediate: true })

// Helper to initial search if we have a modelValue but no partnerName
onMounted(() => {
  if (props.modelValue && !props.partnerName) {
    searchPartners('')
  }
})
</script>

<template>
  <USelectMenu v-model="selectedPartner" :loading="loadingPartners" class="w-full" :items="partners" by="value"
    searchable :placeholder="placeholder || $t('finance.select_partner')" :ignoreFilter="true" clear
    :avatar="selectedPartner?.avatar" :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
    @update:search-term="searchPartners">
    <template #default>
      <div v-if="selectedPartner" class="flex items-center gap-2">
        <span class="truncate">{{ selectedPartner.label }}</span>
        <!-- <span v-if="selectedPartner.phone" class="text-[9px] text-gray-400">
          ({{ formatPhoneNumber(selectedPartner.phone) }})
        </span> -->
      </div>
      <span v-else class="text-gray-400 dark:text-gray-500">
        {{ placeholder || $t('finance.select_partner') }}
      </span>
    </template>
    <template #item="{ item }">
      <div class="flex flex-col text-left">
        <div class="flex items-center gap-2">
          <UAvatar :src="item.avatar?.src" :alt="item.label" size="2xs" />
          <div class="flex flex-col">
            <span class="font-medium">{{ item.label }}</span>
            <!-- <div class="flex items-center gap-2 text-[10px] text-gray-400"> -->
            <span v-if="item.phone" class="text-[9px] text-gray-400">
              {{ formatPhoneNumber(item.phone) }}
            </span>
            <span v-if="item.email" class="text-[9px] text-gray-400">
              {{ item.email }}
            </span>
            <!-- <span v-if="item.address" class="truncate max-w-xs">{{ item.address }}</span> -->
            <!-- </div> -->
          </div>
        </div>
      </div>
    </template>
    <template #empty>{{ $t('common.no_data') }}</template>
  </USelectMenu>
</template>
