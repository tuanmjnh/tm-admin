<script setup lang="ts">
const props = defineProps<{
  src?: string | any
  size?: string
  customStyle?: any
  class?: any
  innerClass?: string
}>()

const instanceId = useId()
const resolvedSrc = computed(() => getImage(props.src))
const displayType = computed(() => detectDisplayType(resolvedSrc.value))

const cleanedSrc = computed(() => {
  if (displayType.value === 'image') {
    return cleanImageUrl(resolvedSrc.value)
  }
  return resolvedSrc.value
})

const sanitizedSvg = computed(() => {
  if (displayType.value === 'svg') {
    const prefix = `mv-${instanceId.replace(/[^a-zA-Z0-9_-]/g, '')}`
    return sanitizeSvg(resolvedSrc.value, prefix)
  }
  return ''
})
</script>

<template>
  <div v-if="resolvedSrc" :class="[
    'flex items-center justify-center shrink-0 overflow-hidden',
    size || 'size-8',
    props.class
  ]" :style="customStyle">
    <template v-if="displayType === 'svg'">
      <div v-html="sanitizedSvg" :class="[
        'w-full h-full flex items-center justify-center text-current [&>svg]:w-full [&>svg]:h-full [&>svg]:block',
        innerClass
      ]" />
    </template>

    <template v-else-if="displayType === 'image'">
      <img v-if="isSpecialImage(cleanedSrc)" :src="ensureForwardSlash(cleanedSrc)"
        :class="['w-full h-full object-contain', innerClass]" />
      <NuxtImg v-else :src="cleanedSrc" :class="['w-full h-full object-contain', innerClass]" />
    </template>

    <template v-else>
      <UIcon :name="resolvedSrc" :class="['w-full h-full text-current', innerClass]" />
    </template>
  </div>
</template>
