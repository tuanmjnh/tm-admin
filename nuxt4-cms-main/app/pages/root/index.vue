<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const { user } = useAuth()
const toast = useToast()

onMounted(() => {
  if (!user.value?.isRoot) {
    navigateTo(localePath('/'))
  }
})

interface Feature {
  title: string
  description: string
  icon: string
  to?: string
  action?: string
  color: string
}

const features: Feature[] = [
  {
    title: 'root.seed.title',
    description: 'root.seed.description',
    icon: 'i-lucide-database',
    to: localePath('/root/seed'),
    color: 'primary'
  },
  {
    title: 'root.recalc.title',
    description: 'root.recalc.description',
    icon: 'i-lucide-refresh-cw',
    to: localePath('/root/recalc'),
    action: 'recalc',
    color: 'warning'
  }
]

const loading = ref(false)

const handleRecalc = async () => {
  loading.value = true
  try {
    const res = await $api<IApiResponse<any>>('/api/v1/root/recalc')
    toast.add({
      title: t('common.success'),
      description: t('root.recalc.success_desc', {
        c: res.data.contentCategories,
        i: res.data.itemCategories,
        p: res.data.contents,
        it: res.data.items
      }),
      color: 'success'
    })
  } catch (err: any) {
    toast.add({ title: t('common.error'), description: err.message, color: 'error' })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0 bg-transparent text-gray-900 dark:text-gray-100">
    <!-- Header with Glassmorphism -->
    <div
      class="sticky top-0 z-20 py-6 px-4 sm:px-8 bg-white/5 dark:bg-gray-900/5 backdrop-blur-xl border-b border-gray-200/50 dark:border-gray-800/50">
      <div class="flex flex-col gap-2">
        <h1 class="text-3xl font-black tracking-tighter uppercase italic text-primary-500 flex items-center gap-3">
          <UIcon name="i-lucide-shield-check" class="w-8 h-8" />
          {{ t('root.title') }}
        </h1>
        <p class="text-sm text-gray-500 font-medium">
          {{ t('root.description') }}
        </p>
      </div>
    </div>

    <!-- Content Area -->
    <div class="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8">
      <!-- Feature Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div v-for="feat in features" :key="feat.title">
          <ULink v-if="feat.to" :to="feat.to"
            class="group block p-6 h-full transition-all duration-300 transform bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl hover:border-primary-500/50 hover:shadow-2xl hover:shadow-primary-500/10 hover:-translate-y-1 overflow-hidden relative">
            <div
              class="absolute -right-4 -top-4 w-24 h-24 bg-primary-500/5 rounded-full blur-2xl group-hover:bg-primary-500/10 transition-colors" />

            <UIcon :name="feat.icon"
              class="w-10 h-10 mb-4 transition-colors text-gray-400 group-hover:text-primary-500" />
            <h3 class="text-xl font-bold mb-2 group-hover:text-primary-500 transition-colors">{{ t(feat.title) }}</h3>
            <p class="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">{{ t(feat.description) }}</p>
          </ULink>

          <div v-else @click="feat.action === 'recalc' ? handleRecalc() : null"
            class="group p-6 h-full cursor-pointer transition-all duration-300 transform bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl hover:border-warning-500/50 hover:shadow-2xl hover:shadow-warning-500/10 hover:-translate-y-1 overflow-hidden relative">
            <div
              class="absolute -right-4 -top-4 w-24 h-24 bg-warning-500/5 rounded-full blur-2xl group-hover:bg-warning-500/10 transition-colors" />

            <UIcon :name="feat.icon" :class="[loading && feat.action === 'recalc' ? 'animate-spin' : '']"
              class="w-10 h-10 mb-4 transition-colors text-gray-400 group-hover:text-warning-500" />
            <h3 class="text-xl font-bold mb-2 group-hover:text-warning-500 transition-colors">{{ t(feat.title) }}</h3>
            <p class="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">{{ t(feat.description) }}</p>

            <div v-if="loading && feat.action === 'recalc'" class="mt-4">
              <UProgress size="xs" color="warning" animation="carousel" />
            </div>
          </div>
        </div>
      </div>

      <!-- Warning Section -->
      <div class="p-6 bg-error-50 dark:bg-error-950/20 border border-error-200/50 dark:border-error-800/50 rounded-2xl">
        <div class="flex items-start gap-4 text-error-600 dark:text-error-400">
          <UIcon name="i-lucide-alert-triangle" class="w-6 h-6 shrink-0 mt-1" />
          <div class="space-y-1">
            <h4 class="font-bold text-lg uppercase tracking-wider">{{ t('root.safety_title') }}</h4>
            <p class="text-sm opacity-80 leading-relaxed">
              {{ t('root.safety_desc') }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
