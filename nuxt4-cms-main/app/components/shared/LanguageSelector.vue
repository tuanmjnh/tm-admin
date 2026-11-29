<script setup lang="ts">
const props = defineProps<{
  locales?: any[]
  modelValue?: string
  class?: string
  hideTitle?: boolean
  variant?: 'default' | 'icon'
}>()
const emit = defineEmits(['update:modelValue'])

const { contentLocales, contentLocale } = useContentLocale()
const items = computed(() => props.locales || contentLocales.value)

// Use provided modelValue or fall back to global store state
const selected = computed({
  get: () => props.modelValue !== undefined ? props.modelValue : contentLocale.value,
  set: (val: string) => {
    if (props.modelValue !== undefined) {
      emit('update:modelValue', val)
    } else {
      contentLocale.value = val
    }
  }
})

const dropdownItems = computed(() => [
  items.value.map((item: any) => ({
    label: item.label,
    code: item.code,
    onClick: () => {
      selected.value = item.code
    }
  }))
])
</script>

<template>
  <template v-if="items.length > 1">
    <!-- Icon Variant: Dropdown Menu -->
    <div v-if="variant === 'icon'" :class="['flex items-center gap-1', props.class]">
      <UDropdownMenu :items="dropdownItems">
        <UTooltip :text="$t('content.language')">
          <UButton color="primary" variant="solid" :padded="false"
            class="flex items-center justify-center text-[10px] font-bold rounded uppercase text-white w-6 h-6">
            {{ selected }}
          </UButton>
        </UTooltip>
        <template #item="{ item }">
          <div class="flex items-center gap-2 justify-between w-full">
            <span :class="{ 'text-primary-500': item.code === selected }">{{ item.label }}</span>
            <span
              class="flex items-center justify-center w-5 h-5 text-[10px] font-bold rounded bg-primary-100 dark:bg-primary-900 text-white uppercase">
              {{ item.code }}
            </span>
          </div>
        </template>
      </UDropdownMenu>
      <!-- Info Icon Popover -->
      <UPopover mode="click">
        <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" :padded="false" class="p-0.5" />
        <template #content>
          <div class="p-3 text-sm text-gray-500 dark:text-gray-400 whitespace-pre-line">
            {{ $t('content.language_desc') }}
          </div>
        </template>
      </UPopover>
    </div>

    <div v-else :class="class">
      <div v-if="!hideTitle" class="flex items-center justify-between mb-1">
        <div class="flex items-center gap-1">
          <label class="text-sm font-medium text-gray-700 dark:text-gray-200">{{ $t('content.language') }}</label>
          <UPopover mode="click">
            <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" :padded="false" class="p-0.5" />
            <template #content>
              <div class="p-3 text-sm text-gray-500 dark:text-gray-400 whitespace-pre-line">
                {{ $t('content.language_desc') }}
              </div>
            </template>
          </UPopover>
        </div>
      </div>
      <div class="flex items-center gap-1">
        <!-- Default Variant: Native Select -->
        <UTooltip :text="$t('content.language')" class="flex-1">
          <USelect v-model="selected" :items="items" labelKey="label" valueKey="code" class="w-full">
            <template #leading="{ modelValue, ui }">
              <div class="flex items-center gap-2">
                <span class="font-bold uppercase text-primary-500">{{ modelValue }}</span>
              </div>
            </template>
            <template #item="{ item }">
              <div class="flex items-center gap-2">
                <span class="font-bold uppercase text-primary-500">{{ item.code }}</span>
                <span>{{ item.label }}</span>
              </div>
            </template>
          </USelect>
        </UTooltip>
        <!-- Info Icon for hideTitle case -->
        <UPopover v-if="hideTitle" mode="click">
          <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" :padded="false" class="p-1" />
          <template #content>
            <div class="p-3 text-sm text-gray-500 dark:text-gray-400 whitespace-pre-line">
              {{ $t('content.language_desc') }}
            </div>
          </template>
        </UPopover>
      </div>
    </div>
  </template>
</template>
