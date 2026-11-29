// server/plugins/auto-purge.ts (CMS side)
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('afterResponse', async (event) => {
    try {
      const method = event.method
      const path = event.path
      const status = getResponseStatus(event)

      // Only process successful mutations in admin space
      if (
        !['POST', 'PUT', 'DELETE', 'PATCH'].includes(method) ||
        !path.includes('/api/v1/admin/') ||
        path.includes('/notifications') ||
        status >= 400
      ) return

      // Skip read operations using POST
      const isRead = ['/list', '/search', '/history', '/check', '/validate']
        .some(suffix => path.endsWith(suffix) || path.includes(suffix))
      if (isRead) return

      // Get secret from runtimeConfig for maximum stability
      const config = useRuntimeConfig()
      const secret = config.revalidate_secret
      const { configService } = await import('~~/server/services/config.service')
      const websiteUrl = configService.get('website_url')
      if (!websiteUrl || !secret) {
        console.warn('[auto-purge] Missing websiteUrl or secret in runtimeConfig')
        return
      }

      const PATH_TO_TAG_MAP: Record<string, string> = {
        '/content/posts': 'posts',
        '/content/pages': 'pages',
        '/content/categories': 'categories',
        '/commerce/products': 'products',
        '/commerce/items': 'products',
        '/products': 'products',
        '/keywords': 'tags',
        '/attributes': 'products',
        '/menu': 'bootstrap', // menu is in bootstrap
        '/settings/menu': 'bootstrap',
        '/company': 'bootstrap', // company is in bootstrap
        '/settings': 'system',
        '/system': 'system'
      }

      const tag = Object.entries(PATH_TO_TAG_MAP)
        .find(([p]) => path.includes(p))?.[1]

      // No match → do not purge, avoid purging by mistake
      if (!tag) {
        console.log(`[auto-purge] No tag matched for path: ${path}`)
        return
      }

      // Extract slug specifically from path to purge targeted
      // Example: /api/v1/admin/commerce/products/ao-thun → 'ao-thun'
      const pathSegments = path.split('/').filter(Boolean)
      const adminIndex = pathSegments.findIndex(s => s === 'admin')
      const slugSegment = pathSegments[adminIndex + 3] // segment after resource name
      const key = slugSegment && !['create', 'update', 'delete'].includes(slugSegment)
        ? slugSegment
        : undefined

      const purgePayload: Record<string, any> = { secret, tag }
      if (key) purgePayload.key = key

      // Fire and forget with timeout
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 5000) // 5s timeout
      const url = `${websiteUrl}/api/_internal/purge-cache`
      // console.log('url', url)
      // console.log('purgePayload', purgePayload)
      $fetch(url, {
        method: 'POST',
        body: purgePayload,
        signal: controller.signal
      } as any)
        .then((res) => {
          clearTimeout(timeout)
          // console.info(`[auto-purge] ✅ tag=${tag} key=${key || 'none'}`, res)
        })
        .catch((e) => {
          clearTimeout(timeout)
          // Silently fail — Do not block CMS response.
          // console.warn(`[auto-purge] ❌ Failed to purge tag=${tag}:`, e?.message || e)
        })
    } catch (e) {
      // Fail silent — Do not throw from afterResponse hook.
    }
  })
})
