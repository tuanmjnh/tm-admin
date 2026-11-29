/**
 * Calculates updates required to sync a flat list of items with a new tree structure.
 *
 * @param newTree The new tree structure (e.g., from drag-and-drop result).
 * @param originalItems The original flat list of items (containing current pid/sort).
 * @param options Configuration for field names.
 * @returns Array of update objects containing _id, pid, and sort.
 */
export const getTreeChanges = (
  newTree: any[],
  originalItems: any[],
  options = { id: '_id', pid: 'pid', sort: 'sort', children: 'children' }
) => {
  const updates: any[] = []
  const { id, pid, sort, children } = options

  const normalizeId = (val: any): string | number => {
    if (val && typeof val === 'object') {
      if (val.$oid) return val.$oid
      if (val._id) return normalizeId(val._id)
      return JSON.stringify(val)
    }
    return val
  }

  const traverse = (nodes: any[], parentId: string | null) => {
    nodes.forEach((node, index) => {
      // Find original item to compare against
      const nodeNormalizedId = normalizeId(node[id])
      const original = originalItems.find((item: any) => normalizeId(item[id]) === nodeNormalizedId)

      if (original) {
        // Resolve original parent ID (handle populated objects vs strings)
        const originalPid = normalizeId(original[pid])
        const newPid = normalizeId(parentId)
        const newSort = index // 0-based index from tree position

        // Comparison logic
        const isPidChanged = (originalPid || null) !== (newPid || null)
        const isSortChanged = (original[sort] || 0) !== newSort

        if (isPidChanged || isSortChanged) {
          updates.push({
            [id]: nodeNormalizedId, // Use normalized ID
            [pid]: newPid, // Use normalized parent ID
            [sort]: newSort
          })
        }
      }

      // Recursively check children
      if (node[children]?.length) {
        traverse(node[children], node[id])
      }
    })
  }

  traverse(newTree, null)
  return updates
}

/**
   * Builds a hierarchical tree from a flat list of items.
   *
   * @param items Flat array of items.
   * @param options Configuration for field names.
   * @returns Array of root nodes with nested children.
   */
export const listToTree = (
  items: any[],
  options = { id: '_id', pid: 'pid', sort: 'sort', children: 'children' }
) => {
  const { id, pid, sort, children } = options
  const map = new Map<string | number, any>()

  const normalizeId = (val: any): string | number => {
    if (val && typeof val === 'object') {
      if (val.$oid) return val.$oid
      if (val._id) return normalizeId(val._id)
      return JSON.stringify(val)
    }
    return val
  }

  // Initialize map with all items and empty children array
  items.forEach(item => {
    const nodeNormalizedId = normalizeId(item[id])
    if (nodeNormalizedId) map.set(nodeNormalizedId, { ...item, [children]: [] })
  })

  const tree: any[] = []

  items.forEach(item => {
    const nodeNormalizedId = normalizeId(item[id])
    const node = map.get(nodeNormalizedId)
    if (!node) return

    const parentId = normalizeId(item[pid])

    if (parentId && map.has(parentId)) {
      map.get(parentId)[children].push(node)
    } else {
      tree.push(node)
    }
  })

  // Recursive sort
  const sortNodes = (nodes: any[]) => {
    if (!nodes) return
    nodes.sort((a, b) => (a[sort] || 0) - (b[sort] || 0))
    nodes.forEach(node => {
      if (node[children]?.length) sortNodes(node[children])
    })
  }

  sortNodes(tree)
  return tree
}

/**
 * Flattens a hierarchical tree structure into a flat list.
 *
 * @param tree Array of root nodes with nested children.
 * @param options Configuration for field names.
 * @returns Flat array of items.
 */
export const treeToList = (
  tree: any[],
  options = { id: '_id', pid: 'pid', children: 'children' }
) => {
  const { id, pid, children } = options
  const list: any[] = []

  const traverse = (nodes: any[], parentId: string | null) => {
    nodes.forEach(node => {
      // Create a shallow copy without children for the list
      const { [children]: childNodes, ...rest } = node

      const item = {
        ...rest,
        [pid]: parentId
      }

      list.push(item)

      // Recursively process children
      if (childNodes && childNodes.length > 0) {
        traverse(childNodes, node[id])
      }
    })
  }

  traverse(tree, null)
  return list
}

/**
 * Flattens a tree into a list of options for a select menu.
 * Skips the excluded node and its children to prevent circular selection.
 *
 * @param tree The hierarchical tree structure.
 * @param options Configuration options.
 * @returns Array of option objects { label, value, ... }.
 */
export const flattenTreeOptions = (
  tree: any[],
  options: {
    excludeId?: string | null
    labelFn: (node: any) => string
    valueFn?: (node: any) => any
    children?: string
    depth?: number
    prefix?: string
  }
) => {
  const { excludeId, labelFn, valueFn = (n) => n._id, children = 'children', depth = 0, prefix = '— ' } = options
  let result: any[] = []

  for (const node of tree) {
    if (excludeId && String(node._id) === String(excludeId)) {
      continue
    }

    result.push({
      label: `${prefix.repeat(depth)}${labelFn(node)}`,
      value: valueFn(node),
      original: node
    })

    if (node[children] && node[children].length > 0) {
      result = result.concat(flattenTreeOptions(node[children], { ...options, depth: depth + 1 }))
    }
  }

  return result
}
