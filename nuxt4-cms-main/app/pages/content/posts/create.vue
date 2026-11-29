<script setup lang="ts">
const localePath = useLocalePath()
const { loading: storeLoading, getInitialFormData, savePost } = useAdminPost()
const { initLocalizedField } = useContentLocale()

const form = ref<Models.Content>(getInitialFormData())
const { duplicateState, clearDuplicateData, formatDuplicateTitle } = useDuplicateData()
const { user } = useAuth()

if (duplicateState.value) {
  const source = duplicateState.value
  form.value = {
    ...getInitialFormData(),
    ...source,
    title: formatDuplicateTitle(source.title) || initLocalizedField(),
    excerpt: formatDuplicateTitle(source.excerpt) || initLocalizedField(),
    content: formatDuplicateTitle(source.content) || initLocalizedField(),
    status: 'draft',
    author: user.value?._id || source.author?._id || source.author,
    slug: initLocalizedField(),
    _id: undefined
  }
  clearDuplicateData()
}

const formComponent = ref()

const handleSubmit = async () => {
  const success = await savePost(form.value)
  if (success) await navigateTo(localePath('/content/posts'))
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <!-- <div
      class="absolute w-full top-16 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]"> -->
      <div class="flex items-center w-full md:w-auto gap-2">
        <UButton :to="localePath('/content/posts')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('content.posts') }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
          @click="formComponent?.openSidebar()" class="lg:hidden" />
        <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.create')" :loading="storeLoading.action"
          @click="formComponent?.submit()" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazyContentPosts ref="formComponent" v-model="form" :loading="storeLoading.action" @submit="handleSubmit" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-0.5 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
        @click="formComponent?.openSidebar()" class="flex-1 justify-center" />
      <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.create')" :loading="storeLoading.action"
        @click="formComponent?.submit()" class="flex-1 justify-center" />
    </div>
  </div>
</template>
