<script setup lang="ts">
const { t } = useI18n()
const props = defineProps<{
  modelValue: Partial<Models.Warehouse>
  isEditing: boolean
  loading?: boolean
  schema: any
  validate: any
}>()

const emit = defineEmits(['update:modelValue', 'submit'])

const form = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const formRef = ref()
defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="form" :validate="validate" :validate-on="['blur', 'change', 'input']"
    :validate-on-input-delay="500" class="space-y-4" @submit="emit('submit')">
    <div class="flex items-end justify-between gap-3">
      <div class="flex flex-col w-full gap-3">
        <UFormField :label="t('common.title')" name="title" required :ui="{ hint: 'text-[9px]' }"
          :hint="`${form.title?.length || 0}/100`">
          <UInput v-model="form.title" v-format-text:first class="w-full" :maxlength="100"
            aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
        </UFormField>

        <LazyInputsCodeInput v-model="form.code" :label="t('common.code')" name="code" required
          prefix="WH-" :source-title="form.title" />

        <UFormField :label="t('common.phone')" name="phone" :ui="{ hint: 'text-[9px]' }"
          :hint="`${form.phone?.length || 0}/15`">
          <UInput v-model="form.phone" v-format-text class="w-full" :maxlength="15" aria-describedby="character-count"
            :ui="{ trailing: 'pointer-events-none' }" />
        </UFormField>
      </div>
      <LazyMediaGallery v-model="form.avatar" size="160px" :multiple="false" accept="image/*"
        :drop-text="t('common.avatar')" />
    </div>

    <UFormField :label="t('common.address')" name="address" :ui="{ hint: 'text-[9px]' }"
      :hint="`${form.address?.length || 0}/255`">
      <UInput v-model="form.address" v-format-text:first class="w-full" :maxlength="255"
        aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
    </UFormField>

    <UFormField :label="t('common.description')" name="description" :ui="{ hint: 'text-[9px]' }"
      :hint="`${form.description?.length || 0}/500`">
      <UTextarea v-model="form.description" v-format-text:first class="w-full" :maxlength="500"
        aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
    </UFormField>

    <UFormField :label="t('common.status')" name="status">
      <USelect v-model="form.status" :items="[
        { label: t('common.active'), value: 'active' },
        { label: t('common.inactive'), value: 'inactive' }
      ]" class="w-full" />
    </UFormField>
  </UForm>
</template>
