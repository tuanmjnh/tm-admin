import { SystemData } from '~~/server/models/SystemData'

export default defineCachedEventHandler(async (event) => {
  const query = getQuery(event)
  // Default essential types if not provided
  const typesParam = query.types as string
  const types = typesParam
    ? typesParam.split(',')
    : ['uom', 'currency', 'order_status', 'social']

  const data = await SystemData.find({ type: { $in: types }, isDeleted: false })
    .select('title code type sort img meta description')
    .sort('sort')
    .lean()
  // Group by type
  const result: Record<string, any[]> = {}

  // Initialize keys to ensure empty arrays if no data found
  types.forEach(t => { result[t] = [] })

  data.forEach(item => {
    const group = result[item.type]
    if (group) group.push(item)
  })

  return { success: true, data: result }
}, {
  maxAge: 60 * 60, // 1 hour
  name: 'public-system-data',
  getKey: (event) => {
    const query = getQuery(event)
    return `public-system-data-${query.types || 'essentials'}`
  }
})
