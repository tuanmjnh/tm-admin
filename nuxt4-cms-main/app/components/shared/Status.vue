<script setup lang="ts">
const props = defineProps<{
  type: string
  value: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  variant?: 'solid' | 'outline' | 'soft' | 'subtle' | 'none'
  withDot?: boolean
  withPing?: boolean
  hideLabel?: boolean
}>()

const { getStatus } = useAppStatus()
const appConfig = useAppConfig()

const status = computed(() => {
  return getStatus(props.type, props.value)
})

// Map color tokens for raw tailwind classes
// Syncing with app.config.ts colors
const colorBase = computed(() => {
  const color = status.value.color as string
  const uiColors = (appConfig.ui?.colors as any) || {}
  return uiColors[color] || color || 'gray'
})

// Explicit mapping to ensure Tailwind compiler catches these classes
const dotColorClass = computed(() => {
  const color = colorBase.value
  const map: Record<string, string> = {
    primary: 'bg-primary-500',
    secondary: 'bg-indigo-500',
    success: 'bg-teal-500',
    info: 'bg-cyan-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
    green: 'bg-green-500',
    teal: 'bg-teal-500',
    red: 'bg-red-500',
    yellow: 'bg-yellow-500',
    blue: 'bg-blue-500',
    indigo: 'bg-indigo-500',
    cyan: 'bg-cyan-500',
    slate: 'bg-slate-500',
    gray: 'bg-gray-500'
  }
  return map[color] || 'bg-gray-500'
})

const pingColorClass = computed(() => {
  const color = colorBase.value
  const map: Record<string, string> = {
    primary: 'bg-primary-400',
    secondary: 'bg-indigo-400',
    success: 'bg-teal-400',
    info: 'bg-cyan-400',
    warning: 'bg-yellow-400',
    error: 'bg-red-400',
    green: 'bg-green-400',
    teal: 'bg-teal-400',
    red: 'bg-red-400',
    yellow: 'bg-yellow-400',
    blue: 'bg-blue-400',
    indigo: 'bg-indigo-400',
    cyan: 'bg-cyan-400',
    slate: 'bg-slate-400',
    gray: 'bg-gray-400'
  }
  return map[color] || 'bg-gray-400'
})
</script>

<template>
  <div v-if="variant === 'none'" class="flex items-center gap-2">
    <div v-if="withDot" class="flex items-center">
      <span class="relative flex h-2 w-2">
        <span v-if="withPing"
          class="absolute inline-flex h-full w-full rounded-full opacity-75 animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite]"
          :class="pingColorClass" />
        <span class="relative inline-flex rounded-full h-2 w-2" :class="dotColorClass" />
      </span>
    </div>
    <span v-if="!hideLabel" class="text-sm font-medium text-gray-700 dark:text-gray-300">
      {{ status.label }}
    </span>
  </div>
  <UBadge v-else :color="status.color" :size="size" :variant="variant as any" class="gap-1.5 px-2">
    <div v-if="withDot" class="flex items-center">
      <span class="relative flex h-1.5 w-1.5">
        <span v-if="withPing"
          class="absolute inline-flex h-full w-full rounded-full opacity-75 animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite]"
          :class="pingColorClass" />
        <span class="relative inline-flex rounded-full h-1.5 w-1.5" :class="dotColorClass" />
      </span>
    </div>
    <span v-if="!hideLabel">
      {{ status.label }}
    </span>
  </UBadge>
</template>
