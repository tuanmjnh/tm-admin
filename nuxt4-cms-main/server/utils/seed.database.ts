import { Counter } from '~~/server/models/Counter'
import { Role } from '~~/server/models/Role'
import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { Content } from '~~/server/models/Content'
import { Item } from '~~/server/models/Item'
import { Warehouse } from '~~/server/models/Warehouse'
import { Supplier } from '~~/server/models/Supplier'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { Inventory } from '~~/server/models/Inventory'
import { InventoryTransaction } from '~~/server/models/InventoryTransaction'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { ContentCategory } from '~~/server/models/ContentCategory'
import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { Order } from '~~/server/models/Order'
import { Quotation } from '~~/server/models/Quotation'
import { ShippingCarrier } from '~~/server/models/ShippingCarrier'
import { Shipment } from '~~/server/models/Shipment'
import { Option } from '~~/server/models/Option'
import { Attribute } from '~~/server/models/Attribute'
import { SystemData } from '~~/server/models/SystemData'
import { Payment } from '~~/server/models/Payment'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'
import { Notification } from '~~/server/models/Notification'
import { NotificationTask } from '~~/server/models/NotificationTask'
import { Keywords } from '~~/server/models/Keywords'
import { Company } from '~~/server/models/Company'
import { Menu } from '~~/server/models/Menu'
import { MenuItem } from '~~/server/models/MenuItem'
import { Cart } from '~~/server/models/Cart'
import { ItemSerial } from '~~/server/models/ItemSerial'
import { StaffProfile } from '~~/server/models/StaffProfile'
import { Attendance } from '~~/server/models/Attendance'
import { SalaryConfig } from '~~/server/models/SalaryConfig'
import { Payroll } from '~~/server/models/Payroll'
import { configService } from '~~/server/services/config.service'
import { toSlug } from '~~/shared/utils/helper'
import { commerceService } from '~~/server/services/commerce.service'
import { completePurchaseOrder } from '~~/server/services/purchaseOrder.service'
import { modifyStock, reserveStock, syncTotalStock } from '~~/server/services/inventory.service'
import { notificationService } from '~~/server/services/notification.service'
import { SystemConfig } from '~~/server/models/SystemConfig'
import { SystemRoute } from '~~/server/models/SystemRoute'
import { SYSTEM_ID } from '~~/shared/utils/constants'
import dashboardRoutes from '~~/server/data/system-routes/dashboard.json'
import contentRoutes from '~~/server/data/system-routes/content.json'
import productsRoutes from '~~/server/data/system-routes/products.json'
import inventoryRoutes from '~~/server/data/system-routes/inventory.json'
import financeRoutes from '~~/server/data/system-routes/finance.json'
import settingsRoutes from '~~/server/data/system-routes/settings.json'
import systemRoutes from '~~/server/data/system-routes/system.json'
import commerceRoutes from '~~/server/data/system-routes/commerce.json'
import notifyRoutes from '~~/server/data/system-routes/notify.json'
import hrRoutes from '~~/server/data/system-routes/hr.json'
import customerRoutes from '~~/server/data/system-routes/customer.json'
import rolesData from '~~/server/data/seed-data/roles'
import usersData from '~~/server/data/seed-data/users'
import pagesData from '~~/server/data/seed-data/pages'
import postsData from '~~/server/data/seed-data/posts'
import itemCategoriesData from '~~/server/data/seed-data/item-categories'
import contentCategoriesData from '~~/server/data/seed-data/content-categories'
import customerSegmentsData from '~~/server/data/seed-data/customer-segments'
import keywordsData from '~~/server/data/seed-data/keywords'
import attributesData from '~~/server/data/seed-data/attributes'
import systemData from '~~/server/data/seed-data/system-data'
import warehousesData from '~~/server/data/seed-data/warehouses'
import suppliersData from '~~/server/data/seed-data/suppliers'
import itemsData from '~~/server/data/seed-data/items'
import optionsData from '~~/server/data/seed-data/options'
import notificationsData from '~~/server/data/seed-data/notifications'
import companyData from '~~/server/data/seed-data/company'
import menusData from '~~/server/data/seed-data/menus'
import quotationsData from '~~/server/data/seed-data/quotations'
import shippingCarriersData from '~~/server/data/seed-data/shipping-carriers'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { userService } from '~~/server/services/user.service'
import { customerService } from '~~/server/services/customer.service'

// Shared drop helper
export async function dropCollection(model: any): Promise<void> {
  try {
    await model.collection.drop()
  } catch (error: any) {
    if (error.code === 26 || error.message?.includes('ns not found')) return
    console.warn(`Warning dropping collection for ${model.modelName}:`, error.message)
  }
}

export async function cleanCollection(model: any, mode: boolean | 'drop' | 'delete' | 'keep' = false): Promise<void> {
  if (mode === true || mode === 'drop') {
    await dropCollection(model)
  } else if (mode === 'delete') {
    await model.deleteMany({})
  }
}

export async function seedDatabase(reset: boolean | 'drop' | 'delete' | 'keep' = false, force = false) {
  try {
    await connectMongoDB()

    // Check if already seeded (Updated version key to force re-seed)
    const db_seeded = 'db_seeded_v1'
    if (!force && configService.get(db_seeded) === true) {
      console.info('Database already seeded. Skipping...')

      // PATCH: Re-run permissions to include /notify
      // const patchKey = 'patch_notify_permissions_admin_v3'
      // if (configService.get(patchKey) !== true) {
      //   console.info('Patching permissions for notify...')
      //   await seedRoutes(false) // Update routes
      //   await seedRoles(false) // Update roles (re-calc permissions)
      //   await configService.set(patchKey, true)
      //   console.info('Permissions patched.')
      // }
      return
    }

    // Clear existing data
    if (reset === true || reset === 'drop') {
      await Promise.all([
        dropCollection(SystemRoute),
        // ... other drops handled by sub-functions or here?
        // Keeping them here for the main seedDatabase function to ensure clean state
        dropCollection(Role),
        dropCollection(User),
        dropCollection(Customer),
        dropCollection(Content),
        dropCollection(Item),
        dropCollection(Warehouse),
        dropCollection(Supplier),
        dropCollection(PurchaseOrder),
        dropCollection(InventoryTransaction),
        dropCollection(Inventory),
        dropCollection(ItemCategory),
        dropCollection(ContentCategory),
        dropCollection(ItemSerial),
        dropCollection(Attribute),
        dropCollection(SystemData),
        // dropCollection(SystemConfig), // Don't drop all, handled by seedSystemConfigs with preserve flag
        dropCollection(CustomerSegment),
        dropCollection(Order),
        dropCollection(Quotation),
        dropCollection(ShippingCarrier),
        dropCollection(Shipment),
        dropCollection(Option),
        dropCollection(Payment),
        dropCollection(PaymentTransaction),
        dropCollection(Keywords),
        dropCollection(Company),
        dropCollection(Menu),
        dropCollection(MenuItem),
        dropCollection(Counter),
        dropCollection(Notification),
        dropCollection(NotificationTask),
        dropCollection(StaffProfile)
      ])
      console.info('Data cleared')
    }

    // 0. Seed System Config
    await seedSystemConfigs(reset)
    await seedCompany(reset)

    // 1. Seed Admin Routes
    await seedRoutes(reset)

    // 2. Seed Roles
    const roles = await seedRoles(reset)

    // 3. Seed Users & Customer Segments
    await seedCustomerSegments(reset)
    const adminUser = await seedUsers(roles, reset)

    // 4.1 Seed Keywords (Tags) & Attributes & Options
    const { contentTags, itemTags } = await seedKeywords(reset)
    await seedOptions(reset)
    await seedAttributes(reset)
    await seedSystemData(reset)

    // 4.2 Seed Categories
    await seedItemCategories(itemTags, reset)
    await seedContentCategories(contentTags, reset)

    // 5. Seed Posts
    // if (adminUser) await seedPosts(adminUser, contentTags, reset)
    if (adminUser) await seedPages(adminUser, reset)

    // 6. Seed Warehouses
    const warehouses = await seedWarehouses(reset)

    // 7. See Suppliers
    const suppliers = await seedSuppliers(reset)

    // 8. Seed Items & Inventory
    await seedItems(warehouses, itemTags, reset, adminUser)

    // 9. Seed Purchase Orders
    if (adminUser) await seedPurchaseOrders(adminUser, suppliers, warehouses, reset)

    // 10. Seed Customers
    await seedCustomers(reset)

    // 11. Seed Orders (Sales)
    await seedOrders(reset)
    await seedQuotations(reset)
    await seedShippingCarriers(reset)

    // 12. Seed Notifications
    if (adminUser) await seedNotifications(adminUser, reset)

    // 13. Seed Menus
    await seedMenus(reset)

    // Mark as seeded
    await configService.set(db_seeded, true)

    console.info('Seeding completed successfully')
  } catch (error) {
    console.error('Error seeding:', error)
  }
}

