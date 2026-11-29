<script setup lang="ts">
import type { FormSubmitEvent } from '#ui/types'

const {
  initLocalizedField,
  initLocalizedArrayField,
  autoFillLocalizedField,
  contentLocale
} = useContentLocale()
const { company, loading, fetchCompany, updateCompany, schema } = useAdminCompany()
const showHistory = ref(false)
const historyUrl = computed(() => company.value?._id ? `/api/v1/admin/settings/company/${company.value._id}/history` : '')
const formRef = ref()

const state = reactive<any>({
  name: initLocalizedField(),
  shortName: initLocalizedField(),
  slogan: initLocalizedField(),
  badge: initLocalizedField(),
  desc: initLocalizedField(),
  address: [],
  phone: '',
  fax: '',
  email: '',
  hotline: '',
  website: '',
  taxCode: '',
  openingHours: initLocalizedField(),
  mapEmbed: '',
  logo: null,
  favicon: null,
  banner: null,
  gallery: [],
  social: [],
  seo: {
    title: initLocalizedField(),
    description: initLocalizedField(),
    keywords: initLocalizedArrayField(),
    image: null,
    ogType: 'website',
    robots: 'index, follow'
  },
  bankAccounts: []
})

// Fetch data
onMounted(() => {
  fetchCompany()
})

watch(company, (data) => {
  if (data) {
    // Map basic fields
    state.name = { ...initLocalizedField(), ...data.name }
    state.shortName = { ...initLocalizedField(), ...(data.shortName || {}) }
    state.slogan = { ...initLocalizedField(), ...(data.slogan || {}) }
    state.badge = { ...initLocalizedField(), ...(data.badge || {}) }
    state.desc = { ...initLocalizedField(), ...(data.desc || {}) }
    state.address = data.address ? JSON.parse(JSON.stringify(data.address)).map((addr: any, i: number) => ({ ...addr, _id: addr._id || `addr-${Date.now()}-${i}` })) : []
    state.phone = data.phone || ''
    state.fax = data.fax || ''
    state.email = data.email || ''
    state.hotline = data.hotline || ''
    state.website = data.website || ''
    state.taxCode = data.taxCode || ''
    state.openingHours = { ...initLocalizedField(), ...(data.openingHours || {}) }
    state.mapEmbed = data.mapEmbed || ''
    state.logo = typeof data.logo === 'string' ? data.logo : data.logo?.url || ''
    state.favicon = typeof data.favicon === 'string' ? data.favicon : data.favicon?.url || ''
    state.banner = typeof data.banner === 'string' ? data.banner : data.banner?.url || null
    state.gallery = (data.gallery || []).map((item: any) => ({
      ...item,
      title: item.title ? { ...initLocalizedField(), ...item.title } : initLocalizedField(),
      subtitle: item.subtitle ? { ...initLocalizedField(), ...item.subtitle } : initLocalizedField(),
      badge: item.badge ? { ...initLocalizedField(), ...item.badge } : initLocalizedField(),
      link: item.link || ''
    }))
    state.social = data.social || []
    state.seo = {
      ...data.seo,
      title: typeof data.seo?.title === 'string'
        ? initLocalizedField(data.seo!.title as string)
        : { ...initLocalizedField(), ...(data.seo?.title || {}) },
      description: typeof data.seo?.description === 'string'
        ? initLocalizedField(data.seo!.description as string)
        : { ...initLocalizedField(), ...(data.seo?.description || {}) },
      keywords: { ...initLocalizedArrayField(), ...(data.seo?.keywords || {}) },
      image: data.seo?.image || null
    }
    state.bankAccounts = data.bankAccounts || []
  }
}, { immediate: true })

const onSubmit = async (event: FormSubmitEvent<any>) => {
  // Autofill localized fields
  state.name = autoFillLocalizedField(state.name)
  state.shortName = autoFillLocalizedField(state.shortName)
  state.slogan = autoFillLocalizedField(state.slogan)
  state.badge = autoFillLocalizedField(state.badge)
  state.desc = autoFillLocalizedField(state.desc)
  state.openingHours = autoFillLocalizedField(state.openingHours)

  // Autofill gallery fields
  state.gallery?.forEach((item: any) => {
    item.title = autoFillLocalizedField(item.title)
    item.subtitle = autoFillLocalizedField(item.subtitle)
    item.badge = autoFillLocalizedField(item.badge)
  })

  // Autofill addresses
  state.address.forEach((addr: any) => {
    addr.address = autoFillLocalizedField(addr.address)
  })
  // Also autofill SEO fields
  state.seo.title = autoFillLocalizedField(state.seo.title)
  state.seo.description = autoFillLocalizedField(state.seo.description)

  try {
    const payload = {
      ...state,
      logo: typeof state.logo === 'string' ? state.logo : state.logo?.url || '',
      favicon: typeof state.favicon === 'string' ? state.favicon : state.favicon?.url || '',
      banner: typeof state.banner === 'string' ? state.banner : state.banner?.url || null,
      seo: {
        ...state.seo
      }
    }
    await updateCompany(payload)
  } catch (error: any) {
    // handled in store
  }
}
</script>

