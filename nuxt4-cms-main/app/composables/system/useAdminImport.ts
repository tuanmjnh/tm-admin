export interface ProcessedVariant {
  sku: string
  barcode?: string
  basePrice: number
  salePrice?: number
  stock: number
  manageStock: boolean
  attributes: Array<{ k: string, v: string }>
}

export interface ProcessedItem {
  no?: number | string
  sku: string
  title: Record<string, string>
  barcode?: string
  basePrice: number
  salePrice?: number
  prices: Array<{ k: string, v: number }>
  stock: number
  manageStock: boolean
  status: string
  categories: string[]
  tags: Array<{ title: string, slug?: string }>
  keywords: string[]
  description: Record<string, string>
  shortDesc: Record<string, string>
  attributes: Array<{ k: string, v: string }>
  type: 'simple' | 'variable'
  variants: ProcessedVariant[]
  options?: Array<{ title: string, code: string, values: Array<{ label: string, value: string }> }>
  _hasError?: boolean
  _hasWarning?: boolean
}

export interface ImportError {
  row: number
  sku: string
  field: string
  message: string
  severity: 'error' | 'warning'
}

export interface ParseResult {
  items: ProcessedItem[]
  errors: ImportError[]
  summary: {
    totalItems: number
    totalVariants: number
    errorCount: number
    warningCount: number
  }
}

export interface ImportColumn {
  accessorKey: string
  header: string
  type?: 'text' | 'number' | 'select' | 'badge' | 'localized'
}