export async function clearModule(module: string, reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  switch (module) {
    case 'system-configs':
      await cleanCollection(SystemConfig, reset)
      break
    case 'system-data':
      await cleanCollection(SystemData, reset)
      break
    case 'company':
      await cleanCollection(Company, reset)
      break
    case 'menus':
      await cleanCollection(Menu, reset)
      await cleanCollection(MenuItem, reset)
      break
    case 'options':
      await cleanCollection(Option, reset)
      break
    case 'routes':
      await cleanCollection(SystemRoute, reset)
      break
    case 'roles':
      await cleanCollection(Role, reset)
      break
    case 'users':
      await cleanCollection(User, reset)
      await cleanCollection(Customer, reset)
      await cleanCollection(StaffProfile, reset)
      await cleanCollection(Supplier, reset)
      break
    case 'keywords':
      await cleanCollection(Keywords, reset)
      break
    case 'customer-segments':
      await cleanCollection(CustomerSegment, reset)
      break
    case 'attributes':
      await cleanCollection(Attribute, reset)
      break
    case 'item-categories':
      await cleanCollection(ItemCategory, reset)
      break
    case 'content-categories':
      await cleanCollection(ContentCategory, reset)
      break
    case 'posts':
      await Content.deleteMany({ type: 'post' })
      break
    case 'pages':
      await Content.deleteMany({ type: 'page' })
      break
    case 'items':
      await cleanCollection(Item, reset)
      await cleanCollection(Inventory, reset)
      await cleanCollection(InventoryTransaction, reset)
      break
    case 'warehouses':
      await cleanCollection(Warehouse, reset)
      break
    case 'suppliers':
      await cleanCollection(Supplier, reset)
      break
    case 'purchase-orders':
      await cleanCollection(PurchaseOrder, reset)
      await cleanCollection(InventoryTransaction, reset)
      break
    case 'customers':
      await cleanCollection(Customer, reset)
      break
    case 'orders':
      await cleanCollection(Order, reset)
      await cleanCollection(Payment, reset)
      await cleanCollection(PaymentTransaction, reset)
      break
    case 'quotations':
      await cleanCollection(Quotation, reset)
      break
    case 'shipping':
    case 'shipping-carriers':
      await cleanCollection(ShippingCarrier, reset)
      await cleanCollection(Shipment, reset)
      break
    case 'counters':
      await cleanCollection(Counter, reset)
      break
    case 'notifications':
      await cleanCollection(Notification, reset)
      await cleanCollection(NotificationTask, reset)
      break
    case 'clear-all':
      // Clear EVERYTHING
      const models = [
        SystemRoute, Role, User, Customer, Content, Item, Warehouse, Supplier,
        PurchaseOrder, InventoryTransaction, Inventory, ItemCategory, ContentCategory,
        Attribute, SystemData, CustomerSegment, Order, Option, Payment,
        PaymentTransaction, Keywords, Company, Menu, MenuItem, Counter,
        Notification, NotificationTask, StaffProfile
      ]
      for (const m of models) await cleanCollection(m, reset)
      break
    case 'clear-business':
      // Clear only business data, keep system structure
      const businessModels = [
        Customer, Content, Item, Warehouse, Supplier, PurchaseOrder,
        InventoryTransaction, Inventory, ItemCategory, ContentCategory,
        Attribute, Order, Payment, PaymentTransaction, Keywords,
        Notification, NotificationTask, Cart
      ]
      for (const m of businessModels) await cleanCollection(m, reset)
      break
    default:
      throw new Error(`Unknown module: ${module}`)
  }
}

export async function seedSystemConfigs(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(SystemConfig, reset)

  const meta = configService.getMeta()
  const defaults = configService.getDefaults()
  const allDefaults = { ...defaults.public, ...defaults.private }

  for (const item of meta) {
    let value = allDefaults[item.key]

    // If already exists in DB and marked as preserve, keep the DB value
    if (item.preserve) {
      const existing = await SystemConfig.findOne({ key: item.key })
      if (existing) {
        value = existing.value
      }
    }

    await configService.set(item.key, value, {
      group: item.group,
      subGroup: item.subGroup,
      isPublic: item.isPublic,
      type: item.type,
      inputType: item.inputType,
      description: item.description,
      sort: item.sort
    })
  }

  console.info('seeded system configs')
}

export async function seedRoutes(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  if (reset === true || reset === 'drop') await cleanCollection(SystemRoute, reset)
  const routes = [
    ...dashboardRoutes,
    ...contentRoutes,
    ...productsRoutes,
    ...inventoryRoutes,
    ...financeRoutes,
    ...settingsRoutes,
    ...systemRoutes,
    ...commerceRoutes,
    ...notifyRoutes,
    ...hrRoutes,
    ...customerRoutes
  ] as any[]

  async function seedRoute(route: any, parentId: any = null) {
    const routeData = { ...route }
    delete routeData.children

    routeData.parent = parentId || null

    // Ensure permissions is array or empty
    if (!routeData.permissions) routeData.permissions = []

    const updatedRoute = await SystemRoute.findOneAndUpdate(
      { name: route.name },
      routeData,
      { upsert: true, returnDocument: 'after' }
    ).lean()

    if (route.children && route.children.length > 0) {
      for (const child of route.children) {
        await seedRoute(child, updatedRoute._id)
      }
    }
  }

  for (const route of routes)
    await seedRoute(route)

  console.info('seeded routes')
}

export async function seedRoles(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  if (reset === true || reset === 'drop') await cleanCollection(Role, reset)
  const roles = rolesData

  const allRoutes = await SystemRoute.find().lean()

  const createdRoles = []
  for (const roleDef of roles) {
    const permissions = (roleDef as any).permissions || []

    // Map permissions to SystemRoutes (Seed logic)
    const allowedRoutesIds = []
    if (permissions.includes('*')) {
      allowedRoutesIds.push(...allRoutes.map(r => r._id.toString()))
    } else {
      for (const perm of permissions) {
        // Simple mapping: /api/v1/admin/content/* -> /content
        // SC: Stripped /admin prefix from routes, so we must adjust the matching logic
        let uiBase = perm.replace('/api/v1/admin', '')

        // If no change (didn't contain /admin), try removing just /api/v1
        if (uiBase === perm) {
          uiBase = perm.replace('/api/v1', '')
        }

        if (!uiBase) uiBase = '/' // Handle root admin case if any

        // FIX: Map /dashboard to /
        if (uiBase === '/dashboard') uiBase = '/'

        // Ensure leading slash
        if (!uiBase.startsWith('/')) uiBase = '/' + uiBase

        // Find routes that match via UI path OR have API permissions matching the string
        let matched = allRoutes.filter(r => {
          // 1. Path match (UI)
          const isPathMatch = r.path === uiBase ||
            r.path.startsWith(uiBase + '/') ||
            uiBase.startsWith(r.path)

          if (isPathMatch) return true

          // 2. Permission match (API)
          // If the route has any permission defined that matches the perm string
          if (r.permissions && Array.isArray(r.permissions)) {
            return r.permissions.some((p: string) => {
              // Parse route permission
              const routeMethod = p.includes(':') ? p.split(':', 2)[0] : null
              const routePath = p.includes(':') ? (p.split(':', 2)[1] ?? '') : p

              // Parse requested permission (perm)
              const reqMethod = perm.includes(':') ? perm.split(':', 2)[0] : null
              const reqPath = perm.includes(':') ? (perm.split(':', 2)[1] ?? '') : perm

              // If request has method, it must match route method
              if (reqMethod && routeMethod && reqMethod !== routeMethod) return false

              // Check if paths match (startsWith to allow sub-paths if needed, or exact match)
              return routePath.startsWith(reqPath)
            })
          }

          return false
        })

        // Filter out strict permissions for non-Root/non-Admin users
        if (roleDef.code !== 'ROOT' && roleDef.code !== 'ADMIN') {
          matched = matched.filter(r => {
            if (r.path.endsWith('/delete')) return false
            if (r.path.includes('/system/seed')) return false
            if (r.path.includes('/system/routes') && (
              r.path.includes('/create') ||
              r.path.includes('/edit') ||
              r.path.includes('/trash')
            )) return false

            return true
          })
        }

        allowedRoutesIds.push(...matched.map(r => r._id.toString()))
      }
    }

    // Role payload
    const payload = {
      code: (roleDef as any).code,
      title: roleDef.title,
      description: roleDef.description,
      isDefault: roleDef.isDefault,
      color: (roleDef as any).color,
      icon: (roleDef as any).icon,
      sort: (roleDef as any).sort || 0,
      allowedRoutes: [...new Set(allowedRoutesIds)],
      types: (roleDef as any).types || []
    }

    const updatedRole = await Role.findOneAndUpdate(
      { code: payload.code },
      payload,
      { upsert: true, returnDocument: 'after' }
    ).lean()
    createdRoles.push(updatedRole)
  }
  console.info('seeded roles')
  return createdRoles
}

