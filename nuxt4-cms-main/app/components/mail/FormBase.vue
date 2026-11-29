<script setup lang="ts">
const props = defineProps<{
  initialData?: {
    to?: string
    subject?: string
    body?: string
    threadId?: string
  }
}>()

const emit = defineEmits<{
  (e: 'success'): void
  (e: 'cancel'): void
}>()

const form = reactive({
  to: '',
  subject: '',
  body: '',
  threadId: undefined as string | undefined
})

if (props.initialData) {
  form.to = props.initialData.to || ''
  form.subject = props.initialData.subject || ''
  form.body = props.initialData.body || ''
  form.threadId = props.initialData.threadId
}

const { formatDateTime } = useDateTime()
const { sendMail, loading: mailLoading } = useAdminMail()
const { editorType } = useDashboard()
const { onError } = useFormError()

const formRef = ref()

const handleSubmit = async () => {
  const success = await sendMail(form)
  if (success) {
    emit('success')
  }
}

defineExpose({
  submit: () => formRef.value?.submit(),
  handleSubmit,
  formRef
})
</script>

<template>
  <UForm ref="formRef" :state="form" @submit="handleSubmit" @error="onError" class="space-y-6">
    <div class="grid gap-6 lg:grid-cols-8 p-6">
      <div class="lg:col-span-8 space-y-6">
        <!-- Recipients & Subject -->
        <UCard>
          <template #header>
            {{ $t('common.info') }}
          </template>

          <div class="space-y-5">
            <UFormField :label="$t('mail.to')" required>
              <UInput v-model="form.to" :placeholder="$t('mail.to_placeholder')" size="lg" icon="i-lucide-at-sign"
                class="w-full" />
            </UFormField>

            <UFormField :label="$t('common.subject')" required>
              <UInput v-model="form.subject" :placeholder="$t('mail.subject_placeholder')" size="lg" icon="i-lucide-tag"
                class="w-full" />
            </UFormField>
          </div>
        </UCard>

        <!-- Editor Content -->
        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <div>{{ $t('common.content') }}</div>
              <LazySharedEditorTypeSwitch />
            </div>
          </template>
          <div class="overflow-hidden rounded-b-2xl">
            <LazyEditorTiptap v-if="editorType === 'Tiptap'" v-model="form.body" contentType="html" is-bubble
              class="w-full min-h-[400px] max-h-[600px] overflow-y-auto" />
            <LazyEditorTinymce v-else-if="editorType === 'Tinymce'" v-model="form.body" contentType="html" is-bubble
              class="w-full min-h-[400px] max-h-[600px] overflow-y-auto" />
          </div>
        </UCard>
      </div>
    </div>
  </UForm>
</template>
