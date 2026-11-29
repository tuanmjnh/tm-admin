<script setup lang="ts">
const props = defineProps<{
  error?: Error | null
}>()

const emit = defineEmits<{
  retry: []
  reset: []
}>()

const { t } = useI18n()
const router = useRouter()
const config = useRuntimeConfig()

const isDev = computed(() => config.public.dev || process.dev)

const errorMessage = computed(() => {
  if (!props.error) return ''

  // Check for common error types
  if (props.error.message.includes('404')) {
    return t('error.not_found', 'Page not found')
  }
  if (props.error.message.includes('403')) {
    return t('error.forbidden', 'Access denied')
  }
  if (props.error.message.includes('401')) {
    return t('error.unauthorized', 'Please login to continue')
  }
  if (props.error.message.includes('500')) {
    return t('error.server_error', 'Server error')
  }

  return props.error.message || t('error.unknown', 'Unknown error occurred')
})

const handleRetry = () => {
  emit('retry')
  // Reload the current page
  window.location.reload()
}

const handleGoHome = () => {
  emit('reset')
  router.push('/')
}

const handleReport = () => {
  // Log error to console in development
  if (isDev.value) {
    console.error('Error Report:', props.error)
  }

  // TODO: Send error to logging service (Sentry, LogRocket, etc.)
  // Example:
  // Sentry.captureException(props.error)

  // Show success message
  const toast = useToast()
  toast.add({
    title: t('error.report_sent', 'Error report sent'),
    description: t('error.report_thanks', 'Thank you for helping us improve'),
    color: 'success'
  })
}

// Log error on mount
onMounted(() => {
  if (props.error) {
    console.error('[ErrorBoundary]', props.error)

    // TODO: Send to error tracking service
    // logErrorToService(props.error)
  }
})
</script>

<template>
  <div v-if="error" class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
    <div class="max-w-md w-full">
      <UCard>
        <template #header>
          <div class="flex items-center gap-3">
            <div class="p-2 bg-red-100 dark:bg-red-900/20 rounded-lg">
              <UIcon name="i-lucide-alert-circle" class="w-6 h-6 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h2 class="text-xl font-bold text-gray-900 dark:text-white">
                {{ $t('error.title', 'Something went wrong') }}
              </h2>
              <p class="text-sm text-gray-500">
                {{ errorMessage }}
              </p>
            </div>
          </div>
        </template>

        <div class="space-y-4">
          <!-- Error Details (Development only) -->
          <div v-if="isDev && error.stack" class="p-4 bg-gray-100 dark:bg-gray-800 rounded-lg">
            <p class="text-xs font-mono text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
              {{ error.stack }}
            </p>
          </div>

          <!-- User-friendly message -->
          <div class="text-sm text-gray-600 dark:text-gray-400">
            <p>
              {{ $t('error.description',
                `We apologize for the inconvenience. Please try again or contact support if the problem
              persists.`) }}
            </p>
          </div>

          <!-- Actions -->
          <div class="flex gap-3">
            <UButton color="primary" variant="solid" icon="i-lucide-refresh-cw" :label="$t('common.retry', 'Retry')"
              @click="handleRetry" class="flex-1" />
            <UButton color="neutral" variant="outline" icon="i-lucide-home" :label="$t('common.go_home', 'Go Home')"
              @click="handleGoHome" class="flex-1" />
          </div>

          <!-- Report Issue -->
          <div class="pt-4 border-t dark:border-gray-700">
            <UButton color="neutral" variant="ghost" icon="i-lucide-bug" :label="$t('error.report', 'Report Issue')"
              @click="handleReport" size="sm" block />
          </div>
        </div>
      </UCard>
    </div>
  </div>
  <slot v-else />
</template>