export async function seedUsers(roles: any[], reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(User, reset)
  await cleanCollection(Customer, reset)
  await cleanCollection(Supplier, reset)
  const users = usersData

  for (const u of users) {
    const uAny = u as any
    const roleMap = roles.find(r =>
      r.code.toLowerCase() === u.role.toLowerCase() ||
      r.title.toLowerCase() === u.role.toLowerCase()
    )
    const isRoot = u.username === 'root' || u.role.toLowerCase() === 'root'

    let supplierId: any = null
    let type = uAny.type || 'system'

    // Prepare Profile Data
    const profileData = {
      fullName: u.name,
      phone: (u as any).phone,
      gender: (u as any).gender,
      birthday: (u as any).birthday,
      avatar: (u as any).avatar,
      city: (u as any).city || '',
      country: (u as any).country || 'Vietnam',
      address: (u as any).address || '', // Bio or simple address
      bio: (u as any).bio || (u as any).note || ''
    }

    if (!uAny.type) {
      if (u.role.toUpperCase() === 'CUSTOMER') {
        type = 'customer'
      } else if (u.role.toUpperCase() === 'SUPPLIER') {
        type = 'supplier'
      } else {
        const roleCode = (roleMap as any)?.code || ''
        if (roleCode.includes('STAFF') || roleCode.includes('MANAGER') || roleCode.includes('EDITOR') || roleCode.includes('WRITER')) {
          type = 'staff'
        } else if (roleCode === 'HR_MANAGER' || roleCode === 'HR') {
          type = 'hr'
        } else {
          type = 'system'
        }
      }
    }

    // Side effects based on type
    if (type === 'customer') {
      if (uAny.social) (profileData as any).social = uAny.social
      if (uAny.bankAccounts) (profileData as any).bankAccounts = uAny.bankAccounts
    } else if (type === 'supplier') {
      let supplier = await Supplier.findOne({ email: u.email })
      if (!supplier) supplier = await Supplier.findOne({ title: u.name })

      const supplierData = {
        title: u.name,
        email: u.email,
        phone: (u as any).phone,
        status: 'active'
      }

      if (!supplier) {
        try {
          supplier = await Supplier.create({
            code: `SUP-${u.username.toUpperCase()}`,
            ...supplierData
          })
        } catch (e: any) {
          if (e.code === 11000) {
            supplier = await Supplier.findOne({ email: u.email }) || await Supplier.findOne({ title: u.name })
          } else {
            throw e
          }
        }
      }

      if (supplier) {
        supplier.title = supplierData.title
        supplier.phone = supplierData.phone
        await supplier.save()
        supplierId = supplier._id
      }
    }

    // Resolve Warehouse ID if provided in seed data
    let warehouseId = null
    if (uAny.warehouseCode) {
      const wh = await Warehouse.findOne({ code: uAny.warehouseCode })
      if (wh) warehouseId = wh._id
    }

    // Resolve Customer Segment ID if provided
    let customerSegmentId = null
    if (uAny.customerSegment) {
      const segment = await CustomerSegment.findOne({
        $or: [{ code: uAny.customerSegment }, { title: uAny.customerSegment }]
      })
      if (segment) customerSegmentId = segment._id
    }

    const payload = {
      _id: (u as any)._id,
      username: u.username,
      email: u.email,
      password: (u as any).password || 'password123',
      roleId: roleMap ? roleMap._id.toString() : null,
      isActive: true,
      isRoot: isRoot,
      type: type,
      supplierId: supplierId ? supplierId.toString() : undefined,
      warehouseId: warehouseId ? warehouseId.toString() : undefined,
      profile: profileData,
      customerSegment: customerSegmentId,
      loyaltyPoints: uAny.loyaltyPoints,
      addresses: uAny.addresses,
      note: uAny.note,
      staffProfile: uAny.staffProfile || ((type === 'staff' || type === 'hr') ? {
        positionCode: (roleMap as any)?.code || 'STAFF',
        workStatus: 'official',
        jobDescription: ''
      } : undefined)
    }

    const existingUser = await User.findOne({ username: u.username })
    if (type === 'customer') {
      if (existingUser) {
        await customerService.updateCustomer(existingUser._id.toString(), payload, SYSTEM_ID)
      } else {
        await customerService.createCustomer(payload, SYSTEM_ID)
      }
    } else {
      if (existingUser) {
        await userService.updateUser(existingUser._id.toString(), payload, SYSTEM_ID)
      } else {
        await userService.createUser(payload, SYSTEM_ID)
      }
    }
  }

  console.info(`Seeded users`)
  return await User.findOne({ username: 'admin' })
}

export async function seedPosts(author: any, tags: any[] = [], reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  // If reset is 'drop' or true, it drops the whole collection (including pages).
  // If it's 'delete', we only delete posts.
  if (reset === true || reset === 'drop') {
    await dropCollection(Content)
  } else if (reset === 'delete') {
    await Content.deleteMany({ type: 'post' })
  }

  // console.info('Seeding posts...')
  const now = Date.now()
  const categories = await ContentCategory.find().lean()

  let seededCount = 0
  for (let i = 0; i < (postsData as any[]).length; i++) {
    const post = (postsData as any[])[i]

    const postAuthor = {
      userId: author._id.toString(),
      name: author.profile?.fullName || author.username,
      avatar: typeof author.profile?.avatar === 'string' ? author.profile.avatar : (author.profile?.avatar?.url || author.avatar),
      url: ''
    }

    // const sources = [
    //   { name: 'VnExpress', url: 'https://vnexpress.net', license: 'Used with permission' },
    //   { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn', license: 'CC BY-SA' },
    //   { name: 'Thanh Niên', url: 'https://thanhnien.vn', license: 'Licensed' }
    // ]
    // const randomSource = Math.random() > 0.8 ? sources[Math.floor(Math.random() * sources.length)] : null

    const timeOffset = (postsData.length - i) * 86400000
    const createdTime = now - timeOffset

    let postCategories: string[] = []
    if (post.categories && post.categories.length > 0) {
      postCategories = categories
        .filter(c => post.categories.includes(c.slug.en) || post.categories.includes(c.slug.vi))
        .map(c => c._id.toString())
    }

    if (postCategories.length === 0 && categories.length > 0) {
      const cat = categories[i % categories.length]
      if (cat) {
        postCategories = [cat._id.toString()]
      }
    }

    let postTags: any[] = []
    if (post.tags && post.tags.length > 0) {
      postTags = await keywordService.syncTags(post.tags, 'content')
    } else if (tags.length > 0) {
      const randomTag = tags[Math.floor(Math.random() * tags.length)]
      postTags = [{ title: randomTag.title, slug: randomTag.slug }]
    }

    const postPayload = {
      ...post,
      author: postAuthor,
      source: post.source, // || randomSource,
      categories: postCategories,
      tags: postTags,
      views: post.views || Math.floor(Math.random() * 1000),
      likes: post.likes || Math.floor(Math.random() * 100),
      display: post.display || {
        priority: 0,
        flags: [],
        showOnHome: true
      },
      createdAt: createdTime,
      updatedAt: createdTime,
      publishedAt: post.status === 'published' ? createdTime : null
    }

    // Sync SEO keywords
    if (postPayload.seo?.keywords) {
      postPayload.seo.keywords = await keywordService.syncKeywords(postPayload.seo.keywords, 'content')
    }

    const exists = await Content.findOne({ 'slug.en': post.slug.en, type: 'post' })
    if (!exists) {
      await Content.create({ ...postPayload, tenantId: 'default' })
      seededCount++
    }
  }

  if (seededCount > 0) {
    console.info(`seeded ${seededCount} posts`)
  } else {
    console.info('posts already seeded')
  }
}

