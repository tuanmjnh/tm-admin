<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  flatRoutes: any[]
}>()

const emit = defineEmits(['update:modelValue', 'submit'])

const { schema } = useSystemRoute()
const showPermissionsModal = ref(false)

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
  <UForm ref="formRef" :state="form" :schema="schema" @submit="$emit('submit')" class="flex flex-col gap-5">
    <UFormField :label="$t('common.name')" name="name" required :hint="`${form.name?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.name" :placeholder="$t('common.name')" class="w-full" :maxlength="100" />
    </UFormField>
    <UFormField :label="$t('common.label')" name="label" :hint="`${form.label?.length || 0}/100`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.label" :placeholder="$t('common.label')" class="w-full" :maxlength="100" />
    </UFormField>
    <UFormField :label="$t('common.path')" name="path" required :hint="`${form.path?.length || 0}/255`"
      :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="form.path" :placeholder="$t('common.path')" class="w-full" :maxlength="255" />
    </UFormField>
    <UFormField :label="$t('common.icon')" name="icon">
      <LazyInputsIconSelector v-model="form.icon" class="w-full" mode="popover" />
    </UFormField>
    <UFormField :label="$t('system.parent_route')" name="parent">
      <!-- Filter out current route from potential parents -->
      <USelectMenu v-model="form.parent" :items="flatRoutes.filter(r => r._id !== form._id)" label-key="name"
        value-key="_id" :placeholder="$t('common.select_parent')" searchable class="w-full"
        :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
        <template #empty>{{ $t('common.no_data') }}</template>
      </USelectMenu>
    </UFormField>
    <UFormField :label="$t('common.sort_order')" name="sort">
      <UInput v-model="form.sort" type="number" class="w-full" />
    </UFormField>
    <UFormField name="isVisible">
      <UCheckbox v-model="form.isVisible" :label="$t('system.visible_in_menu')" />
    </UFormField>

    <!-- Permissions Editor (Trigger) -->
    <div class="col-span-2 mt-4">
      <UButton icon="i-lucide-shield-check" color="secondary" variant="soft" block @click="showPermissionsModal = true">
        {{ $t('system.permissions') }} ({{ form.permissions?.length || 0 }})
      </UButton>
    </div>

    <!-- Permissions Modal -->
    <LazyBaseResponsiveModal v-model:open="showPermissionsModal" :title="$t('system.permissions')"
      :description="$t('system.manage_route_permissions')" icon="i-lucide-shield-check">
      <template #body>
        <div class="space-y-3 p-1">
          <div v-if="!form.permissions?.length" class="text-center py-8 text-gray-500 italic text-sm">
            {{ $t('common.no_data') }}
          </div>
          <div v-for="(_, index) in form.permissions" :key="index" class="flex gap-2 items-center group">
            <UBadge color="neutral" variant="subtle" size="sm" class="py-2 px-3 justify-center shrink-0 font-mono">
              {{ Number(index) + 1 }}
            </UBadge>
            <UInput v-model="form.permissions[index]" class="flex-1 font-mono text-xs"
              placeholder="METHOD:/api/v1/..." />
            <UTooltip :text="$t('common.remove')">
              <UButton icon="i-lucide-trash" color="error" variant="ghost" @click="form.permissions.splice(index, 1)" />
            </UTooltip>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton icon="i-lucide-plus" variant="soft" color="info" block :label="$t('system.add_permission')"
          @click="form.permissions.push('')" />
        <UButton block color="primary" variant="soft" :label="$t('common.update')"
          @click="showPermissionsModal = false" />
      </template>
    </LazyBaseResponsiveModal>
  </UForm>
</template>
