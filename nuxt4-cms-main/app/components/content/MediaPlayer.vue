<script setup lang="ts">
/**
 * @file MediaPlayer.vue
 * @description A unified player for video, audio, and embedded media.
 */

const props = defineProps<{
  type?: 'video' | 'audio' | 'iframe' | 'embed' | string
  url?: string
  autoplay?: boolean
  hideControls?: boolean
}>()

const isYoutube = computed(() => props.type === 'video' && (props.url?.includes('youtube.com') || props.url?.includes('youtu.be')))
const isVimeo = computed(() => props.type === 'video' && props.url?.includes('vimeo.com'))
const isFacebook = computed(() => props.type === 'video' && (props.url?.includes('facebook.com') || props.url?.includes('fb.watch')))
const isTiktok = computed(() => props.type === 'video' && props.url?.includes('tiktok.com'))
const isDailyMotion = computed(() => props.type === 'video' && (props.url?.includes('dailymotion.com') || props.url?.includes('dai.ly')))
const isSoundCloud = computed(() => props.type === 'audio' && props.url?.includes('soundcloud.com'))

// The shared helper functions are auto-imported
</script>

<template>
  <div class="media-player w-full h-full relative overflow-hidden bg-black flex items-center justify-center">
    <!-- Video / Iframe / Embed -->
    <template v-if="type === 'video' || type === 'iframe' || type === 'embed'">
      <div class="w-full aspect-video h-full flex items-center justify-center relative">
        <!-- Youtube -->
        <template v-if="isYoutube">
          <iframe :src="getYoutubeEmbedUrl(url || '')" class="w-full h-full" frameborder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen />
        </template>

        <!-- Vimeo -->
        <template v-else-if="isVimeo">
          <iframe :src="getVimeoEmbedUrl(url || '')" class="w-full h-full" frameborder="0"
            allow="autoplay; fullscreen; picture-in-picture" allowfullscreen />
        </template>

        <!-- Facebook -->
        <template v-else-if="isFacebook">
          <iframe :src="getFacebookEmbedUrl(url || '')" class="w-full h-full" frameborder="0"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen />
        </template>

        <!-- TikTok -->
        <template v-else-if="isTiktok">
          <iframe :src="getTiktokEmbedUrl(url || '')" class="w-full h-full" frameborder="0"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen />
        </template>

        <!-- DailyMotion -->
        <template v-else-if="isDailyMotion">
          <iframe :src="getDailyMotionEmbedUrl(url || '')" class="w-full h-full" frameborder="0"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen />
        </template>

        <!-- Direct Video File -->
        <template v-else-if="type === 'video' && url">
          <video :key="url" :controls="!hideControls" :autoplay="autoplay"
            class="w-full h-full max-h-[80vh] mx-auto object-contain" crossorigin="anonymous">
            <source :src="url">
            {{ $t('common.no_support') }}
          </video>
        </template>

        <!-- Generic Iframe or Embed Code -->
        <template v-else-if="url">
          <!-- If it looks like HTML, render as HTML, else as Iframe src -->
          <div v-if="url.includes('<iframe') || url.includes('<script') || url.includes('<div')" v-html="url"
            class="w-full h-full flex justify-center items-center" />
          <iframe v-else :src="url" class="w-full h-full border-0 absolute inset-0" />
        </template>

        <div v-else class="p-4 text-gray-500 text-sm italic">{{ $t('common.no_url') }}</div>
      </div>
    </template>

    <template v-else-if="type === 'audio'">
      <div
        :class="['w-full flex flex-col items-center justify-center transition-all duration-500', isSoundCloud ? 'bg-black min-h-[160px] h-full' : 'bg-gray-950/80']">
        <!-- SoundCloud -->
        <template v-if="isSoundCloud">
          <iframe :src="getSoundCloudEmbedUrl(url || '')" class="w-full h-full border-0" frameborder="0"
            allow="autoplay" />
        </template>

        <!-- Direct Audio File -->
        <template v-else-if="url">
          <div class="flex items-center gap-3 w-full bg-black/40 p-2.5">
            <div class="w-10 h-10 shrink-0 rounded-xl bg-primary/20 flex items-center justify-center">
              <UIcon name="i-lucide-music" class="w-5 h-5 text-primary" />
            </div>
            <div class="flex-1 min-w-0">
              <audio :key="url" :controls="!hideControls" :autoplay="autoplay"
                class="w-full h-8 opacity-80 hover:opacity-100 transition-opacity" crossorigin="anonymous">
                <source :src="url">
                {{ $t('common.no_support') }}
              </audio>
            </div>
          </div>
        </template>

        <div v-else class="text-gray-500 text-xs italic">{{ $t('common.no_url') }}</div>
      </div>
    </template>

    <!-- Fallback / Embed Code -->
    <template v-else>
      <div v-if="url" v-html="url" class="w-full h-full flex items-center justify-center overflow-auto bg-gray-900" />
      <div v-else class="p-4 text-gray-500 text-sm italic">{{ $t('common.no_url') }}</div>
    </template>
  </div>
</template>

<style scoped>
.media-player :deep(iframe),
.media-player :deep(video),
.media-player :deep(audio) {
  max-width: 100%;
}
</style>