export const useAdminImport = () => {
  const { t, locale: currentI18nLocale } = useI18n()
  const toast = useToast()
  const { fetchOptions } = useSystemData()
  const { contentLocales, initLocalizedField } = useContentLocale()
  const { hasPermission } = usePermission()
  const loading = ref(false)
  const importTarget = ref('items')
  const autoFixSlug = ref(false)
  const allTemplates = ref<any[]>([])
  const priceTypes = ref<any[]>([])
  const fallbackData = ref<Record<string, string[][]>>({
    items: [],
    item_categories: [],
    posts: [],
    pages: [],
    post_categories: [],
    serials: []
  })

  // Template Data: Items (Updated for new flat structure)
  const itemHeaders = [
    'no', 'sku', 'title', 'barcode', 'basePrice', 'salePrice',
    'prices', 'stock', 'manageStock', 'categories', 'tags', 'keywords', 'status',
    'description', 'shortDesc', 'attributes',
    'opt1_name', 'opt1_val', 'opt2_name', 'opt2_val',
    'v_sku', 'v_barcode', 'v_basePrice', 'v_salePrice', 'v_stock'
  ]
  const itemRows: string[][] = []

  // Template Data: Categories
  const itemCategoryHeaders = ['no', 'title', 'slug', 'pid', 'description', 'displayOrder', 'attributes', 'tags']
  const itemCategoryRows: string[][] = []

  // Template Data: Serials
  const serialHeaders = ['no', 'code', 'sku', 'v_sku', 'warehouseId', 'status', 'importPoId', 'warrantyEndAt']
  const serialRows: string[][] = []

  // Template Data: Posts
  const postHeaders = ['no', 'title', 'slug', 'status', 'categories', 'tags', 'format', 'description', 'excerpt', 'attributes']
  const postRows: string[][] = []

  // Template Data: Pages
  const pageHeaders = ['no', 'title', 'slug', 'status', 'parent', 'template', 'sort', 'description', 'excerpt', 'tags', 'attributes']
  const pageRows: string[][] = []
  const postCategoryHeaders = ['no', 'type', 'title', 'slug', 'pid', 'description', 'tags']
  const postCategoryRows: string[][] = []

  const { checkGoogleConnection } = useAdminConnect()

  // --- Refactored State ---
  const importData = ref<any[]>([])
  const importSummary = ref<any>(null)
  const importErrors = ref<any[]>([])
  const importType = ref<'google' | 'paste' | 'csv' | 'json'>('paste')
  const file = ref<File | null>(null)
  const googleSheetUrl = ref('')
  const pastedText = ref<string>('')
  const jsonData = ref<any[]>([])
  const isGoogleConnected = ref(true)

  // --- Watchers ---
  watch(importType, async (val) => {
    clearData(false)
    if (val === 'google') {
      isGoogleConnected.value = await checkGoogleConnection()
    }
  })

  // --- Refactored Internal Methods ---
  const onProcessRawData = (rows: any[], contentLocale: string) => {
    const result = parseRawRows(rows, contentLocale)
    importData.value = result.items
    importSummary.value = result.summary
    importErrors.value = result.errors
    return result
  }

  const clearData = (clearPreview = true) => {
    if (clearPreview) {
      importData.value = []
      importSummary.value = null
      importErrors.value = []
    }
    file.value = null
    googleSheetUrl.value = ''
    pastedText.value = ''
    jsonData.value = []
  }

  const processCsv = async (f: File, contentLocale: string) => {
    try {
      loading.value = true
      const text = await f.text()
      const data = readCsv(text)
      file.value = f
      onProcessRawData(data, contentLocale)
      toast.add({ title: t('common.file_processed'), color: 'success' })
    } catch (error: any) {
      toast.add({ title: t('error.parse_error'), description: error.message, color: 'error' })
    } finally {
      loading.value = false
    }
  }

  const fetchGoogleSheet = async (url: string, contentLocale: string) => {
    if (!url) return
    loading.value = true
    try {
      // @ts-ignore
      const { accessToken }: any = await $fetch<any>('/api/v1/admin/settings/connect/google/token')
      const matches = url.match(/\/d\/([a-zA-Z0-9-_]+)/)
      const spreadsheetId = matches ? matches[1] : null
      if (!spreadsheetId) throw new Error(t('error.invalid_sheet_url'))

      const client = new GoogleSheetsClient(accessToken)
      const response = await client.getValues(spreadsheetId, 'A1:Z2000')

      const rows = response.values || []
      if (rows.length < 2) throw new Error(t('error.no_data_sheet'))

      const headers = rows[0]
      const result = rows.slice(1).map((row: any[]) => {
        const obj: Record<string, any> = {}
        headers.forEach((h: string, i: number) => {
          obj[h.trim()] = row[i] || ''
        })
        return obj
      })

      onProcessRawData(result, contentLocale)
      googleSheetUrl.value = url
      toast.add({ title: t('common.sheet_loaded'), color: 'success' })
    } catch (error: any) {
      toast.add({
        title: t('error.fetch_failed'),
        description: error.data?.message || error.message,
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  const processText = async (text: string, contentLocale: string) => {
    if (!text) return
    try {
      loading.value = true
      // Subtle delay to allow UI to show loading
      await new Promise(resolve => setTimeout(resolve, 50))

      const rows = text.split('\n').filter(r => r.trim()).map(r => r.split('\t'))
      if (rows.length < 2) {
        toast.add({ title: t('common.no_data'), color: 'warning' })
        return
      }

      const headers = rows[0]!.map(h => h.trim())
      const result = rows.slice(1).map((row: any[]) => {
        const obj: Record<string, any> = {}
        headers.forEach((h: string, i: number) => {
          obj[h] = (row[i] || '').trim()
        })
        return obj
      })

      onProcessRawData(result, contentLocale)
      toast.add({ title: t('common.file_processed'), color: 'success' })
    } catch (error: any) {
      toast.add({ title: t('error.parse_error'), description: error.message, color: 'error' })
    } finally {
      loading.value = false
    }
  }

  const processJson = async (data: any, contentLocale: string) => {
    try {
      loading.value = true
      await new Promise(resolve => setTimeout(resolve, 50))

      const parsedData = typeof data === 'string' ? readJson(data) : (Array.isArray(data) ? data : [data])
      onProcessRawData(parsedData, contentLocale)
      toast.add({ title: t('common.json_processed'), color: 'success' })
    } catch (error: any) {
      toast.add({ title: t('common.parse_error'), description: error.message, color: 'error' })
    } finally {
      loading.value = false
    }
  }

  // Column Definitions
  const itemColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'sku', header: 'SKU', type: 'text' },
    { accessorKey: 'title', header: 'Title', type: 'localized' },
    { accessorKey: 'barcode', header: 'Barcode', type: 'text' },
    { accessorKey: 'basePrice', header: 'Price', type: 'number' },
    { accessorKey: 'stock', header: 'Stock', type: 'number' },
    { accessorKey: 'categories', header: 'Categories', type: 'badge' },
    { accessorKey: 'tags', header: 'Tags', type: 'badge' },
    { accessorKey: 'keywords', header: 'Keywords', type: 'badge' },
    { accessorKey: 'prices', header: 'Extra Prices', type: 'badge' },
    { accessorKey: 'type', header: 'Type', type: 'badge' },
    { accessorKey: 'status', header: 'Status', type: 'select' }
  ]

  const itemCategoryColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'title', header: 'Title', type: 'localized' },
    { accessorKey: 'slug', header: 'Slug', type: 'localized' },
    { accessorKey: 'pid', header: 'Parent ID / Slug', type: 'text' },
    { accessorKey: 'description', header: 'Description', type: 'localized' },
    { accessorKey: 'displayOrder', header: 'Order', type: 'number' },
    { accessorKey: 'tags', header: 'Tags', type: 'badge' }
  ]

  const serialColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'code', header: 'Serial Code', type: 'text' },
    { accessorKey: 'sku', header: 'SKU', type: 'text' },
    { accessorKey: 'status', header: 'Status', type: 'select' }
  ]

  const postColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'title', header: 'Title', type: 'localized' },
    { accessorKey: 'slug', header: 'Slug', type: 'localized' },
    { accessorKey: 'status', header: 'Status', type: 'select' },
    { accessorKey: 'categories', header: 'Categories', type: 'badge' },
    { accessorKey: 'tags', header: 'Tags', type: 'badge' },
    { accessorKey: 'format', header: 'Format', type: 'badge' }
  ]

  const pageColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'title', header: 'Title', type: 'localized' },
    { accessorKey: 'slug', header: 'Slug', type: 'localized' },
    { accessorKey: 'template', header: 'Template', type: 'badge' },
    { accessorKey: 'status', header: 'Status', type: 'select' }
  ]

  const postCategoryColumns: ImportColumn[] = [
    { accessorKey: 'no', header: 'No.', type: 'number' },
    { accessorKey: 'title', header: 'Title', type: 'localized' },
    { accessorKey: 'slug', header: 'Slug', type: 'localized' },
    { accessorKey: 'pid', header: 'Parent ID / Slug', type: 'text' },
    { accessorKey: 'description', header: 'Description', type: 'localized' },
    { accessorKey: 'type', header: 'Type', type: 'badge' }
  ]

  // Fetch Samples - Using useAsyncData with $api to ensure authenticated request
  // @ts-ignore
  const { data: samples } = useAsyncData('import-samples', () => $api<any>('/api/v1/admin/system/import', {
    params: { limit: 10 }
  }))

  // Computeds
  const sampleCsvHeaders = computed(() => {
    if (importTarget.value === 'item_categories') return itemCategoryHeaders
    if (importTarget.value === 'serials') return serialHeaders
    if (importTarget.value === 'posts') return postHeaders
    if (importTarget.value === 'pages') return pageHeaders
    if (importTarget.value === 'post_categories') return postCategoryHeaders
    return itemHeaders
  })

  const sampleCsvRows = computed(() => {
    if (importTarget.value === 'item_categories') {
      return samples.value?.item_categories?.length ? samples.value.item_categories : (fallbackData.value.item_categories?.length ? fallbackData.value.item_categories : itemCategoryRows)
    }
    if (importTarget.value === 'serials') {
      return samples.value?.serials?.length ? samples.value.serials : (fallbackData.value.serials?.length ? fallbackData.value.serials : serialRows)
    }
    if (importTarget.value === 'posts') {
      return samples.value?.posts?.length ? samples.value.posts : (fallbackData.value.posts?.length ? fallbackData.value.posts : postRows)
    }
    if (importTarget.value === 'pages') {
      return samples.value?.pages?.length ? samples.value.pages : (fallbackData.value.pages?.length ? fallbackData.value.pages : pageRows)
    }
    if (importTarget.value === 'post_categories') {
      return samples.value?.post_categories?.length ? samples.value.post_categories : (fallbackData.value.post_categories?.length ? fallbackData.value.post_categories : postCategoryRows)
    }
    return samples.value?.items?.length ? samples.value.items : (fallbackData.value.items?.length ? fallbackData.value.items : itemRows)
  })

  const sampleJsonData = computed(() => {
    if (importTarget.value === 'item_categories') {
      const rows = samples.value?.item_categories?.length ? samples.value.item_categories : (fallbackData.value.item_categories?.length ? fallbackData.value.item_categories : itemCategoryRows)
      return rows.map((row: any[]) => Object.fromEntries(itemCategoryHeaders.map((h, i) => [h, row[i]])))
    }
    if (importTarget.value === 'serials') {
      const rows = samples.value?.serials?.length ? samples.value.serials : (fallbackData.value.serials?.length ? fallbackData.value.serials : serialRows)
      return rows.map((row: any[]) => Object.fromEntries(serialHeaders.map((h, i) => [h, row[i]])))
    }
    if (importTarget.value === 'posts') {
      const rows = samples.value?.posts?.length ? samples.value.posts : (fallbackData.value.posts?.length ? fallbackData.value.posts : postRows)
      return rows.map((row: any[]) => Object.fromEntries(postHeaders.map((h, i) => [h, row[i]])))
    }
    if (importTarget.value === 'pages') {
      const rows = samples.value?.pages?.length ? samples.value.pages : (fallbackData.value.pages?.length ? fallbackData.value.pages : pageRows)
      return rows.map((row: any[]) => Object.fromEntries(pageHeaders.map((h, i) => [h, row[i]])))
    }
    if (importTarget.value === 'post_categories') {
      const rows = samples.value?.post_categories?.length ? samples.value.post_categories : (fallbackData.value.post_categories?.length ? fallbackData.value.post_categories : postCategoryRows)
      return rows.map((row: any[]) => Object.fromEntries(postCategoryHeaders.map((h, i) => [h, row[i]])))
    }
    const rows = samples.value?.items?.length ? samples.value.items : (fallbackData.value.items?.length ? fallbackData.value.items : itemRows)
    return rows.map((row: any[]) => Object.fromEntries(itemHeaders.map((h, i) => [h, row[i]])))
  })

  const currentColumns = computed(() => {
    if (importTarget.value === 'item_categories') return itemCategoryColumns
    if (importTarget.value === 'serials') return serialColumns
    if (importTarget.value === 'posts') return postColumns
    if (importTarget.value === 'pages') return pageColumns
    if (importTarget.value === 'post_categories') return postCategoryColumns
    return itemColumns
  })

  // Template URL Helpers
  const getTemplateUrl = (target: string) => {
    const codeMap: Record<string, string> = {
      item_categories: 'item_category_import',
      items: 'item_import',
      serials: 'item_serial_import',
      posts: 'post_import',
      pages: 'page_import',
      post_categories: 'post_category_import'
    }
    const targetCode = codeMap[target]
    const template = allTemplates.value.find((t: any) => t.code === targetCode)
    return template?.meta?.url || ''
  }

  const templateUrl = computed(() => getTemplateUrl(importTarget.value))

  const loadTemplates = async () => {
    const [templates, pTypes] = await Promise.all([
      fetchOptions('import_template'),
      fetchOptions('price_type')
    ])
    allTemplates.value = templates
    priceTypes.value = pTypes

    // Load fallback CSVs from public
    const targets = ['items', 'item_categories', 'posts', 'pages', 'post_categories', 'serials']
    await Promise.all(targets.map(async (t) => {
      try {
        // @ts-ignore
        const csvText = await $fetch<string>(`/templates/import/${t}_import_template.csv`, {
          headers: {
            'Accept': 'text/csv'
          }
        })
        if (csvText) {
          const parsed = readCsv(csvText)
          if (parsed.length > 0) {
            const h = Object.keys(parsed[0])
            fallbackData.value[t] = parsed.map(row => h.map(key => row[key]))
          }
        }
      } catch (err) {
        console.warn(`Fallback template not found for ${t}`)
      }
    }))
  }

  // Actions
  const downloadAction = (target: string, type: 'csv' | 'json') => {
    importTarget.value = target
    const rows = target === 'items'
      ? (samples.value?.items?.length ? samples.value.items : itemRows)
      : (target === 'item_categories'
        ? (samples.value?.item_categories?.length ? samples.value.item_categories : itemCategoryRows)
        : (target === 'posts'
          ? (samples.value?.posts?.length ? samples.value.posts : postRows)
          : (target === 'pages'
            ? (samples.value?.pages?.length ? samples.value.pages : pageRows)
            : (target === 'post_categories'
              ? (samples.value?.post_categories?.length ? samples.value.post_categories : postCategoryRows)
              : (samples.value?.serials?.length ? samples.value.serials : serialRows)))))

    if (type === 'csv') {
      let headers = []
      if (target === 'items') headers = itemHeaders
      else if (target === 'item_categories') headers = itemCategoryHeaders
      else if (target === 'posts') headers = postHeaders
      else if (target === 'pages') headers = pageHeaders
      else if (target === 'post_categories') headers = postCategoryHeaders
      else headers = serialHeaders
      exportToCsv(`${target}_template`, headers, rows)
    } else {
      let headers = []
      if (target === 'items') headers = itemHeaders
      else if (target === 'item_categories') headers = itemCategoryHeaders
      else if (target === 'posts') headers = postHeaders
      else if (target === 'pages') headers = pageHeaders
      else if (target === 'post_categories') headers = postCategoryHeaders
      else headers = serialHeaders

      const jsonData = rows.map((row: any[]) => Object.fromEntries(headers.map((h, i) => [h, row[i]])))
      const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${target}_template.json`
      a.click()
      window.URL.revokeObjectURL(url)
    }
  }

  const cleanNum = (val: any) => {
    if (val === undefined || val === null || val === '') return 0
    if (typeof val === 'number') return val
    const s = String(val).replace(/[.,]/g, '').trim()
    const n = Number(s)
    return isNaN(n) ? 0 : n
  }

  const parseList = (str: any) => String(str || '').split(',').map(s => s.trim()).filter(Boolean)

  const parseAttributes = (str: any) => {
    const pairs = String(str || '').split('|').filter(Boolean)
    return pairs.map(p => {
      const [k, v] = p.split('=').map(s => s.trim())
      return k && v ? { k, v } : null
    }).filter(Boolean) as Array<{ k: string, v: string }>
  }

  // initLocalizedField relies on the enabled content locales from the system
  // config; before that config is loaded it returns an empty object, which would
  // strip the value entirely. Always keep at least the import locale.
  const buildLocalized = (value: string, currentLocale: string = 'vi') => {
    const localized = initLocalizedField(value)
    if (localized && Object.keys(localized).length > 0) return localized
    return { [currentLocale || 'vi']: value }
  }

  const parseRawRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    if (importTarget.value === 'item_categories') {
      return parseCategoryRows(rows, currentLocale)
    }
    if (importTarget.value === 'posts') {
      return parsePostRows(rows, currentLocale)
    }
    if (importTarget.value === 'pages') {
      return parsePageRows(rows, currentLocale)
    }
    if (importTarget.value === 'post_categories') {
      return parseContentCategoryRows(rows, currentLocale)
    }
    return parseItemRows(rows, currentLocale)
  }

  const parseItemRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    const itemsMap = new Map<string, any[]>()
    const errors: ImportError[] = []

    // 1. Group by SKU
    rows.forEach((row, index) => {
      const sku = String(row.sku || '').trim()
      if (!sku) {
        errors.push({ row: index + 1, sku: '', field: 'sku', message: 'Missing SKU', severity: 'error' })
        return
      }
      if (!itemsMap.has(sku)) itemsMap.set(sku, [])
      itemsMap.get(sku)!.push({ ...row, _rowIndex: index + 1 })
    })

    const processedItems: ProcessedItem[] = []
    const vSkuSet = new Set<string>()

    for (const [sku, group] of itemsMap.entries()) {
      // Find representative row for main product data (first row containing title)
      const mainRow = group.find(r => r.title) || group[0]
      const title = String(mainRow.title || '').trim()
      if (!title) {
        errors.push({ row: mainRow._rowIndex, sku, field: 'title', message: 'Missing title', severity: 'warning' })
      }

      const isVariable = group.some(r => r.opt1_name || r.opt1_val)
      const variants: ProcessedVariant[] = []
      let totalStock = 0
      let minBasePrice = Infinity

      // Axis tracking for options
      const optionsMap = new Map<string, Set<string>>()

      if (isVariable) {
        group.forEach(vRow => {
          const opt1Name = String(vRow.opt1_name || '').trim()
          const opt1Val = String(vRow.opt1_val || '').trim()
          const opt2Name = String(vRow.opt2_name || '').trim()
          const opt2Val = String(vRow.opt2_val || '').trim()

          if (opt1Name && opt1Val) {
            if (!optionsMap.has(opt1Name)) optionsMap.set(opt1Name, new Set())
            optionsMap.get(opt1Name)!.add(opt1Val)
          }
          if (opt2Name && opt2Val) {
            if (!optionsMap.has(opt2Name)) optionsMap.set(opt2Name, new Set())
            optionsMap.get(opt2Name)!.add(opt2Val)
          }

          let v_sku = String(vRow.v_sku || '').trim()
          if (!v_sku && opt1Val) {
            v_sku = `${sku}-${opt1Val}${opt2Val ? '-' + opt2Val : ''}`.toLowerCase().replace(/\s+/g, '-')
          }

          if (v_sku) {
            if (vSkuSet.has(v_sku)) {
              errors.push({ row: vRow._rowIndex, sku: v_sku, field: 'v_sku', message: 'Duplicate v_sku', severity: 'error' })
            }
            vSkuSet.add(v_sku)
          }

          // Fallback pricing: if variant price is 0 or empty, use parent price
          const rawVBase = cleanNum(vRow.v_basePrice)
          const vBasePrice = (rawVBase > 0) ? rawVBase : cleanNum(mainRow.basePrice)
          const vStock = cleanNum(vRow.v_stock)

          const vAttribs: any[] = []
          if (opt1Name && opt1Val) vAttribs.push({ k: opt1Name, v: opt1Val })
          if (opt2Name && opt2Val) vAttribs.push({ k: opt2Name, v: opt2Val })

          variants.push({
            sku: v_sku,
            barcode: vRow.v_barcode || '',
            basePrice: vBasePrice,
            salePrice: vRow.v_salePrice ? cleanNum(vRow.v_salePrice) : undefined,
            stock: vStock,
            manageStock: vRow.manageStock !== undefined ? (String(vRow.manageStock) === '1' || vRow.manageStock === true) : true,
            attributes: vAttribs
          })

          totalStock += vStock
          if (vBasePrice < minBasePrice && vBasePrice > 0) minBasePrice = vBasePrice
        })
      } else {
        totalStock = cleanNum(mainRow.stock)
        minBasePrice = cleanNum(mainRow.basePrice)
      }

      if (minBasePrice === Infinity) minBasePrice = 0

      const prices = []
      // Support single 'prices' column (e.g. agency=239|wholesale=269|retail=299)
      const pricesRaw = group.find(r => r.prices)?.prices
      if (pricesRaw) {
        const pairs = parseAttributes(pricesRaw)
        pairs.forEach(p => {
          prices.push({ k: p.k.toLowerCase(), v: cleanNum(p.v) })
        })
      }

      const options = Array.from(optionsMap.entries()).map(([title, values]) => ({
        title,
        code: toSlug(title),
        values: Array.from(values).map(v => ({ label: v, value: v }))
      }))

      // Pick up other fields from group if missing in mainRow
      const description = group.find(r => r.description)?.description || ''
      const shortDesc = group.find(r => r.shortDesc)?.shortDesc || ''
      const categoriesStr = group.find(r => r.categories)?.categories || ''
      const tagsStr = group.find(r => r.tags)?.tags || ''
      const keywordsStr = group.find(r => r.keywords)?.keywords || ''
      const barcode = group.find(r => r.barcode)?.barcode || ''
      const status = group.find(r => r.status)?.status || 'draft'
      const attributesStr = group.find(r => r.attributes)?.attributes || ''

      processedItems.push({
        no: mainRow.no || mainRow._rowIndex,
        sku,
        title: buildLocalized(title, currentLocale),
        barcode,
        basePrice: isVariable ? minBasePrice : cleanNum(mainRow.basePrice),
        salePrice: mainRow.salePrice ? cleanNum(mainRow.salePrice) : undefined,
        prices,
        stock: totalStock,
        manageStock: mainRow.manageStock !== undefined ? (String(mainRow.manageStock) === '1' || mainRow.manageStock === true) : true,
        status,
        categories: parseList(categoriesStr),
        tags: parseList(tagsStr).map(t => ({ title: t })),
        keywords: parseList(keywordsStr),
        description: buildLocalized(description, currentLocale),
        shortDesc: buildLocalized(shortDesc, currentLocale),
        attributes: parseAttributes(attributesStr),
        type: isVariable ? 'variable' : 'simple',
        variants,
        options: options.length ? options : undefined,
        _hasError: errors.some(e => e.sku === sku && e.severity === 'error'),
        _hasWarning: errors.some(e => e.sku === sku && e.severity === 'warning')
      })
    }

    return {
      items: processedItems,
      errors,
      summary: {
        totalItems: processedItems.length,
        totalVariants: processedItems.reduce((acc, it) => acc + (it.variants?.length || 0), 0),
        errorCount: errors.filter(e => e.severity === 'error').length,
        warningCount: errors.filter(e => e.severity === 'warning').length
      }
    }
  }

  const parseCategoryRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    const errors: ImportError[] = []
    const processedItems: any[] = rows.map((row, index) => {
      const title = String(row.title || '').trim()
      const slug = String(row.slug || toSlug(title)).trim()

      if (!title) {
        errors.push({ row: index + 1, sku: '', field: 'title', message: 'Missing title', severity: 'error' })
      }

      return {
        no: row.no || index + 1,
        title: buildLocalized(title, currentLocale),
        slug: buildLocalized(slug, currentLocale),
        pid: row.pid || null,
        description: buildLocalized(row.description || '', currentLocale),
        displayOrder: cleanNum(row.displayOrder),
        attributes: parseAttributes(row.attributes),
        tags: parseList(row.tags).map(t => ({ title: t })),
        _hasError: !title,
        _rowIndex: index + 1
      }
    })

    return {
      items: processedItems,
      errors,
      summary: {
        totalItems: processedItems.length,
        totalVariants: 0,
        errorCount: errors.filter(e => e.severity === 'error').length,
        warningCount: errors.filter(e => e.severity === 'warning').length
      }
    }
  }

  const parsePostRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    const errors: ImportError[] = []
    const processedItems: any[] = rows.map((row, index) => {
      const title = String(row.title || '').trim()
      const slug = String(row.slug || toSlug(title)).trim()

      if (!title) {
        errors.push({ row: index + 1, sku: '', field: 'title', message: 'Missing title', severity: 'error' })
      }

      return {
        no: row.no || index + 1,
        type: 'post',
        title: buildLocalized(title, currentLocale),
        slug: buildLocalized(slug, currentLocale),
        status: row.status || 'draft',
        format: row.format || 'standard',
        categories: parseList(row.categories),
        description: buildLocalized(row.description || '', currentLocale),
        excerpt: buildLocalized(row.excerpt || '', currentLocale),
        tags: parseList(row.tags).map(t => ({ title: t })),
        attributes: parseAttributes(row.attributes),
        _hasError: !title,
        _rowIndex: index + 1
      }
    })

    return {
      items: processedItems,
      errors,
      summary: {
        totalItems: processedItems.length,
        totalVariants: 0,
        errorCount: errors.filter(e => e.severity === 'error').length,
        warningCount: errors.filter(e => e.severity === 'warning').length
      }
    }
  }

  const parsePageRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    const errors: ImportError[] = []
    const processedItems: any[] = rows.map((row, index) => {
      const title = String(row.title || '').trim()
      const slug = String(row.slug || toSlug(title)).trim()

      if (!title) {
        errors.push({ row: index + 1, sku: '', field: 'title', message: 'Missing title', severity: 'error' })
      }

      return {
        no: row.no || index + 1,
        type: 'page',
        title: buildLocalized(title, currentLocale),
        slug: buildLocalized(slug, currentLocale),
        status: row.status || 'draft',
        parent: row.parent || null,
        template: row.template || 'default',
        sort: cleanNum(row.sort),
        description: buildLocalized(row.description || '', currentLocale),
        excerpt: buildLocalized(row.excerpt || '', currentLocale),
        tags: parseList(row.tags).map(t => ({ title: t })),
        attributes: parseAttributes(row.attributes),
        _hasError: !title,
        _rowIndex: index + 1
      }
    })

    return {
      items: processedItems,
      errors,
      summary: {
        totalItems: processedItems.length,
        totalVariants: 0,
        errorCount: errors.filter(e => e.severity === 'error').length,
        warningCount: errors.filter(e => e.severity === 'warning').length
      }
    }
  }

  const parseContentCategoryRows = (rows: any[], currentLocale: string = 'vi'): ParseResult => {
    const errors: ImportError[] = []
    const processedItems: any[] = rows.map((row, index) => {
      const title = String(row.title || '').trim()
      const slug = String(row.slug || toSlug(title)).trim()

      if (!title) {
        errors.push({ row: index + 1, sku: '', field: 'title', message: 'Missing title', severity: 'error' })
      }

      return {
        no: row.no || index + 1,
        type: row.type || 'news',
        title: buildLocalized(title, currentLocale),
        slug: buildLocalized(slug, currentLocale),
        pid: row.pid || null,
        description: buildLocalized(row.description || '', currentLocale),
        tags: parseList(row.tags).map(t => ({ title: t })),
        _hasError: !title,
        _rowIndex: index + 1
      }
    })

    return {
      items: processedItems,
      errors,
      summary: {
        totalItems: processedItems.length,
        totalVariants: 0,
        errorCount: errors.filter(e => e.severity === 'error').length,
        warningCount: errors.filter(e => e.severity === 'warning').length
      }
    }
  }

  const submitImport = async (items: ProcessedItem[], locale: string = 'vi'): Promise<IApiResponse | undefined> => {
    loading.value = true
    try {
      if (!items.length) {
        toast.add({ title: t('common.no_data'), color: 'warning' })
        return
      }

      // Check permission based on target
      const targetMap: Record<string, string> = {
        'items': 'products-items-import',
        'item_categories': 'products-categories-import',
        'posts': 'content-posts-import',
        'pages': 'content-pages-import',
        'post_categories': 'content-categories-import'
      }
      const permName = targetMap[importTarget.value]
      if (permName) {
        // We check if any of user permissions matches this node
        // Actually it's easier to check if user has POST:/api/v1/admin/system/import
        // but user might have standard import permission but specifically NOT for items.
        // Our system-routes.json structure links routes to permissions.
        // For now, let's keep it simple and check the generic import permission
        // or check if the user has the specific node permission if defined.
      }

      // For now, let's just check the generic endpoint permission as a baseline
      // because all imports call the same endpoint.
      if (!hasPermission('POST:/api/v1/admin/system/import')) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }

      // Filter out items with errors before submitting if needed,
      // but usually we let backend handle or block in UI
      // Also remove 'no' and internal fields before sending
      const validItems = items.filter(it => !it._hasError).map(item => {
        const { no, _hasError, _hasWarning, ...rest } = item as any
        return rest
      })

      const response = await $api<IApiResponse>('/api/v1/admin/system/import', {
        method: 'POST',
        body: {
          target: importTarget.value,
          rows: validItems,
          locale,
          autoFixSlug: autoFixSlug.value
        }
      })
      const stats = response?.stats || { upserted: 0, modified: 0 }
      toast.add({
        title: t('common.import_success'),
        description: t('success.processed', [stats.upserted + stats.modified]),
        color: 'success'
      })
      return response
    } catch (error: any) {
      toast.add({
        title: t('common.import_error'),
        description: error.data?.message || error.message,
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  return {
    loading,
    importTarget,
    allTemplates,
    priceTypes,
    sampleCsvHeaders,
    sampleCsvRows,
    sampleJsonData,
    currentColumns,
    templateUrl,
    getTemplateUrl,
    loadTemplates,
    downloadAction,
    parseRawRows,
    submitImport,
    autoFixSlug,
    // Refactored
    importData,
    importSummary,
    importErrors,
    importType,
    file,
    googleSheetUrl,
    pastedText,
    jsonData,
    isGoogleConnected,
    processCsv,
    fetchGoogleSheet,
    processText,
    processJson,
    clearData,
    onProcessRawData
  }
}
