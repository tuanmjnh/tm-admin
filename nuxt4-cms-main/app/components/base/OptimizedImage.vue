<template>
  <div :class="containerClass">
    <NuxtImg v-if="src" :src="optimizedSrc" :alt="alt" :width="width" :height="height"
      :loading="lazy ? 'lazy' : 'eager'" :placeholder="placeholder" :class="imageClass" :sizes="sizes"
      :quality="quality" :format="format" @load="handleLoad" @error="handleError" />
    <div v-else-if="showPlaceholder" :class="placeholderClass">
      <UIcon name="i-lucide-image" class="w-8 h-8 text-gray-400" />
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  src?: string | object | null
  alt?: string
  width?: number | string
  height?: number | string
  lazy?: boolean
  placeholder?: boolean | string
  containerClass?: string
  imageClass?: string
  placeholderClass?: string
  sizes?: string
  quality?: number
  format?: 'webp' | 'avif' | 'jpg' | 'png' | 'auto'
  showPlaceholder?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  alt: '',
  lazy: true,
  placeholder: true,
  containerClass: 'relative overflow-hidden',
  imageClass: 'w-full h-full object-cover transition-opacity duration-300',
  placeholderClass: 'w-full h-full flex items-center justify-center bg-gray-100 dark:bg-gray-800',
  quality: 80,
  format: 'auto',
  showPlaceholder: true
})

const emit = defineEmits<{
  load: [event: Event]
  error: [event: Event]
}>()

const isLoaded = ref(false)
const hasError = ref(false)

/**
 * Optimize image source
 * Handle both string URLs and object formats (Cloudinary, etc)
 */
const optimizedSrc = computed(() => {
  const url = getImage(props.src)
  if (!url) return ''

  // Check if it's a Cloudinary URL and add transformations
  if (url.includes('cloudinary.com')) {
    const transformations = []
    if (props.width) transformations.push(`w_${props.width}`)
    if (props.height) transformations.push(`h_${props.height}`)
    transformations.push('f_auto') // Auto format
    transformations.push(`q_${props.quality}`) // Quality
    transformations.push('c_limit') // Limit to max dimensions

    const parts = url.split('/upload/')
    if (parts.length === 2) {
      return `${parts[0]}/upload/${transformations.join(',')}/${parts[1]}`
    }
  }

  return url
})

const handleLoad = (event: Event) => {
  isLoaded.value = true
  emit('load', event)
}

const handleError = (event: Event) => {
  hasError.value = true
  emit('error', event)
}
</script>

<style scoped>
/* Fade in animation when image loads */
img {
  opacity: 0;
  animation: fadeIn 0.3s ease-in forwards;
}

@keyframes fadeIn {
  to {
    opacity: 1;
  }
}

/* Blur placeholder effect */
img[loading="lazy"] {
  filter: blur(10px);
  transition: filter 0.3s;
}

img[loading="lazy"].loaded {
  filter: blur(0);
}
</style>