<template>
  <div v-if="loading.fetch" class="space-y-4 p-4">
    <div class="flex items-center justify-between mb-6">
      <USkeleton class="h-8 w-48" />
      <div class="flex gap-2">
        <USkeleton class="h-9 w-9" />
        <USkeleton class="h-9 w-24" />
      </div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-10 w-full" />
    </div>
    <div class="space-y-4">
      <USkeleton class="h-12 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>
  </div>
  <template v-else>
    <div class="h-full flex flex-col min-h-0 relative">
      <!-- header -->
      <div class="flex items-center justify-between py-3 sm:py-5 shrink-0">
        <div class="flex items-center justify-center gap-2 min-w-0">
          <h1 class="text-lg md:text-xl font-bold truncate">{{ $t('company.title') }}</h1>
          <UTooltip :text="$t('common.editing_log')">
            <UButton color="secondary" variant="ghost" icon="i-lucide-history" @click="showHistory = true"
              class="relative top-0.5 hidden md:flex" />
          </UTooltip>
        </div>
        <div class="flex gap-2 shrink-0">
          <LazySharedLanguageSelector hideTitle variant="default" class="hidden md:flex" />
          <LazySharedLanguageSelector hideTitle variant="icon" class="md:hidden" />
          <UButton type="submit" variant="soft" :loading="loading.update" :label="`${$t('company.update')}`"
            :icon="'i-lucide-cloud-upload'" class="hidden md:flex" @click="formRef?.submit()">
          </UButton>
        </div>
      </div>
      <USeparator class="shrink-0" />
      <UForm ref="formRef" :schema="schema" :state="state" class="flex-1 flex flex-col min-h-0" @submit="onSubmit">
        <UTabs :items="[
          { id: 'identity', label: $t('company.identity'), icon: 'i-lucide-app-window-mac' },
          { id: 'contact', label: $t('company.contact'), icon: 'i-lucide-contact' },
          { id: 'location', label: $t('company.location'), icon: 'i-lucide-map-pin' },
          { id: 'media', label: $t('common.media'), icon: 'i-lucide-image' },
          { id: 'social', label: $t('common.social_links'), icon: 'i-lucide-share-2' },
          { id: 'seo', label: $t('common.seo_info'), icon: 'i-lucide-tags' },
          { id: 'finance', label: $t('company.bank'), icon: 'i-lucide-wallet' }
        ]"
          :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide px-4 sm:px-6 shrink-0', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 overflow-hidden' }"
          class="flex-1 flex flex-col min-h-0 w-full mt-2">
          <template #content="{ item }">
            <UScrollArea class="h-full" :ui="{ viewport: 'px-4 sm:px-6 pr-6' }">
              <div class="space-y-6 py-6 pb-24 md:pb-12">
                <!-- 1. Brand Identity Tab -->
                <LazyCompanyIdentity v-if="item.id === 'identity'" v-model:logo="state.logo"
                  v-model:favicon="state.favicon" v-model:name="state.name" v-model:shortName="state.shortName"
                  v-model:badge="state.badge" v-model:taxCode="state.taxCode" v-model:slogan="state.slogan"
                  v-model:desc="state.desc" :content-locale="contentLocale" />

                <!-- 2. Contact Info Tab -->
                <LazyCompanyContact v-if="item.id === 'contact'" v-model:email="state.email" v-model:phone="state.phone"
                  v-model:hotline="state.hotline" v-model:fax="state.fax" v-model:website="state.website"
                  v-model:opening-hours="state.openingHours" :content-locale="contentLocale" />

                <!-- 3. Locations & Map Tab -->
                <div v-if="item.id === 'location'" class="grid grid-cols-1 md:grid-cols-12 gap-8">
                  <LazyCompanyAddress v-model="state.address" :content-locale="contentLocale"
                    class="md:col-span-12 lg:col-span-7" />
                  <LazyCompanyMapEmbed v-model="state.mapEmbed" class="md:col-span-12 lg:col-span-5" />
                </div>

                <!-- 4. Media Tab -->
                <LazyCompanyMedia v-if="item.id === 'media'" v-model:banner="state.banner"
                  v-model:gallery="state.gallery" :content-locale="contentLocale" />

                <!-- 5. Social Links Tab -->
                <div v-if="item.id === 'social'">
                  <LazySharedSocialLinks v-model="state.social" scroll-class="max-h-[500px] w-full pr-2" />
                </div>

                <!-- 6. SEO Tab -->
                <div v-if="item.id === 'seo'">
                  <LazySharedSeoForm v-model="state.seo" :keywords="[]" display-label="Company SEO Image" />
                </div>

                <!-- 7. Finance & Bank Accounts Tab -->
                <div v-if="item.id === 'finance'" class="space-y-10">
                  <div class="space-y-4">
                    <h3 class="text-sm font-bold uppercase tracking-widest text-gray-400">{{ $t('company.bank') }}</h3>
                    <LazySharedBankAccounts v-model="state.bankAccounts" />
                  </div>
                </div>
              </div>
            </UScrollArea>
          </template>
        </UTabs>
      </UForm>
    </div>
  </template>
  <!-- Mobile Sticky Footer -->
  <div
    class="md:hidden absolute w-full z-30 -bottom-1 left-0 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <UButton @click="showHistory = true" color="secondary" variant="soft" icon="i-lucide-history" />
    <!-- <LazySharedLanguageSelector hideTitle variant="icon" /> -->
    <!-- <UButton icon="i-lucide-history" color="neutral" variant="soft" @click="showHistory = true"
          class="flex-1 justify-center" /> -->
    <UButton type="submit" variant="soft" :loading="loading.update" :label="`${$t('common.update')}`"
      :icon="'i-lucide-cloud-upload'" @click="formRef?.submit()" class="flex-1 justify-center">
    </UButton>
  </div>

  <LazySharedHistoryModal v-model="showHistory" :url="historyUrl" />
</template>
