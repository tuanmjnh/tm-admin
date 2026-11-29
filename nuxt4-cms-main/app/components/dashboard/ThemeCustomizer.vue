<script setup lang="ts">
// import { en, vi } from '@nuxt/ui/locale'
// import * as locales from '@nuxt/ui/locale'
// const { locale, setLocale } = useI18n()
// const { contentLocales } = useContentLocale()
// const { locale, setLocale } = useI18n()
// Use Theme Composable
const {
  primary,
  // gray,
  theme,
  radius,
  navbarType,
  direction,
  colors,
  grays,
  radiuses,
  navbarTypes,
  directions,
  // editorType,
  // editorTypes,
  isThemeCustomizerOpen
} = useDashboard()

const side = computed(() => direction.value === 'RTL' ? 'left' : 'right')
onMounted(async () => {
  // Sync body color if set
  // if (appConfig.ui?.colors?.gray) {
  //   document.body.style.setProperty('--color-gray-500', `var(--color-${appConfig.ui.colors.gray}-500)`)
  // }
})

// const availableLocales = computed(() => {
//   return [en, vi]
// })
// const onSetLocale = (value: any) => {
//   setLocale(value)
//   contentLocale.value = value || defaultContentLocale.value
// }
</script>

<template>
  <USlideover v-model:open="isThemeCustomizerOpen" :overlay="false" :side="side" :title="$t('setting.customizer')"
    :description="$t('setting.customize_preview')" :ui="{ header: 'flex items-center justify-between' }">
    <!-- <UButton icon="i-lucide-settings-2" color="neutral" variant="ghost" square @click="isOpen = true" /> -->
    <!-- <template #header>
      <DialogTitle class="sr-only">ThemeCustomizer</DialogTitle>
      <DialogDescription class="sr-only">ThemeCustomizer</DialogDescription>
      <UButton color="neutral" variant="ghost" icon="i-lucide-x" class="-my-1" @click="isThemeCustomizerOpen = false" />
    </template> -->

    <template #body>
      <div class="flex gap-2 justify-end mb-4">
        <!-- Mode -->
        <div class="flex items-center gap-2 rounded-lg bg-gray-100 dark:bg-gray-800 w-full">
          <UButton v-for="mode in ['system', 'light', 'dark']" :key="mode" variant="ghost"
            class="flex-1 flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors border"
            :class="[
              theme === mode
                ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200'
                : 'border-transparent hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
            ]" @click="theme = mode">
            <UIcon :name="mode === 'system'
              ? 'i-lucide-monitor'
              : mode === 'light'
                ? 'i-lucide-sun'
                : 'i-lucide-moon'
              " class="size-4" />
            <span class="hidden md:block capitalize">{{ $t(`setting.modes.${mode.toLowerCase()}`) }}</span>
          </UButton>
        </div>
      </div>
      <USeparator class="mb-3" icon="i-simple-icons-nuxt" :ui="{ icon: 'text-blue-500' }" />
      <div class="space-y-6">
        <!-- Primary Color -->
        <div class="space-y-3">
          <div class="text-sm font-medium text-gray-900 dark:text-white">{{ $t('setting.color_primary') }}</div>
          <div class="grid grid-cols-3 gap-2">
            <UButton v-for="color in colors" :key="color.value" variant="ghost"
              class="flex items-center gap-2 px-2 py-1.5 rounded-md border text-xs font-medium transition-colors"
              :class="[
                primary === color.value
                  ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200 border'
                  : 'border-gray-500/60 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
              ]" @click="primary = color.value">
              <span class="inline-block size-2 rounded-full bg-(--color-light) dark:bg-(--color-dark) truncate" :style="{
                '--color-light': color.value === 'black' ? '#000' : `var(--color-${color.value}-500)`,
                '--color-dark': color.value === 'black' ? '#fff' : `var(--color-${color.value}-400)`
              }" />
              <span class="truncate text-[9px] md:text-xs">
                {{ $t(`setting.colors.${color.value.toLowerCase()}`) }}
              </span>
            </UButton>
          </div>
        </div>
        <!-- Neutral Color -->
        <!-- <div class="space-y-3">
            <div class="text-sm font-medium text-gray-900 dark:text-white">{{ $t('setting.neutral') }}</div>
            <div class="grid grid-cols-3 gap-2">
              <UButton v-for="g in grays" :key="g.value" variant="ghost"
                class="flex items-center gap-2 px-2 py-1.5 rounded-md border text-xs font-medium transition-colors"
                :class="[
                  gray === g.value
                    ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200'
                    : 'border-gray-500/60 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
                ]" @click="gray = g.value">
                <span class="inline-block size-2 rounded-full bg-(--color-light) dark:bg-(--color-dark)" :style="{
                  '--color-light': `var(--color-${g.value}-500)`,
                  '--color-dark': `var(--color-${g.value}-400)`
                }" />
                {{ $t(`setting.grays.${g.value.toLowerCase()}`) }}
              </UButton>
            </div>
          </div> -->
        <!-- Radius -->
        <div class="space-y-3">
          <div class="text-sm font-medium text-gray-900 dark:text-white">{{ $t('setting.radius') }}</div>
          <div class="grid grid-cols-5 gap-2">
            <UButton v-for="r in radiuses" :key="r" variant="ghost"
              class="flex items-center justify-center px-2 py-1.5 rounded-md border text-xs font-medium transition-colors"
              :class="[
                radius === r
                  ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200'
                  : 'border-gray-500/60 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
              ]" @click="radius = r">
              {{ r }}
            </UButton>
          </div>
        </div>
      </div>

      <USeparator class="mb-3 mt-3" icon="i-simple-icons-nuxt" :ui="{ icon: 'text-blue-500' }" />

      <!-- Layout Section -->
      <div class="space-y-3">
        <div class="text-sm font-medium text-gray-900 dark:text-white">{{ $t('setting.navbar_type') }}</div>
        <div class="grid grid-cols-3 gap-2">
          <UButton v-for="type in navbarTypes" :key="type" variant="ghost"
            class="px-2 py-1.5 rounded-md border text-xs font-medium transition-colors text-center" :class="[
              navbarType === type
                ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200'
                : 'border-gray-500/60 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
            ]" @click="navbarType = type">
            {{ $t('setting.navbars.' + type.toLowerCase()) }}
          </UButton>
        </div>
      </div>

      <div class="space-y-3 mt-4">
        <div class="text-sm font-medium text-gray-900 dark:text-white">{{ $t('setting.direction') }}</div>
        <div class="grid grid-cols-2 gap-2">
          <UButton v-for="dir in directions" :key="dir" variant="ghost"
            class="px-2 py-1.5 rounded-md border text-xs font-medium transition-colors text-center" :class="[
              direction === dir
                ? 'border-primary-500/50 bg-primary-50 dark:bg-primary-950/20 text-primary-700 dark:text-primary-200'
                : 'border-gray-500/60 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
            ]" @click="direction = dir">
            {{ $t('setting.directions.' + dir.toLowerCase()) }}
          </UButton>
        </div>
      </div>
    </template>
  </USlideover>
</template>
