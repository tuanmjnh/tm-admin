<script setup lang="ts">
const { t } = useI18n()
const props = defineProps<{
  modelValue: Partial<Models.Supplier>
  isEditing: boolean
  loading?: boolean
  schema: any
  validate: any
  editingId: string | null
}>()

const emit = defineEmits(['update:modelValue', 'submit', 'openSelector'])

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
    <div class="grid grid-cols-2 gap-4">
      <UFormField :label="t('common.title')" name="title" required :ui="{ hint: 'text-[9px]' }"
        :hint="`${form.title?.length || 0}/100`">
        <UInput v-model="form.title" v-format-text:first class="w-full" :maxlength="100"
          aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" />
      </UFormField>

      <LazyInputsCodeInput v-model="form.code" :label="t('common.code')" name="code" required
        prefix="SUP-" :source-title="form.title" />
    </div>

    <div class="grid grid-cols-2 gap-4">
      <UFormField :label="t('common.phone')" name="phone" :ui="{ hint: 'text-[9px]' }"
        :hint="`${form.phone?.length || 0}/15`">
        <UInput v-model="form.phone" v-format-text class="w-full" :maxlength="15" aria-describedby="character-count"
          :ui="{ trailing: 'pointer-events-none' }" />
      </UFormField>

      <UFormField :label="t('common.email')" name="email" :ui="{ hint: 'text-[9px]' }"
        :hint="`${form.email?.length || 0}/250`">
        <UInput v-model="form.email" v-format-text class="w-full" :maxlength="250" aria-describedby="character-count"
          :ui="{ trailing: 'pointer-events-none' }" />
      </UFormField>

      <UFormField :label="t('common.status')" name="status" class="col-span-full">
        <USelect v-model="form.status" :items="[
          { label: t('common.active'), value: 'active' },
          { label: t('common.inactive'), value: 'inactive' }
        ]" class="w-full" />
      </UFormField>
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

    <div class="flex flex-col sm:flex-row items-center justify-between gap-6">
      <div class="flex-1 w-full space-y-4">
        <UFormField :label="t('common.rating')" name="rating" :hint="`${form.rating || 0}/5.0`"
          :ui="{ hint: 'text-[9px]' }">
          <div class="flex items-center gap-3">
            <div
              class="flex items-center gap-1 text-yellow-500 bg-gray-50 dark:bg-gray-800/50 px-3 py-2 rounded-xl border border-gray-100 dark:border-gray-800">
              <UIcon v-for="i in 5" :key="i"
                :name="i <= Math.round(form.rating || 0) ? 'i-lucide-star' : 'i-lucide-star'"
                :class="{ 'fill-current': i <= Math.round(form.rating || 0), 'text-gray-300': i > Math.round(form.rating || 0) }"
                class="w-5 h-5 cursor-pointer transition-all hover:scale-110 active:scale-90"
                @click="form.rating = i" />
            </div>
            <div class="flex items-center gap-2">
              <UInputNumber v-model="form.rating" :min="0" :max="5" :step="0.1" class="w-full" />
            </div>
          </div>
        </UFormField>

        <UFormField :label="t('suppliers.supplied_items')" name="itemsSupplied" class="w-full">
          <UButton block :label="t('suppliers.manage_items')" icon="i-lucide-list-todo" size="sm" color="neutral"
            variant="soft" class="w-full sm:w-auto" @click="emit('openSelector')">
            <template #leading>
              <UIcon name="i-lucide-list-todo" />
              [<span class="text-primary font-bold">
                {{ typeof (form as any).itemsSuppliedCount === 'number' ? (form as any).itemsSuppliedCount :
                  (Array.isArray(form.itemsSupplied) ? form.itemsSupplied.length : 0) }}
              </span>]
            </template>
          </UButton>
        </UFormField>
      </div>
      <div>
        <LazyMediaGallery v-model="form.avatar" size="100%x130" :multiple="false" accept="image/*"
          :drop-text="t('common.avatar')" />
      </div>
    </div>
  </UForm>
</template>
