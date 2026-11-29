<script setup lang="ts">
interface MenuItem {
  label: string
  icon: string
  to?: string
  click?: () => void
  children?: MenuItem[]
}

defineProps<{
  items: MenuItem[]
  open: boolean
}>()

const emit = defineEmits(['update:open'])

const localePath = useLocalePath()

const handleClick = (item: any) => {
  if (item.click) item.click()
  emit('update:open', false)
}
</script>

<template>
  <div class="flex-1 flex flex-col w-full overflow-y-auto no-scrollbar gap-5 py-2 min-h-0">
    <template v-for="item in items" :key="item.label">
      <!-- Section with Children -->
      <div v-if="item.children && item.children.length" class="flex flex-col gap-2.5">
        <div class="flex items-center gap-2">
          <div class="flex p-1 rounded-md bg-primary-50 dark:bg-primary-900/10 text-primary-500 dark:text-white">
            <UIcon :name="item.icon" class="size-3.5" />
          </div>
          <h3 class="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
            {{ item.label }}
          </h3>
          <div class="flex-1 h-px bg-gray-100 dark:bg-gray-800 ml-2" />
        </div>

        <div class="grid grid-cols-3 sm:grid-cols-4 gap-0.5 px-2">
          <template v-for="child in item.children" :key="child.label">
            <UButton :to="child.to ? localePath(child.to) : undefined" variant="ghost" color="neutral"
              class="flex flex-col items-center gap-1.5 py-2.5 rounded-xl transition-all duration-300 hover:bg-primary-50 dark:hover:bg-primary-900/20 group relative overflow-hidden text-center"
              active-class="!text-white bg-primary-500/60 dark:bg-primary-500/30" @click="handleClick(child)">
              <div class="flex p-2 rounded-lg bg-primary-100/50 dark:bg-gray-500/10 transition-all duration-300">
                <UIcon :name="child.icon" class="size-5" />
              </div>
              <span class="text-[9px] font-semibold text-center leading-tight w-full px-0.5 whitespace-normal">
                {{ child.label }}
              </span>
            </UButton>
          </template>
        </div>
      </div>

      <!-- Lone Top-level Item (e.g. Dashboard) -->
      <div v-else-if="item.to">
        <UButton :to="localePath(item.to)" variant="ghost" color="neutral"
          class="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl transition-all duration-300 hover:bg-primary-50 dark:hover:bg-primary-900/20 group border border-dashed border-gray-200 dark:border-gray-800"
          active-class="!text-white bg-primary-500/80 dark:bg-primary-500/30 border-solid" @click="handleClick(item)">
          <div
            class="flex p-2 rounded-lg bg-primary-100/50 dark:bg-primary-900/30 group-hover:bg-white dark:group-hover:bg-gray-800 transition-colors">
            <UIcon :name="item.icon" class="size-5" />
          </div>
          <div class="flex flex-col items-start gap-0.5">
            <span class="text-xs font-bold tracking-tight">{{ item.label }}</span>
            <span class="text-[9px] opacity-70 font-medium">{{ $t('dashboard.quick_access') }}</span>
          </div>
          <UIcon name="i-lucide-chevron-right"
            class="ml-auto size-3.5 opacity-0 group-hover:opacity-100 transition-all transform group-hover:translate-x-0.5" />
        </UButton>
      </div>
    </template>
    <!-- Spacer for bottom safe area -->
    <div class="h-12 w-full shrink-0" />
  </div>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
