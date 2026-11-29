// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-03-01',
  modules: [
    ...(process.env.NODE_ENV === 'development' ? ['@nuxt/eslint'] : []), // '@nuxt/eslint',
    '@nuxt/ui',
    '@nuxt/image',
    // process.env.NODE_ENV === 'development' ? '@nuxt/scripts' : undefined, // '@nuxt/scripts',
    '@nuxtjs/i18n',
    '@nuxtjs/device',
    '@vueuse/nuxt',
    '@vite-pwa/nuxt',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate'
  ],
  ssr: false,
  future: { compatibilityVersion: 4 },
  devtools: { enabled: false },

  // Runtime configuration
  runtimeConfig: {
    // Private keys (server-side only)
    mongodb_uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
    mongodb_history_uri: process.env.MONGODB_HISTORY_URI || 'mongodb://localhost:27017',
    mongodb_name: process.env.MONGODB_NAME || 'nuxt4-cms',
    website_url: process.env.WEBSITE_URL || 'http://localhost:3001',
    revalidate_secret: process.env.REVALIDATE_SECRET || '06e68e6f6d00b0b978684f09fe41ac8f993ba25eb305ca5ae271a17aca6640ec', // 'nuxt4-cms-secret-200990',
    // Web Push VAPID Keys (server-side only)
    // vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
    // vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
    // vapidSubject: process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    // JWT Secrets (server-side only)
    jwtSecret: process.env.JWT_SECRET || '333e1c0daaefe4e2a6c22c4688ed9250ed359477b62569dfc17ea893b0db8080',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || '0d5a5b729b297314cdcb8d0a61e0c84aeb49f079a4110563917140b6b67b0bd1',
    jwtExpire: process.env.JWT_EXPIRE || '1h',
    jwtRefreshExpire: process.env.JWT_REFRESH_EXPIRE || '7d',
    // Public keys (client-side accessible)
    public: {
      apiBase: process.env.PUBLIC_API_BASE || '/api',
      cmsUrl: process.env.PUBLIC_CMS_URL || '',
      partykitHost: ''
    }
  },

  pwa: {
    // strategies: sw ? 'injectManifest' : 'generateSW',
    // srcDir: sw ? 'service-worker' : undefined,
    // filename: sw ? 'sw.ts' : undefined,
    registerType: 'autoUpdate',
    manifest: {
      id: process.env.PWA_ID || 'nuxt4-cms-pwa',
      scope: '/',
      name: process.env.PWA_NAME || 'Nuxt4 CMS',
      short_name: process.env.PWA_SHORT_NAME || 'Nuxt4 CMS',
      description: process.env.PWA_DESCRIPTION || 'A production-ready CMS powered by Nuxt UI',
      theme_color: process.env.PWA_THEME_COLOR || '#ffffff',
      background_color: process.env.PWA_BG_COLOR || '#ffffff',
      display: 'standalone',
      orientation: 'portrait',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png'
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ]
    },
    workbox: {
      importScripts: ['/push-sw.js'],
      navigateFallback: '/', // null,
      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true,
      globIgnores: ['**/node_modules/**/*', 'push-sw.js', 'workbox-*.js'],
      globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,svg,ico}']
    },
    devOptions: {
      // enabled: true,
      enabled: process.env.NODE_ENV === 'development',
      type: 'module',
      suppressWarnings: true
    }
  },

  css: ['~/assets/css/main.css'],

  i18n: {
    locales: [
      { code: 'vi', iso: 'vi-VN', name: 'Tiếng Việt', file: 'vi.json' },
      { code: 'en', iso: 'en-US', name: 'English', file: 'en.json' }
    ],
    defaultLocale: 'vi',
    strategy: 'no_prefix',
    langDir: 'locales',
    detectBrowserLanguage: false
    // detectBrowserLanguage: {
    //   useCookie: true,
    //   cookieKey: 'i18n_redirected',
    //   alwaysRedirect: false,
    //   fallbackLocale: 'vi',
    //   redirectOn: 'root'
    // }
  },

  // Auto-import configuration
  imports: {
    dirs: [
      'shared/schemas',
      'shared/types',
      'shared/utils',
      'composables',
      'composables/commerce',
      'composables/content',
      'composables/core',
      'composables/finance',
      'composables/inventory',
      'composables/products',
      'composables/public',
      'composables/services',
      'composables/shared',
      'composables/system',
      'composables/ui',
      'composables/customer',
      'composables/supplier',
      'composables/hr'
    ],
    imports: [
      { name: 'GoogleSheetsClient', from: '~~/shared/google/sheets' },
      { name: 'GoogleDriveClient', from: '~~/shared/google/drive' },
      { name: 'GoogleDocsClient', from: '~~/shared/google/docs' },
      { name: 'GoogleGmailClient', from: '~~/shared/google/gmail' },
      { name: 'GoogleClient', from: '~~/shared/google/client' }
    ]
  },

  // App configuration
  app: {
    head: {
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1',
      htmlAttrs: {
        lang: 'vi'
      }
    }
  },

  // 4. If you are using Nuxt UI, specify the icons you want to use.
  // to avoid @nuxt/icon scanning the entire library and causing lag.
  icon: {
    clientBundle: {
      scan: false // Disable scanning to allow dynamic icons to be fetched at runtime
    }
  },

  image: {
    domains: [
      'res.cloudinary.com',
      'images.unsplash.com',
      'plus.unsplash.com',
      'loremflickr.com',
      'api.dicebear.com',
      'images.pexels.com',
      'cdn.pixabay.com',
      'cdn.stocksnap.io',
      'elements.envato.com'
    ],
    alias: {
      cloudinary: 'https://res.cloudinary.com',
      unsplashPlus: 'https://plus.unsplash.com',
      unsplashImages: 'https://images.unsplash.com',
      loremflickr: 'https://loremflickr.com',
      dicebear: 'https://api.dicebear.com',
      pexels: 'https://images.pexels.com',
      pixabay: 'https://cdn.pixabay.com',
      stocksnap: 'https://cdn.stocksnap.io',
      envato: 'https://elements.envato.com'
    }
  },

  devServer: {
    port: 3000,
    host: '0.0.0.0' // Allow access from other devices on the same network
  },

  ui: {
    experimental: {
      componentDetection: true
    }
  },

  experimental: {
    payloadExtraction: false
  },

  nitro: {
    // preset: 'vercel',
    compressPublicAssets: true,
    externals: {
      external: ['firebase-admin', '@google-cloud/firestore']
    }
  },

  vite: {
    ssr: {
      external: ['mongoose', 'firebase-admin', '@google-cloud/firestore'],
      noExternal: [
        '@unovis/vue',
        '@unovis/ts',
        '@tiptap/extension-text-align',
        '@tiptap/extension-youtube',
        '@tiptap/extension-link',
        '@tiptap/extension-table',
        '@tiptap/extension-table-cell',
        '@tiptap/extension-table-header',
        '@tiptap/extension-table-row',
        '@tiptap/extension-image',
        '@tiptap/extension-bubble-menu',
        '@tiptap/extension-floating-menu',
        '@tiptap/extension-placeholder',
        '@tiptap/extension-mention',
        '@tiptap/extension-emoji',
        '@tiptap/markdown'
      ]
    },
    optimizeDeps: {
      include: [
        '@tiptap/pm/state',
        '@tiptap/pm/model',
        '@tiptap/pm/transform',
        '@tiptap/pm/view',
        '@tiptap/pm/gapcursor',
        '@tiptap/pm/commands',
        '@tiptap/pm/history',
        '@tiptap/pm/keymap',
        '@tiptap/pm/inputrules',
        '@tiptap/pm/schema-list',
        '@tiptap/pm/tables',
        '@tiptap/core',
        '@tiptap/vue-3',
        '@tiptap/extension-text-align',
        '@tiptap/extension-youtube',
        '@tiptap/extension-image',
        '@tiptap/extension-link',
        '@tiptap/extension-table',
        '@tiptap/extension-table-cell',
        '@tiptap/extension-table-header',
        '@tiptap/extension-table-row',
        '@tiptap/extension-bubble-menu',
        '@tiptap/extension-floating-menu',
        '@tiptap/extension-placeholder',
        '@tiptap/extension-mention',
        '@tiptap/extension-emoji',
        '@tiptap/extension-horizontal-rule',
        '@tiptap/markdown',
        '@tiptap/starter-kit',
        '@tiptap/suggestion',
        'prosemirror-state',
        'prosemirror-transform',
        'prosemirror-model',
        'prosemirror-view',
        'prosemirror-gapcursor',
        'prosemirror-tables',
        'prosemirror-commands',
        'prosemirror-history',
        'prosemirror-keymap',
        'prosemirror-inputrules',
        'prosemirror-schema-list',
        'prosemirror-schema-basic',
        'to-px',
        'striptags',
        '@unovis/vue',
        '@unovis/ts'
      ]
    },
    resolve: {
      alias: {
        'striptags': 'striptags/src/striptags.js'
      },
      dedupe: ['@tiptap/pm', '@tiptap/core', '@tiptap/vue-3']
    },
    build: {
      // cssMinify: 'esbuild',
      // minify: 'esbuild', // esbuild is much faster than terser
      // 1. Increase the limit to reduce size error messages.
      sourcemap: false,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 1500
    }
  },

  // TypeScript configuration
  typescript: {
    strict: false,
    typeCheck: false, // Disabled to avoid vite-plugin-checker issues, use `nuxt typecheck` manually
    includeWorkspace: true,
    tsConfig: {
      include: [
        // './shared/types/**/*.d.ts',
        './shared/schemas/**/*'
      ]
    }
  },

  // @ts-ignore
  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  build: {
    // 1. Cast these libraries to run only on the client side.
    transpile: [
      'to-px',
      'd3-array',
      '@unovis/vue',
      '@unovis/ts',
      'shiki',
      '@shikijs/core',
      'sortablejs',
      'firebase',
      'firebase/app',
      '@tiptap/vue-3',
      '@tiptap/core',
      '@tiptap/extension-emoji',
      '@tiptap/extension-link',
      '@tiptap/extension-table',
      '@tiptap/extension-table-cell',
      '@tiptap/extension-table-header',
      '@tiptap/extension-table-row',
      '@tiptap/extension-text-align',
      '@tiptap/extension-youtube',
      '@tiptap/extension-image',
      '@tiptap/extension-bubble-menu',
      '@tiptap/extension-placeholder',
      '@tiptap/extension-drag-handle-vue-3',
      '@tiptap/extension-floating-menu',
      '@tiptap/extension-horizontal-rule',
      '@tiptap/extension-mention',
      '@tiptap/markdown',
      '@tiptap/pm',
      '@tiptap/starter-kit',
      '@tiptap/suggestion'
    ]
  }
})
