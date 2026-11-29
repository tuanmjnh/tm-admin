<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { fetchPost, loading } = useAdminPost()
const showHistory = ref(false)

const postId = route.params.id as string
const post = ref<Models.Content | null>(null)

onMounted(async () => {
  const data = await fetchPost(postId)
  if (data) post.value = data
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 py-3 px-4 sm:px-6 flex items-center justify-between shrink-0 h-16 sm:h-20">
      <div class="flex items-center justify-between gap-2 truncate">
        <UButton icon="i-lucide-arrow-left" variant="ghost" color="neutral"
          @click="navigateTo(localePath('/content/posts'))" title="Back" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('content.posts_details') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ post ? getLocalizedValue(post.title) : '' }}
            </div>
          </div>
        </div>
      </div>
      <div class="flex gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" class="hidden md:flex" />
        </UTooltip>
        <UButton v-if="post" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
          :to="localePath(`/content/posts/${post._id}/edit`)" class="hidden md:flex" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <div v-if="loading.item && !post" class="space-y-4">
        <USkeleton class="h-8 w-1/3" />
        <USkeleton class="h-64 w-full" />
      </div>
      <LazyContentPostDetails v-else-if="post" :postId="post._id" :item="post" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-0.5 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton v-if="post" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
        :to="localePath(`/content/posts/${post._id}/edit`)" class="flex-1 justify-center" />
    </div>
  </div>
  <LazySharedHistoryModal v-if="postId" v-model="showHistory" :url="`/api/v1/admin/content/posts/${postId}/history`" />
</template>
