import * as SeedFunctions from '~~/server/utils/seed.database'
import { User } from '~~/server/models/User'
import { Role } from '~~/server/models/Role'
import { userService, userStatusCache } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  // 1. Auth Check - Root only
  const { user } = event.context
  if (!user || !user.isRoot)
    throw createError({ statusCode: 403, message: 'Forbidden: Root access required' })

  // Double check DB via Service
  await userService.ensureRoot(user.userId)

  const module = event.context.params?.module?.toLowerCase()
  if (!module) throw createError({ statusCode: 400, message: 'Module not specified' })

  const body = await readBody(event).catch(() => ({}))
  const reset = body.reset === true || body.reset === 'true'
  const mode = reset ? 'drop' : 'delete'

  // Handle Group Seeding
  if (module.startsWith('group:')) {
    const groupKey = module.replace('group:', '')
    try {
      await SeedFunctions.seedGroup(groupKey, mode)
      userStatusCache.clear()
      return { success: true, message: `Group ${groupKey} re-seeded successfully` }
    } catch (error: any) {
      throw createError({ statusCode: 500, message: error.message || 'Group seed failed' })
    }
  }

  try {
    let result = ''
    switch (module) {
      case 'system-configs':
        await SeedFunctions.seedSystemConfigs(mode)
        result = 'System Configs re-seeded'
        break
      case 'system-data':
        await SeedFunctions.seedSystemData(mode)
        result = 'System Data re-seeded'
        break
      case 'company':
        await SeedFunctions.seedCompany(reset)
        result = 'Company re-seeded'
        break
      case 'options':
        await SeedFunctions.seedOptions(mode)
        result = 'Options re-seeded'
        break
      case 'routes':
        await SeedFunctions.seedRoutes(mode)
        result = 'Routes re-seeded'
        break
      case 'roles':
        await SeedFunctions.seedRoles(mode)
        result = 'Roles re-seeded'
        break
      case 'users':
        const roles = await Role.find()
        await SeedFunctions.seedUsers(roles, mode)
        result = 'Users re-seeded'
        break
      case 'menus':
        await SeedFunctions.seedMenus(mode)
        result = 'Menus re-seeded'
        break
      case 'notifications':
        await SeedFunctions.seedNotifications(mode)
        result = 'Notifications re-seeded'
        break
      case 'keywords':
        await SeedFunctions.seedKeywords(mode)
        result = 'Keywords re-seeded'
        break
      case 'customer-segments':
        await SeedFunctions.seedCustomerSegments(mode)
        result = 'Customer Segments re-seeded'
        break
      case 'attributes':
        await SeedFunctions.seedAttributes(mode)
        result = 'Attributes re-seeded'
        break
      case 'item-categories':
        const { itemTags: iTags } = await SeedFunctions.seedKeywords()
        await SeedFunctions.seedItemCategories(iTags, mode)
        result = 'Item Categories re-seeded'
        break
      case 'content-categories':
        const { contentTags: cTags } = await SeedFunctions.seedKeywords()
        await SeedFunctions.seedContentCategories(cTags, mode)
        result = 'Content Categories re-seeded'
        break
      case 'posts':
        const admin = await User.findOne({ username: 'admin' })
        const { contentTags } = await SeedFunctions.seedKeywords()
        if (admin) await SeedFunctions.seedPosts(admin, contentTags, mode)
        result = 'Posts re-seeded'
        break
      case 'pages':
        const adminPages = await User.findOne({ username: 'admin' })
        if (adminPages) await SeedFunctions.seedPages(adminPages, mode)
        result = 'Pages re-seeded'
        break
      case 'items':
        const warehouses = await SeedFunctions.seedWarehouses()
        const { itemTags } = await SeedFunctions.seedKeywords()
        const adminItems = await User.findOne({ username: 'admin' })
        await SeedFunctions.seedItems(warehouses, itemTags, mode, adminItems)
        result = 'Items re-seeded'
        break
      case 'warehouses':
        await SeedFunctions.seedWarehouses(mode)
        result = 'Warehouses re-seeded'
        break
      case 'suppliers':
        await SeedFunctions.seedSuppliers(mode)
        result = 'Suppliers re-seeded'
        break
      case 'purchase-orders':
        const adminUser = await User.findOne({ username: 'admin' })
        const suppliers = await SeedFunctions.seedSuppliers()
        const whs = await SeedFunctions.seedWarehouses()
        if (adminUser) await SeedFunctions.seedPurchaseOrders(adminUser, suppliers, whs, mode)
        result = 'Purchase Orders re-seeded'
        break
      case 'orders':
        await SeedFunctions.seedOrders(mode)
        result = 'Orders re-seeded'
        break
      case 'quotations':
        await SeedFunctions.seedQuotations(mode)
        result = 'Quotations re-seeded'
        break
      case 'shipping':
      case 'shipping-carriers':
        await SeedFunctions.seedShippingCarriers(mode)
        result = 'Shipping Carriers re-seeded'
        break
      case 'hr':
        await SeedFunctions.seedHRModule(mode)
        result = 'HR Module re-seeded'
        break
      case 'customers':
        await SeedFunctions.seedCustomers(mode)
        result = 'Customers re-seeded'
        break
      case 'counters':
        // Counters are usually reset by other seeds, but we can clear them explicitly
        await SeedFunctions.clearModule('counters', mode)
        result = 'Counters reset'
        break
      case 'all':
        await SeedFunctions.seedDatabase(mode, true)
        result = 'All modules re-seeded'
        break
      default:
        throw createError({ statusCode: 400, message: `Unknown module: ${module}` })
    }
    // Clear cache after seed
    userStatusCache.clear()

    return { success: true, message: result }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message || 'Seed failed' })
  }
})
