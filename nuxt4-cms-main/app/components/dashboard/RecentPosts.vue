<script setup lang="ts">
const props = defineProps<{
  posts: any[]
}>()

const { getLocalizedValue } = useContentLocale()
const { formatDate } = useDateTime()
const localePath = useLocalePath()
const { getFormatIcon, getFormatLabel } = useAdminPost()
</script>

<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex flex-col">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-file-text" class="size-5 text-primary" />
            <h3 class="font-bold tracking-tight text-gray-900 dark:text-white">
              {{ $t('system.recent_posts') }}
            </h3>
          </div>
          <p class="text-xs text-gray-500 font-normal">
            {{ $t('system.recent_posts_desc') }}
          </p>
        </div>
        <UButton :to="localePath('/content/posts')" variant="ghost" color="neutral" size="xs"
          suffix-icon="i-lucide-arrow-right">
          {{ $t('common.view_all') }}
        </UButton>
      </div>
    </template>

    <UScrollArea class="h-[543px] -mx-4 px-4 overflow-y-auto" :ui="{ viewport: 'p-0' }">
      <div class="divide-y divide-gray-100 dark:divide-gray-800">
        <div v-if="!posts?.length" class="p-8 text-center text-gray-500 italic text-sm">
          {{ $t('common.no_data') }}
        </div>
        <div v-for="post in posts" :key="post._id"
          class="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors group cursor-pointer"
          @click="navigateTo(localePath(`/content/posts/${post._id}`))">
          <!-- Thumbnail -->
          <div class="size-10 rounded overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0">
            <NuxtImg v-if="post.thumbnail" :src="getImage(post.thumbnail)" class="w-full h-full object-cover" width="40"
              height="40" />
            <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
              <UIcon name="i-lucide-image" class="size-5" />
            </div>
          </div>

          <div class="flex-1 min-w-0">
            <div
              :class="['text-sm font-semibold truncate group-hover:text-primary transition-colors', post.status === 'draft' ? 'text-gray-500' : '']">
              {{ getLocalizedValue(post.title) || $t('common.no_title') }}
            </div>
            <div class="flex flex-wrap items-center gap-2 mt-1">
              <div class="flex items-center gap-2">
                <UBadge size="xs" variant="soft" :color="post.status === 'published' ? 'success' : 'neutral'"
                  class="font-bold text-[9px]">
                  {{ $t(`common.${post.status}`) }}
                </UBadge>
                <div class="flex items-center gap-1">
                  <UIcon :name="getFormatIcon(post.format)" class="size-3 text-secondary" />
                  <span class="text-[10px] text-gray-400 font-bold tracking-tight">
                    {{ getFormatLabel(post.format) }}
                  </span>
                </div>
              </div>
              <!-- Mobile only date -->
              <div class="flex md:hidden items-center gap-1">
                <UIcon name="i-lucide-calendar" class="size-2.5 opacity-50 text-gray-400" />
                <span class="text-[10px] text-gray-500 font-medium italic">
                  {{ formatDate(post.createdAt) }}
                </span>
              </div>
            </div>
          </div>

          <div class="text-right shrink-0 hidden md:block">
            <span class="text-[10px] text-gray-500 truncate flex items-center gap-1">
              <UIcon name="i-lucide-calendar" class="w-3 h-3 opacity-50" />
              {{ formatDate(post.createdAt) }}
            </span>
          </div>
        </div>
      </div>
    </UScrollArea>
  </UCard>
</template>
