<script setup lang="ts">
const route = useRoute()
const slug = computed(() => route.params.slug as string)
const { locale } = useI18n()

definePageMeta({
  layout: 'auth'
})

// Use asyncData to fetch the page by slug
const { data, error, pending } = await useAsyncData(`public-page-${slug.value}`, async () => {
  try {
    const res = await $api<any>(`/api/v1/public/resolve/${encodeURIComponent(slug.value)}`)
    if (res?.type === 'content' && res.data) {
      return res.data
    }
    return null
  } catch (e) {
    return null
  }
})

// SEO
useSeoMeta({
  title: computed(() => (data.value?.title?.[locale.value] || data.value?.title?.vi || data.value?.title?.en) || 'Nuxt4 CMS'),
  description: computed(() => (data.value?.excerpt?.[locale.value] || data.value?.excerpt?.vi || data.value?.excerpt?.en) || ''),
  ogTitle: computed(() => (data.value?.seo?.title?.[locale.value] || data.value?.seo?.title?.vi || data.value?.seo?.title?.en) || ''),
  ogDescription: computed(() => (data.value?.seo?.description?.[locale.value] || data.value?.seo?.description?.vi || data.value?.seo?.description?.en) || '')
})

const content = computed(() => data.value?.content?.[locale.value] || data.value?.content?.vi || data.value?.content?.en || '')
const title = computed(() => data.value?.title?.[locale.value] || data.value?.title?.vi || data.value?.title?.en || '')
</script>

<template>
  <div
    class="h-[calc(100dvh-(--spacing(14)))] flex flex-col p-4 sm:p-6 lg:p-8 bg-gray-50/50 dark:bg-gray-900/50 overflow-hidden">
    <UCard v-if="!pending && data"
      class="flex-1 flex flex-col min-h-0 w-full max-w-4xl mx-auto shadow-xl ring-1 ring-gray-200 dark:ring-gray-800 rounded-2xl overflow-hidden bg-white dark:bg-gray-900"
      :ui="{
        header: 'p-0',
        body: 'flex-1 overflow-y-auto min-h-0 scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-800 p-6 sm:p-10 lg:p-12',
        footer: 'py-4 px-6'
      }">
      <template #header>
        <div class="px-6 py-8 sm:px-10 border-b border-gray-100 dark:border-gray-800 bg-gray-50/30 dark:bg-gray-900/30">
          <h1
            class="text-2xl sm:text-3xl lg:text-4xl font-black text-gray-900 dark:text-white tracking-tight leading-tight">
            {{ title }}
          </h1>
          <p v-if="data.excerpt?.[locale]" class="mt-3 text-sm sm:text-base text-gray-500 dark:text-gray-400">
            {{ data.excerpt[locale] }}
          </p>
        </div>
      </template>

      <div v-if="content" class="prose prose-sm sm:prose-base lg:prose-lg prose-primary dark:prose-invert max-w-none
               leading-relaxed sm:leading-loose
               prose-headings:font-black prose-headings:tracking-tight prose-headings:mt-12 prose-headings:mb-6
               prose-p:mb-8 prose-p:text-gray-600 dark:prose-p:text-gray-300
               prose-a:text-primary-500 prose-a:underline prose-a:underline-offset-4 prose-a:decoration-primary-500/30 hover:prose-a:decoration-primary-500
               prose-li:my-4 prose-ul:my-8 prose-ol:my-8" v-html="content" />

      <div v-else class="flex flex-col items-center justify-center py-20 text-gray-400 italic">
        <UIcon name="i-lucide-scroll" class="size-12 mb-4 opacity-20" />
        <p>{{ $t('common.no_content_available', 'Content is being prepared...') }}</p>
      </div>

      <template #footer>
        <div class="flex flex-col sm:flex-row items-center justify-between gap-4">
          <UButton v-if="!$route.path.includes('/')" to="/" icon="i-lucide-arrow-left" variant="ghost" color="neutral"
            size="sm">
            {{ $t('common.back') }}
          </UButton>
          <div v-if="data.updatedAt"
            class="text-[10px] sm:text-xs text-gray-400 dark:text-gray-500 italic flex items-center gap-1.5">
            <UIcon name="i-lucide-calendar" class="size-3.5" />
            {{ $t('common.last_active', 'Updated') }}: {{ new Date(data.updatedAt).toLocaleDateString() }}
          </div>
        </div>
      </template>
    </UCard>

    <div v-else-if="pending" class="flex-1 flex flex-col items-center justify-center">
      <div class="relative flex items-center justify-center">
        <div class="absolute inset-0 animate-ping size-12 rounded-full bg-primary-500/20" />
        <UIcon name="i-lucide-loader-2" class="animate-spin size-12 text-primary-500 relative" />
      </div>
      <p class="mt-6 text-sm font-medium text-gray-500 animate-pulse tracking-widest uppercase">
        {{ $t('common.loading') }}
      </p>
    </div>

    <UCard v-else-if="error || !data"
      class="w-full max-w-md mx-auto text-center py-12 px-6 shadow-2xl rounded-2xl bg-white dark:bg-gray-900 border-none ring-1 ring-gray-200 dark:ring-gray-800">
      <div
        class="size-20 bg-yellow-50 dark:bg-yellow-900/20 rounded-full flex items-center justify-center mx-auto mb-8">
        <UIcon name="i-lucide-alert-triangle" class="size-10 text-yellow-500" />
      </div>
      <h2 class="text-2xl font-black text-gray-900 dark:text-white mb-4">
        {{ $t('error.page_not_found', '404 - Not Found') }}
      </h2>
      <p class="text-gray-500 dark:text-gray-400 mb-8 max-w-xs mx-auto text-sm leading-relaxed">
        {{ $t('error.page_not_found_desc', "The path you followed might be broken or the page has been moved.") }}
      </p>
      <UButton to="/login" icon="i-lucide-home" color="primary" size="lg" block
        class="rounded-xl font-bold uppercase tracking-wider">
        {{ $t('error.back_to_home', 'Go Home') }}
      </UButton>
    </UCard>
  </div>
</template>

<style scoped>
:deep(.prose h2),
:deep(.prose h3),
:deep(.prose h4) {
  margin-top: 0rem !important;
  margin-bottom: 1.5rem !important;
  font-weight: 700 !important;
  font-size: 1.5rem !important;
}

:deep(.prose p) {
  margin-bottom: 1.5rem !important;
  line-height: 1.8 !important;
}

:deep(.prose ul),
:deep(.prose ol) {
  margin-top: 1.5rem !important;
  margin-bottom: 1.5rem !important;
}

:deep(.prose li) {
  margin-bottom: 0.75rem !important;
}
</style>