export async function seedPages(author: any, reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  if (reset === true || reset === 'drop') {
    // Warning: this drops posts too!
    await dropCollection(Content)
  } else if (reset === 'delete') {
    await Content.deleteMany({ type: 'page' })
  }

  const now = Date.now()
  // Seed specific static pages (About, Contact)
  const staticPages = pagesData.map(page => ({
    ...page,
    author: {
      userId: author._id.toString(),
      name: author.profile?.fullName || author.username,
      avatar: typeof author.profile?.avatar === 'string' ? author.profile.avatar : (author.profile?.avatar?.url || author.avatar),
      url: ''
    },
    publishedAt: now - 100000000,
    createdAt: now - 100000000,
    updatedAt: now - 100000000
  }))

  for (const page of staticPages) {
    // Check if exists?
    const exists = await Content.findOne({ 'slug.en': page.slug.en, type: 'page' })
    if (!exists) {
      await Content.create({ ...page, tenantId: 'default' })
    }
  }

  console.info('seeded pages')
}

export async function seedItems(warehouses: any[], tags: any[] = [], reset: boolean | 'drop' | 'delete' | 'keep' = false, adminUser?: any) {
  await cleanCollection(Item, reset)
  await cleanCollection(Inventory, reset)
  await cleanCollection(InventoryTransaction, reset)
  await cleanCollection(ItemSerial, reset)

  const count = await Item.countDocuments()
  // if (count >= 50) return

  // console.info('Seeding items...')
  // const items = itemsData // Use raw data, but need to map categories

  const dbCats = await ItemCategory.find().lean()
  const dbSuppliers = await Supplier.find().lean()

  let performer = adminUser
  if (!performer) {
    performer = await User.findOne({ $or: [{ username: 'admin' }, { role: 'ROOT' }, { isRoot: true }] }).lean()
  }
  const performerId = performer?._id?.toString() || null

  const items = []

  for (const p of itemsData as any[]) {
    // Find category from DB based on p.categories (slugs)
    let catId = null
    if (p.categories && p.categories.length > 0) {
      // Assuming array of slugs in JSON, find matching DB cat
      const match = dbCats.find((c: any) => c.slug?.en === p.categories[0] || c.slug?.vi === p.categories[0])
      if (match) catId = match._id
      else if (dbCats.length > 0 && dbCats[0]) catId = dbCats[0]._id
    }

    // Map tags
    let pTags = []
    if (p.tags && p.tags.length > 0) {
      pTags = await keywordService.syncTags(p.tags, 'item')
    } else if (tags.length > 0) {
      // Random tags fallback
      const randomTag = tags[Math.floor(Math.random() * tags.length)]
      pTags.push({ title: randomTag.title, slug: randomTag.slug })
    }

    const itemPayload = {
      ...p,
      categories: catId ? [catId.toString()] : [],
      category_id: catId,
      // Ensure defaults for optional fields if missing in JSON
      views: p.views || Math.floor(Math.random() * 500),
      sales: p.sales || Math.floor(Math.random() * 50),
      display: p.display || {
        priority: 0,
        flags: [],
        showOnHome: true
      },
      tags: pTags
    } as any

    // Sync SEO keywords
    if (itemPayload.seo?.keywords) {
      itemPayload.seo.keywords = await keywordService.syncKeywords(itemPayload.seo.keywords, 'item')
    }

    items.push(itemPayload)
  }

  const createdItems = []
  for (const item of items) {
    const exists = await Item.findOne({ sku: item.sku })
    if (exists) {
      createdItems.push(exists)
      continue
    }
    const p = await Item.create({ ...item, tenantId: 'default' })
    createdItems.push(p)
  }
  console.info('seeded items')

  // Distribute items to suppliers (Many-to-Many)
  for (const sup of dbSuppliers) {
    // Each supplier gets 5-10 random items for demo
    const randomItems = createdItems
      .sort(() => 0.5 - Math.random())
      .slice(0, Math.floor(Math.random() * 6) + 5)

    await Supplier.findByIdAndUpdate(sup._id, {
      $set: { itemsSupplied: randomItems.map(p => p._id) }
    }, { returnDocument: 'after' }).lean()

    // Enrich items with supplier prices
    for (const item of randomItems) {
      const price = (item as any).basePrice * (0.6 + Math.random() * 0.2) // 60-80% of base price

      const supplierPriceEntry: any = {
        supplierId: sup._id.toString(),
        price: Math.round(price),
        currency: 'VND',
        supplierSku: `SKU-${Math.random().toString(36).substring(7).toUpperCase()}`,
        moq: Math.floor(Math.random() * 10) + 1,
        leadTime: Math.floor(Math.random() * 14) + 1,
        notes: 'Initial seed price',
        isPreferred: false,
        updatedAt: Date.now()
      }

      // Update both simple item and variants if present
      const itemDoc = await Item.findById(item._id)
      if (itemDoc) {
        if (!itemDoc.supplierPrices) itemDoc.supplierPrices = []
        itemDoc.supplierPrices.push(supplierPriceEntry)
        itemDoc.lastImportPrice = Math.round(price)

        if (itemDoc.variants && itemDoc.variants.length > 0) {
          itemDoc.variants.forEach((v: any) => {
            if (!v.supplierPrices) v.supplierPrices = []
            v.supplierPrices.push({
              ...supplierPriceEntry,
              price: Math.round(v.basePrice * (0.6 + Math.random() * 0.2))
            })
            v.lastImportPrice = v.supplierPrices[v.supplierPrices.length - 1].price
          })
        }
        await itemDoc.save()
      }
    }
  }
  console.info('distributed items to suppliers and enriched pricing')

  // Seed inventory for items
  const itemsList = await Item.find({}).lean()
  if (warehouses.length > 0) {
    for (const item of itemsList) {
      // Pick 1 or 2 random warehouses for each item/variant
      const targetWarehouses = warehouses.length > 1
        ? [...warehouses].sort(() => 0.5 - Math.random()).slice(0, Math.floor(Math.random() * 2) + 1)
        : warehouses

      if (item.type === 'variable' && item.variants && item.variants.length > 0) {
        for (const variant of item.variants) {
          for (const wh of targetWarehouses) {
            const variantStock = Math.floor(Math.random() * 30) + 5

            // Use Service to modify stock (Initial Seed)
            await modifyStock(null as any, {
              itemId: item._id.toString(),
              variantId: variant._id.toString(),
              warehouseId: wh._id.toString(),
              quantityChange: variantStock,
              type: 'adjustment_inc',
              referenceId: item._id,
              referenceModel: 'InventoryAdjustment',
              reason: 'Initial Seed Stock',
              userId: performerId
            })

            // Seed Item Serials if enabled
            if ((variant as any).hasImei || item.hasImei) {
              const serials = []
              for (let i = 0; i < variantStock; i++) {
                serials.push({
                  code: `${variant.sku || item.sku}-SN-${wh.code}-${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
                  itemId: item._id,
                  variantId: variant._id,
                  warehouseId: wh._id,
                  status: 'available',
                  importedAt: Date.now() - Math.floor(Math.random() * 10000000)
                })
              }
              await ItemSerial.insertMany(serials)
            }
          }
        }
      } else {
        for (const wh of targetWarehouses) {
          const initialStock = Math.floor(Math.random() * 50) + 10

          // Use Service to modify stock (Initial Seed)
          await modifyStock(null as any, {
            itemId: item._id.toString(),
            warehouseId: wh._id.toString(),
            quantityChange: initialStock,
            type: 'adjustment_inc',
            referenceId: item._id,
            referenceModel: 'InventoryAdjustment',
            reason: 'Initial Seed Stock',
            userId: performerId
          })

          // Seed Item Serials if enabled
          if (item.hasImei) {
            const serials = []
            for (let i = 0; i < initialStock; i++) {
              serials.push({
                code: `${item.sku}-SN-${wh.code}-${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
                itemId: item._id,
                warehouseId: wh._id,
                status: 'available',
                importedAt: Date.now() - Math.floor(Math.random() * 10000000)
              })
            }
            await ItemSerial.insertMany(serials)
          }
        }
      }
    }
    console.info(`seeded inventory across ${warehouses.length} warehouses`)

    // Sync total stock for each item to ensure Item.stock is correct
    for (const item of itemsList) {
      await syncTotalStock(item._id.toString())
    }
  }
}

export async function seedWarehouses(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Warehouse, reset)
  const warehouses = warehousesData
  const created = []
  for (const wh of warehouses) {
    const payload = { ...wh } as any

    const item = await Warehouse.findOneAndUpdate({ code: wh.code }, payload, { upsert: true, returnDocument: 'after' }).lean()
    created.push(item)
  }
  console.info('seeded warehouses')
  return created
}

export async function seedSuppliers(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Supplier, reset)
  const suppliers = suppliersData
  const created = []
  for (const sup of suppliers) {
    const item = await Supplier.findOneAndUpdate({ title: sup.title }, sup, { upsert: true, returnDocument: 'after' }).lean()
    created.push(item)
  }
  console.info('seeded suppliers')
  return created
}

