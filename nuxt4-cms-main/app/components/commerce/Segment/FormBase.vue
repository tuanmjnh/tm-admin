<script setup lang="ts">
import type { z } from 'zod'
import type { FormSubmitEvent } from '#ui/types'
const props = defineProps<{
  segment?: any
  description?: string
}>()
const emit = defineEmits(['submit'])
const { schema } = useAdminCustomerSegment()
const formRef = ref()

type Schema = z.output<typeof schema>

const state = reactive<any>({
  title: '',
  code: '',
  description: '',
  defaultDiscountPercent: 0,
  freeShipping: false,
  thumbnail: null,
  autoJoinCriteria: {
    minSpent: 0,
    minOrders: 0
  }
})

// Watch segment to populate state
watch(() => props.segment, (segment) => {
  if (segment) {
    state.title = segment.title || ''
    state.code = segment.code || ''
    state.description = segment.description || ''
    state.defaultDiscountPercent = segment.defaultDiscountPercent || 0
    state.freeShipping = segment.freeShipping || false
    state.thumbnail = segment.thumbnail || null
    state.autoJoinCriteria = {
      minSpent: segment.autoJoinCriteria?.minSpent || 0,
      minOrders: segment.autoJoinCriteria?.minOrders || 0
    }
  } else {
    // Reset
    state.title = ''
    state.code = ''
    state.description = ''
    state.defaultDiscountPercent = 0
    state.freeShipping = false
    state.thumbnail = null
    state.autoJoinCriteria = {
      minSpent: 0,
      minOrders: 0
    }
  }
}, { immediate: true })

const onSubmit = (event: FormSubmitEvent<Schema>) => {
  emit('submit', event.data)
}

const onFormError = (event: any) => {
  event.errors = {
    title: 'common.title',
    code: 'common.code',
    description: 'common.description'
  }
}

const onCodeInput = (val: string) => {
  state.code = val.toUpperCase().replace(/\s+/g, '_')
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" class="flex flex-col h-full overflow-hidden" @submit="onSubmit">
    <div class="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-5 gap-6">
        <!-- Right Column: Thumbnail -->
        <div class="md:col-span-2 flex flex-col justify-start">
          <UFormField :label="$t('common.thumbnail')" name="thumbnail">
            <div class="flex items-center justify-center w-full">
              <LazyMediaGallery v-model="state.thumbnail" size="185px" :multiple="false" accept="image/*"
                :dropText="$t('common.thumbnail')" />
            </div>
          </UFormField>
        </div>
        <!-- Left Column: Basic Info -->
        <div class="md:col-span-3 space-y-5">
          <UFormField :label="$t('common.name')" name="title" required :hint="`${state.title?.length || 0}/100`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="state.title" :placeholder="$t('common.title')" class="w-full" :maxlength="100"
              v-format-text:first />
          </UFormField>
          <LazyInputsInputFormat v-model="state.code" @input="onCodeInput(state.code)" :placeholder="$t('common.code')"
            defaultFormat="upper" class="w-full" :label="$t('common.code')" name="code" required :maxlength="50"
            :hint="`${state.code?.length || 0}/50`" :ui="{ hint: 'text-[9px]' }" />
          <UFormField :label="$t('common.description')" name="description"
            :hint="`${state.description?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
            <UTextarea v-model="state.description" :rows="3" :placeholder="$t('common.description')" class="w-full"
              :maxlength="255" v-format-text:first />
          </UFormField>
        </div>
      </div>
      <USeparator :label="$t('common.settings')" />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UFormField :label="$t('customers.discount_percent')" name="defaultDiscountPercent">
          <UInput v-model="state.defaultDiscountPercent" type="number" min="0" max="100" class="w-full">
            <template #trailing>
              <span class="text-gray-500">%</span>
            </template>
          </UInput>
        </UFormField>
        <UFormField :label="$t('customers.free_shipping')" name="freeShipping"
          class="flex flex-row items-center justify-between p-2 rounded-md">
          <!-- <span class="text-sm/6 font-medium">{{ $t('customers.free_shipping') }}</span> -->
          <USwitch v-model="state.freeShipping" />
        </UFormField>
      </div>
      <USeparator :label="$t('customers.auto_join')" />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UFormField :label="$t('customers.min_spent')" name="autoJoinCriteria.minSpent">
          <UInput v-model="state.autoJoinCriteria.minSpent" type="number" min="0" class="w-full" />
        </UFormField>
        <UFormField :label="$t('customers.min_orders')" name="autoJoinCriteria.minOrders">
          <UInput v-model="state.autoJoinCriteria.minOrders" type="number" min="0" class="w-full" />
        </UFormField>
      </div>
    </div>
  </UForm>
</template>
