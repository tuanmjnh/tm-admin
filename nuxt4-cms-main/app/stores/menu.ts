import { defineStore } from 'pinia'
import { MenuSettingsSchema } from '~~/shared/schemas/menu'

const _defaultSettings = MenuSettingsSchema.parse({})

export const useMenuStore = defineStore('menuStore', () => {
  // State
  const menus = ref<Models.Menu[]>([])
  const currentMenu = ref<Models.Menu | null>(null)
  const menuItems = ref<Models.MenuItem[]>([])
  const builderSettings = ref(JSON.parse(JSON.stringify(_defaultSettings)))
  const nextCursor = ref<string | null>(null)

  const loading = reactive({
    list: false,
    detail: false,
    action: false,
    source: false
  })

  // Cache for source options (e.g., categories, pages)
  const sourceOptionsCache = ref<Record<string, { data: any[], total: number, nextCursor: string | number | null }>>({})

  // Getters
  const treeItems = computed(() => {
    if (!menuItems.value.length) return []
    return buildTree(menuItems.value)
  })

  const getDefaultBuilderSettings = () => JSON.parse(JSON.stringify(_defaultSettings))

  // Helper: Build Tree (Internal/Getter helper)
  const buildTree = (items: any[], pid: string | null = null, visited = new Set<string>(), depth = 0): any[] => {
    // Safety check for circular references or extremely deep trees
    if (depth > 20) return []

    return items
      .filter((item) => {
        // Handle both populated object parent and string parent
        const pId = typeof item.pid === 'object' && item.pid ? item.pid._id : item.pid
        return (pId || null) === (pid || null)
      })
      .sort((a, b) => (a.sort || 0) - (b.sort || 0))
      .map((item) => {
        // We use a NEW set for each branch to allow multiple items sharing a parent,
        // but prevent an item from being its own ancestor.
        if (visited.has(item._id)) {
          console.warn(`Circular reference detected for item: ${item._id}`)
          return { ...item, children: [] }
        }

        const nextVisited = new Set(visited)
        nextVisited.add(item._id)

        return {
          ...item,
          children: buildTree(items, item._id, nextVisited, depth + 1)
        }
      })
  }

  // Actions (Mutations / Synchronous only)

  const setMenus = (items: Models.Menu[]) => {
    menus.value = items
  }

  const appendMenus = (items: Models.Menu[]) => {
    menus.value = [...menus.value, ...items]
  }

  const setNextCursor = (cursor: string | null) => {
    nextCursor.value = cursor
  }

  const setCurrentMenu = (menu: Models.Menu | null) => {
    currentMenu.value = menu
    if (menu?.settings) {
      builderSettings.value = { ...getDefaultBuilderSettings(), ...menu.settings }
    } else {
      builderSettings.value = getDefaultBuilderSettings()
    }
  }

  const setMenuItems = (items: Models.MenuItem[]) => {
    menuItems.value = items
  }

  const addMenuItem = (item: Models.MenuItem) => {
    menuItems.value.push(item)
  }

  const updateMenuItemInStore = (itemId: string, data: Partial<Models.MenuItem>) => {
    const idx = menuItems.value.findIndex(i => i._id === itemId)
    if (idx !== -1) {
      // Remove undefined keys from data to prevent overwriting existing values with undefined
      const cleanData = Object.fromEntries(
        Object.entries(data).filter(([_, v]) => v !== undefined)
      )
      menuItems.value[idx] = { ...menuItems.value[idx], ...cleanData } as Models.MenuItem
    }
  }

  const removeMenuItemFromStore = (itemId: string) => {
    menuItems.value = menuItems.value.filter(i => i._id !== itemId)
  }

  const addMenu = (menu: Models.Menu) => {
    menus.value.push(menu)
  }

  const updateMenuInStore = (id: string, data: Partial<Models.Menu>) => {
    // Remove undefined keys from data
    const cleanData = Object.fromEntries(
      Object.entries(data).filter(([_, v]) => v !== undefined)
    )

    // Update current if matched
    if (currentMenu.value?._id === id) {
      currentMenu.value = { ...currentMenu.value, ...cleanData } as Models.Menu
    }

    // Update in list
    const index = menus.value.findIndex((m) => m._id === id)
    if (index !== -1) {
      menus.value[index] = { ...menus.value[index], ...cleanData } as Models.Menu
    }

    // Handle side effect: unique active position
    if (data.isActive && data.position && data.position !== 'custom') {
      menus.value.forEach((m) => {
        if (m._id !== id && m.position === data.position) {
          m.isActive = false
        }
      })
    }
  }

  const removeMenusFromStore = (ids: string[]) => {
    menus.value = menus.value.filter(m => !ids.includes(m._id!))
  }

  const setBuilderSettings = (settings: any) => {
    builderSettings.value = { ...builderSettings.value, ...settings }
    if (currentMenu.value) {
      currentMenu.value.settings = builderSettings.value
    }
  }

  const setLoading = (key: keyof typeof loading, value: boolean) => {
    loading[key] = value
  }

  return {
    // State
    menus,
    currentMenu,
    menuItems,
    builderSettings,
    loading,
    nextCursor,

    // Getters
    treeItems,
    getDefaultBuilderSettings,

    // Mutations
    setMenus,
    appendMenus,
    setNextCursor,
    setCurrentMenu,
    setMenuItems,
    addMenuItem,
    updateMenuItemInStore,
    removeMenuItemFromStore,
    addMenu,
    updateMenuInStore,
    removeMenusFromStore,
    setBuilderSettings,
    setLoading,
    sourceOptionsCache,
    clearSourceCache: () => {
      sourceOptionsCache.value = {}
    }
  }
})