export async function seedPurchaseOrders(adminUser: any, suppliers: any[], warehouses: any[], reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(PurchaseOrder, reset)
  await cleanCollection(PaymentTransaction, reset)
  await cleanCollection(InventoryTransaction, reset)

  if (suppliers.length === 0 || warehouses.length === 0) return

  const items = await Item.find({}).limit(10)
  const start2026 = new Date('2026-01-01T00:00:00').getTime()

  const purchaseOrders = [
    {
      supplierId: suppliers[0]._id.toString(),
      warehouseId: warehouses[Math.floor(Math.random() * warehouses.length)]._id.toString(),
      status: 'completed',
      paymentStatus: 'paid',
      expectedDeliveryDate: start2026 + 1000 * 60 * 60 * 24 * 5,
      createdAt: start2026,
      createdBy: adminUser._id.toString(),
      items: items.slice(0, 3).map(it => {
        const hasVariants = it.type === 'variable' && it.variants && it.variants.length > 0
        const variant = hasVariants ? it.variants[0] : null
        return {
          itemId: it._id.toString(),
          variantId: variant ? variant._id.toString() : undefined,
          sku: variant?.sku || it.sku,
          orderedQuantity: 10,
          receivedQuantity: 10,
          price: it.lastImportPrice || 100000,
          total: (it.lastImportPrice || 100000) * 10
        }
      })
    },
    {
      supplierId: suppliers[Math.min(1, suppliers.length - 1)]._id.toString(),
      warehouseId: warehouses[Math.floor(Math.random() * warehouses.length)]._id.toString(),
      status: 'completed',
      paymentStatus: 'paid',
      expectedDeliveryDate: start2026 + 1000 * 60 * 60 * 24 * 10,
      createdAt: start2026 + 1000 * 60 * 60 * 24 * 2,
      createdBy: adminUser._id.toString(),
      items: items.slice(3, 5).map(it => {
        const hasVariants = it.type === 'variable' && it.variants && it.variants.length > 0
        const variant = hasVariants ? it.variants[Math.floor(Math.random() * it.variants.length)] : null
        return {
          itemId: it._id.toString(),
          variantId: variant ? variant._id.toString() : undefined,
          sku: variant?.sku || it.sku,
          orderedQuantity: 5,
          receivedQuantity: 5,
          price: it.lastImportPrice || 200000,
          total: (it.lastImportPrice || 200000) * 5
        }
      })
    },
    {
      supplierId: suppliers[0]._id.toString(),
      warehouseId: warehouses[Math.floor(Math.random() * warehouses.length)]._id.toString(),
      status: 'receiving',
      paymentStatus: 'unpaid',
      expectedDeliveryDate: start2026 + 1000 * 60 * 60 * 24 * 25,
      createdAt: start2026 + 1000 * 60 * 60 * 24 * 20,
      createdBy: adminUser._id.toString(),
      items: items.slice(5, 7).map(it => {
        const hasVariants = it.type === 'variable' && it.variants && it.variants.length > 0
        const variant = hasVariants ? it.variants[0] : null
        return {
          itemId: it._id.toString(),
          variantId: variant ? variant._id.toString() : undefined,
          sku: variant?.sku || it.sku,
          orderedQuantity: 10,
          price: it.lastImportPrice || 150000,
          total: (it.lastImportPrice || 150000) * 10
        }
      })
    }
  ]

  for (const po of purchaseOrders) {
    const code = await generateCodeCounter('PO', 'purchase_orders', 'YYMM')
    const totalAmount = po.items.reduce((sum, item) => sum + (item.total || 0), 0)

    const createdPO = await PurchaseOrder.create({ ...po, totalAmount, code })

    // Use Purchase Order Service to complete the order realistically
    if (createdPO.status === 'completed' || createdPO.status === 'receiving') {
      // Temporarily mark as receiving to allow completion service
      createdPO.status = 'receiving'
      await createdPO.save()

      await completePurchaseOrder(
        createdPO._id.toString(),
        adminUser._id.toString(),
        `Seed Completion: ${createdPO.code}`,
        createdPO.paymentStatus === 'paid' ? { type: 'now', method: 'banking' } : { type: 'debt' },
        true
      )
    }
  }
  console.info('seeded purchase orders and payment transactions')
}

export async function seedCustomers(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  // Deprecated: Customers are seeded via seedUsers
  console.info('seeded customers (skipped - handled in seedUsers)')
}

export async function seedOrders(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Order, reset)
  await cleanCollection(Payment, reset)
  await cleanCollection(PaymentTransaction, reset)
  // const count = await Order.countDocuments()
  // if (count >= 20) return

  const customers = await Customer.find({})

  const userIds = customers.map(c => c.userId).filter(Boolean)
  const linkedUsers = await User.find({ _id: { $in: userIds } }).lean()
  const userMap = new Map<string, any>()
  linkedUsers.forEach(u => {
    userMap.set(u._id.toString(), u)
  })
  const availableItems = await Item.find({ status: 'published' }).lean()

  if (customers.length === 0 || availableItems.length === 0) return

  const orders = []
  const statuses = ['pending', 'processing', 'shipped', 'completed', 'cancelled'] as any
  const paymentStatuses = ['unpaid', 'paid', 'refunded'] as any

  // Ensure every customer has at least 2-3 orders
  for (const customer of customers) {
    const linkedUser = customer.userId ? userMap.get(customer.userId.toString()) : null
    const ordersCount = Math.floor(Math.random() * 3) + 2

    for (let i = 0; i < ordersCount; i++) {
      // Pick 1-5 random items
      const itemCount = Math.floor(Math.random() * 5) + 1
      const orderItems = []
      let totalAmount = 0

      for (let j = 0; j < itemCount; j++) {
        const item = availableItems[Math.floor(Math.random() * availableItems.length)]
        if (!item) continue

        const quantity = Math.floor(Math.random() * 3) + 1
        const hasVariants = item.type === 'variable' && item.variants && item.variants.length > 0
        const variant = hasVariants ? item.variants[Math.floor(Math.random() * item.variants.length)] : null

        const price = variant?.salePrice || item.salePrice || item.basePrice || 0

        orderItems.push({
          itemId: item._id.toString(),
          variantId: variant ? variant._id.toString() : undefined,
          itemName: item.title?.en || 'Item',
          price: price,
          quantity: quantity,
          sku: variant?.sku || item.sku,
          thumbnail: typeof item.thumbnail === 'string' ? item.thumbnail : (item.thumbnail as any)?.url
        })
        totalAmount += price * quantity
      }

      const orderStatus = statuses[Math.floor(Math.random() * statuses.length)]
      let payStatus = paymentStatuses[0] // unpaid
      if (orderStatus === 'completed' || orderStatus === 'shipped' || orderStatus === 'processing') {
        payStatus = Math.random() > 0.2 ? 'paid' : 'unpaid'
      }

      const start2026 = new Date('2026-01-01T00:00:00').getTime()
      const endRange = 24 * 24 * 60 * 60 * 1000
      const createdAt = start2026 + Math.floor(Math.random() * endRange)

      orders.push({
        customerId: customer._id,
        userId: linkedUser ? linkedUser._id : undefined,
        shippingAddress: {
          fullName: linkedUser?.profile?.fullName || 'Customer',
          phone: linkedUser?.profile?.phone || '0123456789',
          street: '123 Random St',
          city: 'Ho Chi Minh',
          country: 'Vietnam'
        },
        items: orderItems,
        totalAmount: totalAmount,
        itemsPrice: totalAmount,
        shippingFee: 0,
        discountAmount: 0,
        orderStatus: orderStatus,
        paymentStatus: payStatus,
        createdAt,
        updatedAt: createdAt
      })
    }
  }

  const adminUser = await User.findOne({ username: 'admin' }).lean()
  const adminId = adminUser?._id?.toString() || ''

  for (const o of orders) {
    try {
      // Use Commerce Service to create order (Reserves stock)
      const createdOrder = await commerceService.createOrder({
        customerId: o.customerId.toString(),
        items: o.items.map(it => ({
          itemId: it.itemId,
          variantId: it.variantId,
          quantity: it.quantity,
          price: it.price
        })),
        shippingAddress: o.shippingAddress,
        note: `Seed Order ${o.orderStatus}`,
        userId: adminId // Operator is Admin
      })

      // Update timestamps if needed (but service uses Date.now())
      // If we want to ship/complete
      if (['shipped', 'completed', 'processing'].includes(o.orderStatus)) {
        if (o.orderStatus === 'processing' || o.orderStatus === 'shipped' || o.orderStatus === 'completed') {
          await commerceService.confirmOrder(createdOrder._id.toString(), adminUser?._id?.toString() || '')
        }

        if (o.orderStatus === 'shipped' || o.orderStatus === 'completed') {
          await commerceService.shipOrder(createdOrder._id.toString(), adminUser?._id?.toString() || '')
        }

        if (o.orderStatus === 'completed') {
          await commerceService.completeOrder(createdOrder._id.toString(), adminUser?._id?.toString() || '')
        }
      } else if (o.orderStatus === 'cancelled') {
        await commerceService.cancelOrder(createdOrder._id.toString(), adminUser?._id?.toString() || '')
      }
    } catch (err: any) {
      console.warn(`Failed to seed order for ${o.customerId}:`, err.message)
    }
  }

  console.info('seeded orders and payment transactions')
}

