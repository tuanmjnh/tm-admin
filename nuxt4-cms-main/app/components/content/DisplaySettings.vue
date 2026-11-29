<script setup lang="ts">
const { t } = useI18n()
const { templateOptions } = useAdminPage()

const props = defineProps<{
  items: { id: string; label: string }[]
  template?: string
  type?: 'page' | 'post' | 'item' | 'project' | 'service'
  modelValue: {
    flags: string[]
    priority: number
    showOnHome: boolean
  }
}>()
const emit = defineEmits(['update:modelValue', 'update:template'])
const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})
</script>

<template>
  <UCard>
    <template #header>
      <h3 class="font-bold">{{ $t('common.display_settings') }}</h3>
    </template>
    <div class="space-y-4">
      <UFormField v-if="type == 'page'" :label="$t('common.template')">
        <USelect :model-value="template" :items="templateOptions" class="w-full" :placeholder="$t('common.select')"
          @update:model-value="(v) => emit('update:template', v)" />
      </UFormField>
      <UFormField :label="$t('common.mark')" :description="$t('common.mark_desc')">
        <USelectMenu v-model="form.flags" value-key="id" :items="items" multiple
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
          :placeholder="$t('common.select')" class="w-full">
          <!-- <template #label>
            <span v-if="form.flags.length" class="truncate">
              {{form.flags.map(f => $t(`common.${f}`)).join(', ')}}
            </span>
            <span v-else class="text-gray-400 dark:text-gray-500">
              {{ $t('common.select') }}
            </span>
          </template> -->
          <!-- <template #item-label="{ item }">
            <span>{{ $t(`common.${item}`) }}</span>
          </template> -->
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>
      <UFormField :label="$t('common.priority')" :help="$t('common.priority_desc')">
        <UInput v-model="form.priority" type="number" class="w-full" :placeholder="$t('common.priority')" />
      </UFormField>
      <UCheckbox v-model="form.showOnHome" :label="$t('common.show_on_home')" />
    </div>
  </UCard>
</template>
