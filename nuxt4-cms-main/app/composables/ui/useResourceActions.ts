export interface ResourceHandlers {
  onEdit?: (item: any) => void
  onQuickEdit?: (item: any) => void
  onCopy?: (item: any) => void
  onTrash?: (item: any) => void
  onRestore?: (item: any) => void
  onDelete?: (item: any) => void
  onHistory?: (item: any) => void
  onView?: (item: any) => void
  onDetails?: (item: any) => void
  onAdd?: (item: any) => void
  onResetPassword?: (item: any) => void
  onChangePassword?: (item: any) => void
  onSelect?: (item: any) => void
}

export interface ResourceActionOptions {
  isDeleted?: Ref<boolean> | boolean
  canView?: boolean
  canDetails?: boolean
  canEdit?: boolean
  canCreate?: boolean
  canTrash?: boolean
  canDelete?: boolean
  canHistory?: boolean
  permissionResource?: string
}

export const useResourceActions = (handlers: ResourceHandlers, options: { isDeleted?: Ref<boolean> | boolean, url?: string, isSelected?: (item: any) => boolean, permissionResource?: string } = {}) => {
  const { t } = useI18n()
  const { currentRights } = usePermission(options.permissionResource)
  const { getLocalizedValue } = useContentLocale()
  const { localeWebsiteUrl } = useWebsite()
  const getDropdownItems = (item: any) => {
    const isDeleted = unref(options.isDeleted) || false
    const items = []

    if (isDeleted) {
      // Group 1: History
      const viewGroup = []
      if (currentRights.value.history && handlers.onHistory) {
        viewGroup.push({
          label: t('common.revision_history'),
          icon: 'i-lucide-history',
          ui: { itemLeadingIcon: 'text-secondary' },
          onClick: () => handlers.onHistory?.(item)
        })
      }
      if (viewGroup.length) items.push(viewGroup)

      // Group 2: Restore & Delete Permanent
      const actionGroup = []
      if (currentRights.value.trash && handlers.onRestore) {
        actionGroup.push({
          label: t('common.restore'),
          icon: 'i-lucide-rotate-ccw',
          ui: { itemLeadingIcon: 'text-warning' },
          onClick: () => handlers.onRestore?.(item)
        })
      }
      if (currentRights.value.delete && handlers.onDelete) {
        actionGroup.push({
          label: t('common.permanent'),
          icon: 'i-lucide-x',
          ui: { itemLeadingIcon: 'text-error' },
          onClick: () => handlers.onDelete?.(item)
        })
      }
      if (actionGroup.length) items.push(actionGroup)
    } else {
      // Group 1: View (Website or Detail)
      const slugValue = options.url ? getLocalizedValue(item[options.url]) : ''
      const url = slugValue ? localeWebsiteUrl(slugValue) : ''
      if (handlers.onView || url) {
        items.push([{
          label: t('common.view'),
          icon: 'i-lucide-eye',
          ui: { itemLeadingIcon: 'text-info' },
          to: url || undefined,
          target: url ? '_blank' : undefined,
          onClick: url ? undefined : () => handlers.onView?.(item)
        }])
      }

      // Group 2: Modification
      const modifyGroup = []
      if (currentRights.value.view && handlers.onDetails) {
        modifyGroup.push({
          label: t('common.details'),
          icon: 'i-lucide-wallpaper',
          onClick: () => handlers.onDetails?.(item)
        })
      }
      if (currentRights.value.edit) {
        if (handlers.onQuickEdit) {
          modifyGroup.push({
            label: t('common.quick_edit'),
            icon: 'i-lucide-zap',
            ui: { itemLeadingIcon: 'text-success' },
            onClick: () => handlers.onQuickEdit?.(item)
          })
        }
        if (handlers.onEdit) {
          modifyGroup.push({
            label: t('common.edit'),
            icon: 'i-lucide-pencil',
            onClick: () => handlers.onEdit?.(item)
          })
        }
      }
      if (currentRights.value.create) {
        if (handlers.onAdd) {
          modifyGroup.push({
            label: t('common.add_item'),
            icon: 'i-lucide-plus',
            onClick: () => handlers.onAdd?.(item)
          })
        }
        if (handlers.onCopy) {
          modifyGroup.push({
            label: t('common.copy'),
            icon: 'i-lucide-copy',
            onClick: () => handlers.onCopy?.(item)
          })
        }
      }
      if (modifyGroup.length) items.push(modifyGroup)

      // Group 3: History
      if (currentRights.value.history && handlers.onHistory) {
        items.push([{
          label: t('common.revision_history'),
          icon: 'i-lucide-history',
          ui: { itemLeadingIcon: 'text-secondary' },
          onClick: () => handlers.onHistory?.(item)
        }])
      }

      // Group 4: Trash
      if (currentRights.value.trash && handlers.onTrash) {
        items.push([{
          label: t('common.delete'),
          icon: 'i-lucide-trash',
          ui: { itemLeadingIcon: 'text-error' },
          onClick: () => handlers.onTrash?.(item)
        }])
      }
    }

    return items
  }

  const getLeftActions = (item: any) => {
    if (!handlers.onSelect) return []
    const isSelected = options.isSelected?.(item)
    return [{
      label: t('common.select'),
      icon: isSelected ? 'i-lucide-check-circle-2' : 'i-lucide-circle',
      color: isSelected ? 'info' : 'neutral',
      ui: { itemLeadingIcon: isSelected ? 'text-info' : 'text-neutral' },
      bgColor: isSelected ? 'bg-sky-500 dark:bg-sky-500' : 'bg-gray-400 dark:bg-gray-600',
      onClick: () => handlers.onSelect?.(item)
    }]
  }

  const getRightActions = (item: any) => {
    const isDeleted = unref(options.isDeleted) || false
    const actions = []
    if (isDeleted) {
      if (currentRights.value.trash && handlers.onRestore) {
        actions.push({
          label: t('common.restore'),
          icon: 'i-lucide-rotate-ccw',
          color: 'warning',
          ui: { itemLeadingIcon: 'text-warning' },
          bgColor: 'bg-yellow-500 dark:bg-yellow-500',
          onClick: () => handlers.onRestore?.(item)
        })
      }
      if (currentRights.value.delete && handlers.onDelete) {
        actions.push({
          label: t('common.permanent'),
          icon: 'i-lucide-x',
          color: 'error',
          ui: { itemLeadingIcon: 'text-error' },
          bgColor: 'bg-rose-500 dark:bg-rose-500',
          onClick: () => handlers.onDelete?.(item)
        })
      }
      if (currentRights.value.history && handlers.onHistory) {
        actions.push({
          label: t('common.history'),
          icon: 'i-lucide-history',
          color: 'secondary',
          ui: { itemLeadingIcon: 'text-secondary' },
          bgColor: 'bg-teal-400 dark:bg-teal-600',
          onClick: () => handlers.onHistory?.(item)
        })
      }
    } else {
      if (currentRights.value.edit) {
        if (handlers.onQuickEdit) {
          actions.push({
            label: t('common.quick_edit'),
            icon: 'i-lucide-zap',
            color: 'secondary',
            ui: { itemLeadingIcon: 'text-success' },
            bgColor: 'bg-teal-500 dark:bg-teal-500',
            onClick: () => handlers.onQuickEdit?.(item)
          })
        }
        if (handlers.onEdit) {
          actions.push({
            label: t('common.edit'),
            icon: 'i-lucide-edit',
            color: 'info',
            ui: { itemLeadingIcon: 'text-info' },
            bgColor: 'bg-indigo-500 dark:bg-indigo-600',
            onClick: () => handlers.onEdit?.(item)
          })
        }
      }
      if (currentRights.value.trash && handlers.onTrash) {
        actions.push({
          label: t('common.delete'),
          icon: 'i-lucide-trash',
          color: 'error',
          ui: { itemLeadingIcon: 'text-error' },
          bgColor: 'bg-rose-500 dark:bg-rose-500',
          onClick: () => handlers.onTrash?.(item)
        })
      }
      if (currentRights.value.history && handlers.onHistory) {
        actions.push({
          label: t('common.history'),
          icon: 'i-lucide-history',
          color: 'secondary',
          ui: { itemLeadingIcon: 'text-secondary' },
          bgColor: 'bg-teal-500 dark:bg-teal-500',
          onClick: () => handlers.onHistory?.(item)
        })
      }
    }
    return actions
  }

  return {
    getDropdownItems,
    getLeftActions,
    getRightActions
  }
}