export async function seedQuotations(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Quotation, reset)

  const customers = await Customer.find({}).lean()
  const availableItems = await Item.find({ status: 'published' }).lean()
  const staffUsers = await User.find({ role: { $in: ['ADMIN', 'MANAGER', 'ROOT', 'SALES_STAFF'] } }).lean()
  const warehouses = await Warehouse.find({}).lean()

  if (customers.length === 0 || availableItems.length === 0) return

  const userIds = customers.map(c => c.userId).filter(Boolean)
  const linkedUsers = await User.find({ _id: { $in: userIds } }).lean()
  const userMap = new Map<string, any>()
  linkedUsers.forEach(u => userMap.set(u._id.toString(), u))

  const adminUser = staffUsers.find(u => u.username === 'admin') || staffUsers[0]
  const defaultWarehouse = warehouses[0] || null
  const orders = await Order.find({}).lean()

  const templates = quotationsData
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000

  for (let idx = 0; idx < templates.length; idx++) {
    const template = templates[idx]
    const customer = customers[idx % customers.length]
    if (!template || !customer) continue

    const linkedUser = customer.userId ? userMap.get(customer.userId.toString()) : null
    const assignedStaff = staffUsers.length > 0 ? staffUsers[idx % staffUsers.length] : null

    const itemCount = Math.min(availableItems.length, (idx % 3) + 1)
    const startItemIdx = (idx * 2) % availableItems.length
    const quotationItems = []
    let itemsPrice = 0
    let estimatedCost = 0

    for (let j = 0; j < itemCount; j++) {
      const item = availableItems[(startItemIdx + j) % availableItems.length]
      if (!item) continue

      const hasVariants = item.type === 'variable' && item.variants && item.variants.length > 0
      const variant = hasVariants ? item.variants[0] : null
      const basePrice = Number(variant?.salePrice || variant?.basePrice || item.salePrice || item.basePrice || 100000)
      const importPrice = Number(variant?.lastImportPrice || item.lastImportPrice || Math.round(basePrice * 0.7))
      const quantity = (j + 1) * 2

      let quotedPrice = basePrice
      if (template.status === 'quoted' || template.status === 'confirmed' || template.status === 'converted') {
        quotedPrice = Math.round(basePrice * 0.95)
      }

      const requestedPrice = template.status === 'revision_requested'
        ? Math.round(basePrice * 0.9)
        : null

      itemsPrice += quotedPrice * quantity
      estimatedCost += importPrice * quantity

      quotationItems.push({
        itemId: item._id,
        variantId: variant?._id || null,
        supplierId: (item as any).supplierId || null,
        itemName: typeof item.title === 'object' ? (item.title.vi || item.title.en || 'Product') : String(item.title || 'Product'),
        sku: variant?.sku || item.sku || '',
        attributes: variant?.attributes || {},
        thumbnail: typeof item.thumbnail === 'string' ? item.thumbnail : (item.thumbnail as any)?.url || '',
        uom: item.uom || 'pcs',
        importPrice,
        basePrice,
        quotedPrice,
        requestedPrice,
        quantity,
        note: `Item note ${j + 1}`
      })
    }

    const discountAmount = template.discountAmount || 0
    const shippingFee = template.shippingFee || 0
    const totalAmount = Math.max(0, itemsPrice + shippingFee - discountAmount)
    const estimatedProfit = totalAmount - estimatedCost

    const code = await generateCodeCounter('QUO', 'quotations', 'YYMM', 4)
    const createdAt = now - ((templates.length - idx) * 2 * dayMs)
    let validUntil: number | null = createdAt + (14 * dayMs)
    if (template.status === 'expired') {
      validUntil = createdAt + (3 * dayMs)
    }

    const convertedOrder = template.status === 'converted' && orders.length > 0
      ? (orders[idx % orders.length]?._id || null)
      : null

    await Quotation.create({
      code,
      version: template.status === 'revision_requested' ? 2 : 1,
      customerId: customer._id,
      userId: template.channel === 'portal' && linkedUser ? linkedUser._id : (adminUser?._id || customer._id),
      assignedStaffId: assignedStaff?._id || null,
      channel: template.channel,
      status: template.status,
      validUntil,
      warehouseId: defaultWarehouse?._id || null,
      convertedOrderId: convertedOrder,
      items: quotationItems,
      itemsPrice,
      discountAmount,
      shippingFee,
      totalAmount,
      estimatedCost,
      estimatedProfit,
      shippingAddress: {
        fullName: linkedUser?.name || linkedUser?.profile?.fullName || customer.fullName || 'Customer',
        phone: customer.phone || '0901234567',
        street: '123 Nguyen Trai',
        ward: 'Ward 1',
        district: 'District 5',
        city: 'Ho Chi Minh',
        country: 'Vietnam'
      },
      customerNote: template.customerNote,
      adminNote: template.adminNote,
      internalNote: template.internalNote,
      isDeleted: false,
      createdAt,
      updatedAt: createdAt
    })
  }

  console.info('seeded quotations')
}

export async function seedShippingCarriers(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(ShippingCarrier, reset)
  await cleanCollection(Shipment, reset)

  const warehouses = await Warehouse.find({}).lean()

  for (const carrier of shippingCarriersData) {
    const warehouseMappings = warehouses.map((w: any) => ({
      warehouseId: w._id,
      carrierStoreId: `${carrier.code.toUpperCase()}_STORE_${w.code || w._id.toString().slice(-4)}`,
      senderName: w.contactName || w.title || 'Central Warehouse',
      senderPhone: w.phone || '0901234567',
      provinceCode: '79',
      districtCode: '760',
      wardCode: '26734',
      address: w.address || '123 Nguyen Trai, Ho Chi Minh'
    }))

    await ShippingCarrier.findOneAndUpdate(
      { code: carrier.code },
      {
        ...carrier,
        warehouseMappings
      },
      { upsert: true, returnDocument: 'after' }
    )
  }

  console.info('seeded shipping carriers')
}

