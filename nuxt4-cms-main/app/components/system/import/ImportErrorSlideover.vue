<script setup lang="ts">
import type { ImportError } from '~/composables/system/useAdminImport'

const props = defineProps<{
  errors: ImportError[]
}>()

const isOpen = defineModel<boolean>({ default: false })
const { t } = useI18n()
</script>

<template>
  <LazyBaseResponsiveSlideover v-model="isOpen" :title="t('common.error_log')" icon="i-lucide-alert-circle">
    <template #body>
      <UScrollArea v-if="isOpen && errors && errors.length > 0" :items="errors"
        :virtualize="{ estimateSize: 84, skipMeasurement: true }" class="h-[calc(100vh-140px)] px-1">
        <template #default="{ item: err }">
          <div class="p-3 mb-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border-l-4 transition-all hover:scale-[1.01]"
            :class="err.severity === 'error' ? 'border-error-500' : 'border-warning-500'">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider opacity-60">
                Row {{ err.row }} • {{ err.field }}
              </span>
              <UBadge :color="err.severity === 'error' ? 'error' : 'warning'" size="xs" variant="soft"
                class="capitalize">
                {{ err.severity }}
              </UBadge>
            </div>
            <p class="text-sm font-medium">{{ err.message }}</p>
          </div>
        </template>
      </UScrollArea>
      <div v-else class="flex flex-col items-center justify-center py-12 text-gray-400">
        <UIcon name="i-lucide-check-circle" class="w-12 h-12 mb-2 opacity-20" />
        <p>{{ t('common.no_errors_found') }}</p>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
