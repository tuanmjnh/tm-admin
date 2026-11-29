<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: string[]
  placeholder?: string
  multiple?: boolean
}>(), {})
const emit = defineEmits(['update:modelValue'])

const { getLocalizedValue } = useContentLocale()
const { categories, saveCategory, fetchCategories, treeCategories } = useAdminContentCategory()

// Options Logic
const options = computed(() => {
  return flattenCategories(treeCategories.value || [])
})

const flattenCategories = (nodes: any[], level = 0): any[] => {
  let result: any[] = []
  for (const node of nodes) {
    const title = getLocalizedValue(node.title) || node.title // Fallback
    const prefix = level > 0 ? '— '.repeat(level) : ''
    result.push({
      label: `${prefix}${title}`,
      value: node._id,
      raw: node
    })
    if (node.children?.length) {
      result = result.concat(flattenCategories(node.children, level + 1))
    }
  }
  return result
}

// Selection Logic
const selected = computed({
  get: () => {
    const val = props.modelValue || []
    // Normalize to IDs if populated objects are passed, and deduplicate
    const ids = val.map((v: any) => typeof v === 'string' ? v : v?._id).filter(Boolean)
    return [...new Set(ids)]
  },
  set: (val) => {
    // Ensure unique and non-null values
    const unique = [...new Set(val?.filter(v => v))]
    emit('update:modelValue', unique)
  }
})

// Form Logic
const isCategoryFormOpen = ref(false)
const selectedCategory = ref<any>(null)
const isCategoryLoading = ref(false)
const formRef = ref()
const openCreateCategory = () => {
  selectedCategory.value = null
  isCategoryFormOpen.value = true
}

const openEditCategory = () => {
  if (selected.value.length === 1) {
    const id = selected.value[0]
    const cat = categories.value.find((c: any) => c._id === id)
    if (cat) {
      selectedCategory.value = cat
      isCategoryFormOpen.value = true
    }
  }
}

const onCategorySubmit = async (data: any) => {
  isCategoryLoading.value = true
  try {
    const savedItem = await saveCategory({ ...data, _id: selectedCategory.value?._id })
    if (savedItem) {
      isCategoryFormOpen.value = false
      if (!selectedCategory.value?._id && savedItem._id) {
        if (props.multiple) {
          selected.value = [...selected.value, savedItem._id]
        } else {
          selected.value = [savedItem._id]
        }
      }
    }
  } finally {
    isCategoryLoading.value = false
  }
}

// Ensure data is loaded
onMounted(async () => {
  if (!categories.value.length) {
    await fetchCategories({ sort: 'sort' })
  }
})
</script>

<template>
  <div class="flex w-full gap-2">
    <USelectMenu v-model="selected" :items="options" :multiple="multiple" searchable class="w-full max-w-[90%]"
      :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value" label-key="label"
      :placeholder="placeholder || $t('common.select')">
      <template #empty>{{ $t('common.no_data') }}</template>
    </USelectMenu>

    <UTooltip :text="$t('common.create')">
      <UButton icon="i-lucide-plus" color="primary" size="sm" variant="soft" @click="openCreateCategory" />
    </UTooltip>

    <UTooltip v-if="selected.length === 1" :text="$t('common.edit')">
      <UButton icon="i-lucide-edit" color="secondary" size="sm" variant="soft" @click="openEditCategory" />
    </UTooltip>

    <!-- <ContentCategoryForm v-model="isCategoryFormOpen" :category="selectedCategory" :loading="isCategoryLoading"
      @submit="onCategorySubmit" /> -->
    <!-- Category Form -->
    <LazyUSlideover v-if="isCategoryFormOpen" v-model:open="isCategoryFormOpen"
      :title="selectedCategory?._id ? $t('common.edit') : $t('common.create')" :description="$t('categories.content')"
      :ui="{ body: 'flex flex-col p-0 sm:p-0', content: 'w-screen max-w-xl', footer: 'flex justify-end gap-2' }">
      <template #body>
        <LazyContentCategoriesFormBase ref="formRef" :category="selectedCategory" :loading="isCategoryLoading"
          @submit="onCategorySubmit" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="isCategoryFormOpen = false">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton type="button" color="primary" variant="soft" :loading="isCategoryLoading" @click="formRef?.submit()">
          {{ selectedCategory?._id ? $t('common.update') : $t('common.create') }}
        </UButton>
      </template>
    </LazyUSlideover>
  </div>
</template>