// Helper seeds
export async function seedItemCategories(itemTags: any[] = [], reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(ItemCategory, reset)
  const cats = itemCategoriesData
  for (const c of cats) {
    const exists = await ItemCategory.findOne({ 'slug.en': c.slug.en })
    if (!exists) {
      const categoryData = { ...c } as any
      if (categoryData.tags && categoryData.tags.length > 0) {
        categoryData.tags = await keywordService.syncTags(categoryData.tags, 'item')
      }
      if (categoryData.seo?.keywords) {
        categoryData.seo.keywords = await keywordService.syncKeywords(categoryData.seo.keywords, 'item')
      }
      await ItemCategory.create({ ...categoryData, tenantId: 'default' })
    }
  }
  console.info('seeded item categories')
}

export async function seedContentCategories(contentTags: any[] = [], reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(ContentCategory, reset)
  const cats = contentCategoriesData
  for (const c of cats) {
    const exists = await ContentCategory.findOne({ 'slug.en': c.slug.en })
    if (!exists) {
      const categoryData = { ...c } as any
      if (categoryData.tags && categoryData.tags.length > 0) {
        categoryData.tags = await keywordService.syncTags(categoryData.tags, 'content')
      }
      if (categoryData.seo?.keywords) {
        categoryData.seo.keywords = await keywordService.syncKeywords(categoryData.seo.keywords, 'content')
      }
      await ContentCategory.create({ ...categoryData, tenantId: 'default' })
    }
  }
  console.info('seeded content categories')
}

export async function seedCustomerSegments(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(CustomerSegment, reset)
  const segs = customerSegmentsData
  for (const s of segs) {
    await CustomerSegment.findOneAndUpdate({ code: s.code }, s, { upsert: true, returnDocument: 'after' }).lean()
  }
  console.info('seeded customer segments')
}

export async function seedCompany(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Company, reset)
  const companies = companyData
  for (const c of companies) {
    await Company.create(c)
  }
  console.info('seeded company')
}

export async function seedKeywords(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Keywords, reset)

  const results: any = {}

  for (const [key, data] of Object.entries(keywordsData)) {
    const list = []
    if (Array.isArray(data)) {
      for (const t of (data as any[])) {
        const slug = t.slug || toSlug(t.title)
        const type = t.type || 'tag'
        const tag = await Keywords.findOneAndUpdate(
          { slug, type },
          { ...t, slug, type },
          { upsert: true, returnDocument: 'after' }
        ).lean()
        list.push(tag)
      }
    }
    results[key] = list
  }

  console.info('seeded keywords (tags, keywords, hashtags)')
  return {
    contentTags: results.content || [],
    itemTags: results.item || [],
    keywords: results.keywords || [],
    hashtags: results.hashtags || []
  }
}

export async function seedAttributes(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Attribute, reset)
  const attrs = attributesData

  for (const attr of attrs) {
    const slug = attr.title.toLowerCase().replace(/\s+/g, '-')
    await Attribute.findOneAndUpdate(
      { title: attr.title, type: attr.type },
      { ...attr, slug },
      { upsert: true, returnDocument: 'after' }
    ).lean()
  }
  console.info('seeded attributes')
}

export async function seedOptions(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Option, reset)
  const opts = optionsData

  for (const opt of opts) {
    // Generate code if missing (though seed data has it)
    await Option.findOneAndUpdate(
      { code: opt.code },
      opt,
      { upsert: true, returnDocument: 'after' }
    ).lean()
  }
  console.info('seeded options')
}

export async function seedSystemData(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(SystemData, reset)
  const data = systemData

  if (!Array.isArray(data)) return

  for (const item of data) {
    // Upsert based on code and type to avoid duplicates
    await SystemData.findOneAndUpdate(
      { code: item.code, type: item.type },
      item,
      { upsert: true, returnDocument: 'after' }
    ).lean()
  }
  console.info('seeded system data')
}

export async function seedNotifications(adminUser: any, reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  const provider = configService.get('notification_provider', 'firebase')
  if (provider === 'firebase') {
    console.info('Skipping notification seed for firebase provider')
    return
  }

  await cleanCollection(Notification, reset)
  await cleanCollection(NotificationTask, reset)
  const notifications = notificationsData

  if (notifications.length === 0) return

  // Only seed the first notification
  const firstNotification = notifications[0] as any
  if (!firstNotification) return

  await notificationService.broadcast({
    title: firstNotification.title,
    message: firstNotification.message,
    type: firstNotification.type || 'system',
    recipientType: 'all',
    priority: firstNotification.priority || 'normal',
    actionUrl: firstNotification.actionUrl,
    correlationId: `seed_${Date.now()}`
  })

  console.info(`seeded first notification via service`)
}

export async function seedMenus(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  await cleanCollection(Menu, reset)
  await cleanCollection(MenuItem, reset)
  const menus = menusData

  const allRoutes = await SystemRoute.find().lean()

  for (const m of menus) {
    // Deep copy to avoid mutating imported data
    const menuData = JSON.parse(JSON.stringify(m))
    const items = menuData.items || []
    delete menuData.items

    // Handle defaultRoles mapping
    if (menuData.settings && menuData.settings.defaultRoles && Array.isArray(menuData.settings.defaultRoles)) {
      const roleTitles = menuData.settings.defaultRoles as string[]
      const roleIds = []

      for (const roleTitle of roleTitles) {
        if (typeof roleTitle === 'string') {
          const role = await Role.findOne({ title: roleTitle })
          if (role) {
            roleIds.push(role._id)

            // Update allowedRoutes for the role if specified in menu settings
            const allowedNameRoutes = menuData.settings.allowedNameRoutes
            if (allowedNameRoutes && Array.isArray(allowedNameRoutes)) {
              const existingIds = new Set() // new Set((role.allowedRoutes || []).map((id: any) => id.toString()))

              for (const name of allowedNameRoutes) {
                // Find exact match by route NAME
                const route = allRoutes.find(r => r.name === name)
                if (route) {
                  existingIds.add(route._id.toString())
                }
              }

              role.allowedRoutes = Array.from(existingIds) as any
              await role.save()
            }
          }
        }
      }

      menuData.settings.defaultRoles = roleIds
    }

    // Remove allowedNameRoutes from settings as it is not part of Menu schema
    if (menuData.settings && menuData.settings.allowedNameRoutes) {
      delete menuData.settings.allowedNameRoutes
    }

    // Create Menu
    const menu = await Menu.findOneAndUpdate(
      { 'slug.en': m.slug.en },
      menuData,
      { upsert: true, returnDocument: 'after' }
    ).lean()

    // Create Items
    // Clear existing items for this menu before recreating
    await MenuItem.deleteMany({ menu: menu?._id as any })

    const createItems = async (itemList: any[], pid: any = null) => {
      for (let i = 0; i < itemList.length; i++) {
        const item = itemList[i]
        const children = item.children || []
        delete item.children

        // Resolve refId if provided as string
        let refId = item.refId
        let resolvedUrl = item.url
        if (typeof refId === 'string' && item.type !== 'url') {
          let model: any = null
          switch (item.type) {
            case 'item_category':
            case 'item_categories':
            case 'ItemCategory':
            case 'product_category':
              model = ItemCategory; break

            case 'post_category':
            case 'page_category':
            case 'content_category':
            case 'content_categories':
            case 'ContentCategory':
              model = ContentCategory; break

            case 'post':
            case 'page':
            case 'posts':
            case 'pages':
            case 'Content':
              model = Content; break

            case 'item':
            case 'items':
            case 'Item':
            case 'product':
              model = Item; break

            case 'tags':
            case 'keywords':
            case 'Keywords':
              model = Keywords; break
          }

          if (model) {
            const found = await model.findOne({ $or: [{ 'slug.en': refId }, { 'slug.vi': refId }] })
            if (found) {
              refId = found._id
              // Optimization: store the slug in the url field so it works without population
              if (!resolvedUrl && found.slug) {
                resolvedUrl = found.slug
              }
            } else {
              // Ignore warning for "virtual" slugs that are handled by the frontend to show all items
              const isVirtualSlug = ['news', 'tin-tuc', 'all', 'items', 'san-pham'].includes(refId)
              if (!isVirtualSlug) {
                console.warn(`Seed Warning: Could not find ${item.type} with slug: ${refId}`)
              }
              refId = null
            }
          }
        }

        const createdItem = await MenuItem.create({
          ...item,
          refId,
          url: resolvedUrl,
          menu: menu?._id as any,
          pid: pid,
          sort: item.sort || i,
          isVisible: item.isVisible !== undefined ? item.isVisible : true
        })

        if (children.length > 0) {
          await createItems(children, createdItem._id)
        }
      }
    }

    await createItems(items)
  }
  console.info('seeded menus')
}

export async function seedGroup(group: string, reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  const mode = reset
  console.info(`Seeding group: ${group}...`)

  switch (group) {
    case 'system': // Group 0: System Fundamentals
      await seedSystemConfigs(mode)
      await seedRoutes(mode)
      await seedRoles(mode)
      await seedSystemData(mode)
      break

    case 'org': // Group 1: Organization & Users
      await seedCompany(mode)
      const rolesOrg = await Role.find()
      await seedUsers(rolesOrg, mode)
      const adminOrg = await User.findOne({ username: 'admin' })
      if (adminOrg) await seedNotifications(adminOrg, mode)
      await seedHRModule(mode)
      break

    case 'content': // Group 2: Content Management
      const { contentTags } = await seedKeywords(mode)
      await seedContentCategories(contentTags, mode)
      const adminContent = await User.findOne({ username: 'admin' })
      if (adminContent) {
        // await seedPosts(adminContent, contentTags, mode)
        await seedPages(adminContent, mode)
      }
      await seedMenus(mode)
      break

    case 'catalog': // Group 3: Product Catalog
      const { itemTags } = await seedKeywords(mode)
      await seedOptions(mode)
      await seedAttributes(mode)
      await seedItemCategories(itemTags, mode)
      const warehousesCatalog = await seedWarehouses('keep')
      const adminCatalog = await User.findOne({ username: 'admin' })
      await seedItems(warehousesCatalog, itemTags, mode, adminCatalog)
      break

    case 'sales': // Group 4: Sales & CRM
      await seedCustomerSegments(mode)
      await seedCustomers(mode)
      await seedOrders(mode)
      await seedQuotations(mode)
      break

    case 'inventory': // Group 5: Logistics & Supply Chain
      const warehousesInv = await seedWarehouses(mode)
      const suppliersInv = await seedSuppliers(mode)
      const adminInv = await User.findOne({ username: 'admin' })
      const itemTagsInv = (await seedKeywords('keep')).itemTags
      await seedItems(warehousesInv, itemTagsInv, 'keep', adminInv)
      if (adminInv) await seedPurchaseOrders(adminInv, suppliersInv, warehousesInv, mode)
      await seedShippingCarriers(mode)
      break

    default:
      throw new Error(`Unknown group: ${group}`)
  }

  console.info(`Group ${group} seeded successfully`)
}

export async function clearGroup(group: string, reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  console.info(`Clearing group: ${group}...`)
  const mode = reset

  switch (group) {
    case 'system': // Group 0
      await cleanCollection(SystemConfig, mode)
      await cleanCollection(SystemData, mode)
      await cleanCollection(SystemRoute, mode)
      await cleanCollection(Role, mode)
      await cleanCollection(Counter, mode)
      break

    case 'org': // Group 1
      await cleanCollection(Company, mode)
      await cleanCollection(User, mode)
      await cleanCollection(StaffProfile, mode)
      await cleanCollection(Attendance, mode)
      await cleanCollection(SalaryConfig, mode)
      await cleanCollection(Payroll, mode)
      await cleanCollection(Notification, mode)
      await cleanCollection(NotificationTask, mode)
      break

    case 'content': // Group 2
      if (mode === true || mode === 'drop') {
        await dropCollection(Content)
      } else {
        await Content.deleteMany({ type: { $in: ['post', 'page'] } })
      }
      await cleanCollection(ContentCategory, mode)
      await cleanCollection(Menu, mode)
      await cleanCollection(MenuItem, mode)
      break

    case 'catalog': // Group 3
      await cleanCollection(Item, mode)
      await cleanCollection(Inventory, mode)
      await cleanCollection(InventoryTransaction, mode)
      await cleanCollection(ItemCategory, mode)
      await cleanCollection(Option, mode)
      await cleanCollection(Attribute, mode)
      await cleanCollection(Keywords, mode)
      break

    case 'sales': // Group 4
      await cleanCollection(Order, mode)
      await cleanCollection(Quotation, mode)
      await cleanCollection(Payment, mode)
      await cleanCollection(PaymentTransaction, mode)
      await cleanCollection(Customer, mode)
      await cleanCollection(CustomerSegment, mode)
      break

    case 'inventory': // Group 5
      await cleanCollection(Warehouse, mode)
      await cleanCollection(Supplier, mode)
      await cleanCollection(PurchaseOrder, mode)
      await cleanCollection(ShippingCarrier, mode)
      await cleanCollection(Shipment, mode)
      break

    default:
      throw new Error(`Unknown group: ${group}`)
  }

  console.info(`Group ${group} cleared successfully`)
}

/**
 * Seed HR Module
 */
export async function seedHRModule(reset: boolean | 'drop' | 'delete' | 'keep' = false) {
  if (reset === true || reset === 'drop') {
    await cleanCollection(StaffProfile, reset)
    await cleanCollection(Attendance, reset)
    await cleanCollection(SalaryConfig, reset)
    await cleanCollection(Payroll, reset)
  }

  const staffUsers = await User.find({ type: 'staff' })
  const hrUsers = await User.find({ type: 'hr' })
  const allEmployees = [...staffUsers, ...hrUsers]

  if (allEmployees.length === 0) return

  // 1. Seed Staff Profiles & Salary Config
  for (const employee of allEmployees) {
    // Profile
    await StaffProfile.findOneAndUpdate(
      { userId: employee._id },
      {
        userId: employee._id,
        positionCode: employee.type === 'hr' ? 'manager' : 'staff',
        jobDescription: `Professional ${employee.type} at our company`,
        workStatus: 'official'
      },
      { upsert: true, returnDocument: 'after' }
    ).lean()

    // Salary Config
    await SalaryConfig.findOneAndUpdate(
      { userId: employee._id },
      {
        userId: employee._id,
        baseSalary: employee.type === 'staff' ? 8000000 : 12000000,
        allowances: [
          { title: 'Lunch', amount: 500000 },
          { title: 'Travel', amount: 200000 }
        ],
        effectiveDate: Date.now()
      },
      { upsert: true, returnDocument: 'after' }
    ).lean()

    // 2. Seed Attendances (last 7 days)
    const now = new Date()
    for (let i = 0; i < 7; i++) {
      const date = new Date(now)
      date.setDate(now.getDate() - i)
      const dateStr = date.toISOString().split('T')[0] // YYYY-MM-DD

      await Attendance.findOneAndUpdate(
        { userId: employee._id, date: dateStr },
        {
          userId: employee._id,
          date: dateStr,
          checkIn: date.setHours(8, Math.floor(Math.random() * 30), 0, 0),
          checkOut: date.setHours(17, Math.floor(Math.random() * 30), 0, 0),
          status: Math.random() > 0.1 ? 'present' : 'late',
          warehouseId: employee.warehouseId
        },
        { upsert: true, returnDocument: 'after' }
      ).lean()
    }

    // 3. Seed Payroll (Current month and last month)
    const currentMonth = now.getMonth() + 1
    const currentYear = now.getFullYear()

    // Last Month (Paid)
    let lastMonth = currentMonth - 1
    let lastYear = currentYear
    if (lastMonth === 0) {
      lastMonth = 12
      lastYear--
    }

    await Payroll.findOneAndUpdate(
      { userId: employee._id, month: lastMonth, year: lastYear },
      {
        userId: employee._id,
        month: lastMonth,
        year: lastYear,
        totalWorkDays: 22,
        calculatedSalary: employee.type === 'staff' ? 8700000 : 12700000,
        status: 'paid'
      },
      { upsert: true, returnDocument: 'after' }
    ).lean()

    // Current Month (Pending)
    await Payroll.findOneAndUpdate(
      { userId: employee._id, month: currentMonth, year: currentYear },
      {
        userId: employee._id,
        month: currentMonth,
        year: currentYear,
        totalWorkDays: 15,
        calculatedSalary: employee.type === 'staff' ? 8700000 : 12700000,
        status: 'pending'
      },
      { upsert: true, returnDocument: 'after' }
    ).lean()
  }

  console.info('Seeded HR Module')
}
