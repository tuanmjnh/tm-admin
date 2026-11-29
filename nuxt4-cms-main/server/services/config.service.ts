import { SystemConfig } from '~~/server/models/SystemConfig'

// Global variable cached in RAM
let configCache: Record<string, any> | null = null

const defaultValues = {
  // Public
  site_name: 'Nuxt4 CMS',
  site_icon: 'i-lucide-layout-dashboard',
  site_favicon: '/favicon.ico',
  site_description: 'Leading the digital transformation with premium SEO-optimized content and high-performance e-commerce solutions built on cutting-edge Nuxt4 architecture.',
  site_footer_text: '© 2026 Nuxt4 CMS. All rights reserved.',
  cms_url: 'https://localhost:3000',
  api_url: '/api/v1',
  website_url: 'https://localhost:3001',
  keywords: 'CRM, Inventory Management, News CMS, Product Management, Enterprise Solutions',
  maintenance_mode: false,
  public_registration: true,
  copyright: 'tuanmjnh',
  content_locales: ['vi', 'en'],
  content_locale: 'vi',
  finance_settings: {
    default_currency: 'VND',
    currency_display: 'symbol', // "symbol" | "code" | "name"
    thousand_separator: '.',
    decimal_separator: ',',
    decimal_digits: 0
  },
  date_settings: {
    date_format: 'dd/MM/yyyy',
    time_format: 'HH:mm',
    datetime_format: 'dd/MM/yyyy HH:mm',
    timezone: 'Asia/Ho_Chi_Minh',
    display_timezone: true,
    first_day_of_week: 1 // 1 for Monday, 0 for Sunday
  },
  // Private
  // db_seeded: false,
  // jwt_secret: process.env.JWT_SECRET || '43909970-552c-4065-8df7-ba4c33a31b1a',
  // jwt_refresh_secret: process.env.JWT_REFRESH_SECRET || '32cd5427-f62e-4bf4-b9c3-3883a8fc5dff',
  // jwt_expire: process.env.JWT_EXPIRE || '1h',
  // jwt_refresh_expire: process.env.JWT_REFRESH_EXPIRE || '30d',
  jwt_expire: '1h',
  jwt_refresh_expire: '30d',
  max_devices_pc: 0,
  max_devices_web: 0,
  max_devices_mobile: 0,
  max_devices_tablet: 0,
  route_load_mode: 'static',
  ffmpeg_configuration_sync: true,
  password_reset: 'Bk123456@',
  split_string: '|;*;|',
  /*
  cloudinary bag-post: minhtuan200990developer
  cloudinary nuxt4-cms: tuanmjnhdeveloper
  cloudinary sentuan: minhtuan200990
  */
  cloudinary_cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dvkmve9tn',
  cloudinary_api_key: process.env.CLOUDINARY_API_KEY || '518485535157415',
  cloudinary_api_secret: process.env.CLOUDINARY_API_SECRET || 'g2wrwD4_Kg1Mt_wtiBdL4vROMsE',
  cloudinary_upload_preset: process.env.CLOUDINARY_UPLOAD_PRESET || 'ml_default',
  cloudinary_folder: process.env.CLOUDINARY_FOLDER || '',
  google_client_id: process.env.GOOGLE_CLIENT_ID || '859987538238-trgvm5s5ijkbttkpg6qk781cftuvsnmq.apps.googleusercontent.com',
  google_client_secret: process.env.GOOGLE_CLIENT_SECRET || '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',
  google_redirect_uri: process.env.GOOGLE_REDIRECT_URI || '',
  vapid_public_key: process.env.VAPID_PUBLIC_KEY || 'BA5Y1lGKQ_k4IV7cgmD_c7GYG41Cz4DhDYV7-e9WOd1xkKtZQmmsM-oRCxI770BPkhct0y10IC_R_59ZXWjIF-M',
  vapid_private_key: process.env.VAPID_PRIVATE_KEY || 'mxenbzFMxfWSuqfPKIuwfXtQ-bwDB65zd3urSn2c_Us',
  vapid_subject: process.env.VAPID_SUBJECT || 'mailto:minhtuan200990@gmail.com',
  notification_enabled: true,
  notification_push_enabled: true,
  notification_db_enabled: true,
  notification_provider: 'firebase', // 'mongodb' | 'firebase'
  notification_mongo_uri: process.env.MONGODB_NOTIFICATION_URI || '',
  notification_mongodb_name: process.env.MONGODB_NAME || 'nuxt4-cms',
  firebase_project_id: process.env.FIREBASE_PROJECT_ID || 'nuxt4-cms',
  firebase_client_email: process.env.FIREBASE_CLIENT_EMAIL || 'firebase-adminsdk-fbsvc@nuxt4-cms.iam.gserviceaccount.com',
  firebase_private_key: (process.env.FIREBASE_PRIVATE_KEY || '-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQC+U0/ftXVabWx8\nEav3S7/xeRiGmCRSTjTp3+IOTjLgFZjZSANcMtR2VCDsuqdytwpAe2Gfhk2OL++H\nOX/Nb4Qzo/m/E506E0gWaXb8qWbE+0upZ8qOaB/5dfzNEGDoVR1udDsAaUvIp/F7\nOI8S8yLmaQO9jColELad3888j4F++t1BZiuqHj/lruQYhpfgGOpxKOp7va4P7MFg\nkJVTjsPdG0pbaUH7BDi1CG1Zqr6tKjg2R7KuBOZsiH+2/kdRG1GaGb48G0EkPPiT\nmsvQmVzZ8DEK2LbthL4Y+xfi9itlw2s//j1CDgEw1O+eahiqZJI4r9TqACnL/0n/\nzLTNjb6pAgMBAAECggEAHXXm8MF1Y2R5vPC9Vj++++FbRwZI5QafES6rHrzDCkW9\njbCkeIKTuadHG22/GrYzm4ydrWRMH/zSjnN7kXC4HYg90fJ2zXULnRCBLxYHxukB\nKr1asNV0UZiOY62r2nrGXgEW2vbxmKNKcWDtYKkLF3Bc+Fu4cFlYczKgMQcjq+Rj\nahAt1p0rYAbAVydDIIYTz1gFhgRAtmvchBwv8lDbEW31+ZQGPpekpa8lbocqXsoA\n3nFkNGeVr7GM9UdnEBQnc95P2LmQqvv9TUIKV/Gcca1ILMSaoAwCHKgc+SdHKJnQ\nBtwTj+bVADjjUInqgfrBG8EofIc6pzdXWNcuS9I7gwKBgQD0Czk6jktxaG/Mdjb3\nsJEViKE9QhtViMb8gFmq3ij9BwAGRdNwMKtnE42aq3CW/FSWgBUm8fCGUAStpgTf\nT51Y/nw1MpkPeKt5+ybnU6B6Ky2pGW0atuB2giTnYRSghhRPbjByVBaG0AyLBWrV\nqCt9Z8mQmKSsoNNEOlKrjb0I2wKBgQDHpltgmormFFCO/K0dmR9ss3BmgIncmvfR\nKopES917x3tdVM/6lJX7ukqVKj5sIVMCcK4bZF3osNEs+x+66sMdfR/YYEuP7EfJ\nlrcnoJFcO+u0zDDw0uINQOeWAoMKdEIDVj++sOMg0QHXHhUgg7yeTEfvKAqrDEJA\n178Tm7v7ywKBgCXhvB9vyRwwhvIpA31NRigejlDQ+yc61RCK5+BTHe+w73sJybln\nhKO6cEerBw4Y2xSFi0MBWUGwGBnQZH85f4Y58pPbZ9Dz/UIxDyfnXki4fRz7mmkE\nLDGZIBtegXItfeeahiCpFtoUX24RCDVkJmQQAUTVvPIjAMhdeUmx9b7zAoGARI76\n6ASJ2BJ3y3I3XGedo+1Gltxi+w94NCqgim1m5D+PPHCIbushSe0h+XElOGqFH9xj\n3WIs4V/+pKyjq8M8N18lVV9T81tXF4Ga6Y+4+uxUt6Q61igEmjqEjD3Wk/tyQ8UV\nZL1HcZh0QlPBO4YhelaFiTm92BkAk1XC9s/O0NsCgYBnuU29U0hdb83snj8C0VZ9\nNjgKIDBqb6xsio+84VnziwIXhe8p23QGV1coB6G8+/dYGNmA+HjEOgt+KCtvBHiC\nrq/ucQuDa/170MYWjwdPJoyLMFW2jGCRRf4Ncs3XDOSQYLMGnVgjDVA0uJojSwB8\n5qn7eyuO0ezRJD2YGNQ+6w==\n-----END PRIVATE KEY-----\n').replace(/\\n/g, '\n'),
  firebase_api_key: process.env.FIREBASE_API_KEY || 'AIzaSyC5bVdtyuYbXiY1ytJGCvf281k6hxQ6Ch4',
  firebase_auth_domain: process.env.FIREBASE_AUTH_DOMAIN || 'nuxt4-cms.firebaseapp.com',
  firebase_storage_bucket: process.env.FIREBASE_STORAGE_BUCKET || 'nuxt4-cms.firebasestorage.app',
  firebase_messaging_sender_id: process.env.FIREBASE_MESSAGING_SENDER_ID || '859987538238',
  firebase_app_id: process.env.FIREBASE_APP_ID || '1:859987538238:web:868944bfc71b531a96bc6f',
  firebase_measurement_id: process.env.FIREBASE_MEASUREMENT_ID || 'G-M5YRS3RD2J',
  url_mode: 'category', // "flat" | "prefix" | "category"
  enabled_modules: ['posts', 'pages', 'products', 'cart', 'map', 'banks', 'contact', 'address', 'finance'], // 'account'
  pagination_type: 'cursor', // "cursor" | "skip_limit"
  home_hero_enabled: true,
  home_slogan_enabled: true,
  revalidate_secret: process.env.REVALIDATE_SECRET || '06e68e6f6d00b0b978684f09fe41ac8f993ba25eb305ca5ae271a17aca6640ec',
  image_storage_mode: 'string', // "string" | "object"
  sync_attributes_mode: 'local', // "db" | "local"
  sync_keywords_mode: 'local', // "db" | "local"
  history_logging_enabled: true, // true: enable history logging, false: disable history logging
  history_mongo_uri: process.env.MONGODB_HISTORY_URI || '',
  history_mongodb_name: process.env.MONGODB_NAME || process.env.MONGODB_HISTORY_NAME || 'nuxt4-cms',
  history_storage_mode: 'separate', // 'embedded' | 'separate'
  history_log_level: 'minimal', // 'minimal' | 'detailed'
  allow_sku_edit_after_save: false,
  allow_edit_stock: false,
  allow_manual_import_price: false
}

const configMeta: Models.IConfigMeta[] = [
  // ==========================================
  // PUBLIC CONFIGS (Exposed to Client)
  // ==========================================

  // BRANDING
  { key: 'site_icon', label: 'Site Icon', group: 'branding', subGroup: 'General', type: 'image', inputType: 'image', isPublic: true, sort: 1 },
  { key: 'site_favicon', label: 'Site Favicon', group: 'branding', subGroup: 'General', type: 'image', inputType: 'image', isPublic: true, sort: 2 },
  { key: 'site_name', label: 'Site Name', group: 'branding', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 3 },
  { key: 'site_description', label: 'Site Description', group: 'branding', subGroup: 'General', type: 'string', inputType: 'textarea', isPublic: true, sort: 3 },
  { key: 'site_footer_text', label: 'Site Footer Text', group: 'branding', subGroup: 'General', type: 'string', inputType: 'textarea', isPublic: true, sort: 4 },
  { key: 'cms_url', label: 'CMS URL', group: 'branding', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 5, description: 'Base URL of the CMS' },
  { key: 'website_url', label: 'Website URL', group: 'branding', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 6 },
  { key: 'keywords', label: 'Keywords', group: 'branding', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 8 },
  { key: 'copyright', label: 'Copyright Text', group: 'branding', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 8 },

  // SYSTEM (Public)
  { key: 'api_url', label: 'API Base URL', group: 'system', subGroup: 'General', type: 'string', inputType: 'text', isPublic: true, sort: 1 },
  { key: 'maintenance_mode', label: 'Maintenance Mode', group: 'system', subGroup: 'General', type: 'boolean', inputType: 'switch', isPublic: true, sort: 2 },
  { key: 'public_registration', label: 'Public Registration', group: 'system', subGroup: 'General', type: 'boolean', inputType: 'switch', isPublic: true, sort: 3 },
  {
    key: 'url_mode', label: 'URL Mode Strategy', group: 'system', subGroup: 'SEO', type: 'string', inputType: 'select', isPublic: true, description: 'Strategy for generating URLs support SEO: flat, prefix, or category', sort: 10,
    options: [
      { value: 'flat', label: 'system.url_mode_flat', description: 'Flat (e.g. /post-slug)' },
      { value: 'prefix', label: 'system.url_mode_prefix', description: 'Prefix (e.g. /post/post-slug)' },
      { value: 'category', label: 'system.url_mode_category', description: 'Category (e.g. /category/post-slug)' }
    ]
  },
  {
    key: 'enabled_modules', label: 'Enabled Modules (Frontend)', group: 'system', subGroup: 'Frontend', type: 'json', inputType: 'select_multiple', isPublic: true, description: 'Modules to be shown on the frontend', sort: 11,
    options: [
      { value: 'posts', label: 'content.posts' },
      { value: 'pages', label: 'content.pages' },
      { value: 'products', label: 'products.title' },
      { value: 'cart', label: 'commerce.cart' },
      { value: 'map', label: 'company.location' },
      { value: 'banks', label: 'finance.banking_info' },
      { value: 'contact', label: 'company.contact' },
      { value: 'address', label: 'common.address' },
      { value: 'account', label: 'common.account' },
      { value: 'finance', label: 'finance.title' }
    ]
  },
  {
    key: 'pagination_type', label: 'Pagination Type (Frontend)', group: 'system', subGroup: 'Frontend', type: 'string', inputType: 'select', isPublic: true, description: 'Pagination type for lists', sort: 12,
    options: [
      { value: 'cursor', label: 'system.cursor_pagination' },
      { value: 'skip_limit', label: 'system.skip_limit_pagination' }
    ]
  },
  { key: 'home_hero_enabled', label: 'Home Hero Component', group: 'system', subGroup: 'Frontend', type: 'boolean', inputType: 'switch', isPublic: true, sort: 13 },
  { key: 'home_slogan_enabled', label: 'Home Slogan Component', group: 'system', subGroup: 'Frontend', type: 'boolean', inputType: 'switch', isPublic: true, sort: 14 },

  // LOCALIZATION & FINANCE
  { key: 'content_locales', label: 'Content Locales', group: 'localization', subGroup: 'Localization', type: 'json', inputType: 'json', isPublic: true, sort: 1 },
  { key: 'date_settings', label: 'Date & Time Settings', group: 'localization', subGroup: 'Date & Time', type: 'json', inputType: 'json', isPublic: true, sort: 2 },
  { key: 'finance_settings', label: 'Finance Settings', group: 'localization', subGroup: 'Finance', type: 'json', inputType: 'json', isPublic: true, sort: 3 },

  // ==========================================
  // PRIVATE CONFIGS (Server-only)
  // ==========================================

  // SYSTEM (Private)
  { key: 'route_load_mode', label: 'Route Load Mode', group: 'system', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, sort: 4 },
  { key: 'split_string', label: 'Split String Delimiter', group: 'system', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, sort: 6 },
  { key: 'sync_ffmpeg_configuration', label: 'FFmpeg Configuration Sync', group: 'system', subGroup: 'General', type: 'boolean', inputType: 'switch', isPublic: false, sort: 19 },
  // { key: 'db_seeded', label: 'Database Sealed', group: 'system', subGroup: 'General', type: 'boolean', inputType: 'switch', isPublic: false, sort: 7 },
  {
    key: 'sync_attributes_mode', label: 'Attribute Sync Mode', group: 'system', subGroup: 'General', type: 'string', inputType: 'select', isPublic: true, description: 'Control how attributes are synchronized: DB (save to global list) or Local (item only)', sort: 20,
    options: [
      { value: 'db', label: 'system.sync_mode_db', description: 'DB (Synchronize to global list)' },
      { value: 'local', label: 'system.sync_mode_local', description: 'Local (Store in item only)' }
    ]
  },
  {
    key: 'sync_keywords_mode', label: 'Keyword Sync Mode', group: 'system', subGroup: 'General', type: 'string', inputType: 'select', isPublic: true, description: 'Control how keywords/tags are synchronized: DB (save to global list) or Local (item only)', sort: 21,
    options: [
      { value: 'db', label: 'system.sync_mode_db', description: 'DB (Synchronize to global list)' },
      { value: 'local', label: 'system.sync_mode_local', description: 'Local (Store in item only)' }
    ]
  },

  // SECURITY
  { key: 'jwt_expire', label: 'Access Token Expiry', group: 'security', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, sort: 3 },
  { key: 'jwt_refresh_expire', label: 'Refresh Token Expiry', group: 'security', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, sort: 4 },
  { key: 'max_devices_pc', label: 'Max Devices (PC)', group: 'security', subGroup: 'General', type: 'number', inputType: 'number', isPublic: false, sort: 5 },
  { key: 'max_devices_web', label: 'Max Devices (Web)', group: 'security', subGroup: 'General', type: 'number', inputType: 'number', isPublic: false, sort: 6 },
  { key: 'max_devices_mobile', label: 'Max Devices (Mobile)', group: 'security', subGroup: 'General', type: 'number', inputType: 'number', isPublic: false, sort: 7 },
  { key: 'max_devices_tablet', label: 'Max Devices (Tablet)', group: 'security', subGroup: 'General', type: 'number', inputType: 'number', isPublic: false, sort: 8 },
  { key: 'password_reset', label: 'Default Reset Password', group: 'security', subGroup: 'General', type: 'string', inputType: 'password', isPublic: false, sort: 9 },

  // STORAGE (Cloudinary)
  { key: 'cloudinary_cloud_name', label: 'Cloudinary Cloud Name', group: 'storage', subGroup: 'Cloudinary', type: 'string', inputType: 'text', isPublic: false, description: 'Cloudinary Cloud Storage', sort: 1 },
  { key: 'cloudinary_api_key', label: 'Cloudinary API Key', group: 'storage', subGroup: 'Cloudinary', type: 'string', inputType: 'text', isPublic: false, description: 'Cloudinary Cloud Storage', sort: 2 },
  { key: 'cloudinary_api_secret', label: 'Cloudinary API Secret', group: 'storage', subGroup: 'Cloudinary', type: 'string', inputType: 'password', isPublic: false, description: 'Cloudinary Cloud Storage', sort: 3 },
  { key: 'cloudinary_upload_preset', label: 'Cloudinary Upload Preset', group: 'storage', subGroup: 'Cloudinary', type: 'string', inputType: 'text', isPublic: false, description: 'Cloudinary Cloud Storage', sort: 4 },
  { key: 'cloudinary_folder', label: 'Cloudinary Root Folder', group: 'storage', subGroup: 'Cloudinary', type: 'string', inputType: 'text', isPublic: false, description: 'Cloudinary Cloud Storage', sort: 5 },
  {
    key: 'image_storage_mode', label: 'Image Storage Mode', group: 'storage', subGroup: 'General', type: 'string', inputType: 'select', isPublic: true, description: 'Choose how to store image data in the database: string (URL only) or object (Full metadata)', sort: 10,
    options: [
      { value: 'string', label: 'system.storage.mode_string', description: 'String (URL only)' },
      { value: 'object', label: 'system.storage.mode_object', description: 'Object (Full metadata)' }
    ]
  },

  // SOCIAL & AUTH (By Provider)
  { key: 'google_client_id', label: 'Google Client ID', group: 'provider', subGroup: 'Google', type: 'string', inputType: 'text', isPublic: false, description: 'Google OAuth Provider', sort: 1 },
  { key: 'google_client_secret', label: 'Google Client Secret', group: 'provider', subGroup: 'Google', type: 'string', inputType: 'password', isPublic: false, description: 'Google OAuth Provider', sort: 2 },
  { key: 'google_redirect_uri', label: 'Google Redirect URI', group: 'provider', subGroup: 'Google', type: 'string', inputType: 'text', isPublic: false, description: 'Google OAuth Provider', sort: 3 },

  // PUSH NOTIFICATIONS (VAPID)
  { key: 'vapid_public_key', label: 'VAPID Public Key', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'textarea', isPublic: true, description: 'VAPID Public Key for Web Push Notifications', sort: 1, preserve: true },
  { key: 'vapid_private_key', label: 'VAPID Private Key', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'password', isPublic: false, description: 'VAPID Private Key for Web Push Notifications', sort: 2, preserve: true },
  { key: 'vapid_subject', label: 'VAPID Subject', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: false, description: 'VAPID Subject (mailto: or https:// URL)', sort: 3, preserve: true },
  { key: 'notification_enabled', label: 'Notifications Global Master', group: 'provider', subGroup: 'notifications', type: 'boolean', inputType: 'switch', isPublic: true, description: 'Master switch to enable or disable the entire notification system', sort: 4 },
  { key: 'notification_push_enabled', label: 'Push Notifications (Browser) Enabled', group: 'provider', subGroup: 'notifications', type: 'boolean', inputType: 'switch', isPublic: true, description: 'Enable or disable sending real-time push notifications to browser/devices', sort: 5 },
  { key: 'notification_db_enabled', label: 'Database Notifications (Inbox) Enabled', group: 'provider', subGroup: 'notifications', type: 'boolean', inputType: 'switch', isPublic: true, description: 'Enable or disable storing notifications in the user inbox database', sort: 6 },
  {
    key: 'notification_provider', label: 'Notification Storage Provider', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'select', isPublic: true, description: 'Choose where to store your notifications', sort: 7,
    options: [
      { value: 'mongodb', label: 'MongoDB', description: 'Store notifications in MongoDB' },
      { value: 'firebase', label: 'Firebase', description: 'Store notifications in Firebase Firestore' }
    ]
  },
  { key: 'notification_mongo_uri', label: 'Notification MongoDB URI', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: false, description: 'MongoDB URI for storing notifications (When using MongoDB provider)', sort: 8 },
  { key: 'notification_mongodb_name', label: 'Notification App Name', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: false, description: 'Identifier for this app in notification logs', sort: 9 },
  { key: 'firebase_project_id', label: 'Firebase Project ID', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Project ID (Shared for Admin & Client)', sort: 10 },
  { key: 'firebase_client_email', label: 'Firebase Client Email', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: false, description: 'Firebase Admin SDK Client Email', sort: 11 },
  { key: 'firebase_private_key', label: 'Firebase Private Key', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'textarea', isPublic: false, description: 'Firebase Admin SDK Private Key', sort: 12 },
  { key: 'firebase_api_key', label: 'Firebase API Key', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK API Key', sort: 14 },
  { key: 'firebase_auth_domain', label: 'Firebase Auth Domain', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK Auth Domain', sort: 15 },
  { key: 'firebase_messaging_sender_id', label: 'Firebase Messaging Sender ID', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK Messaging Sender ID', sort: 16 },
  { key: 'firebase_app_id', label: 'Firebase App ID', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK App ID', sort: 17 },
  { key: 'firebase_storage_bucket', label: 'Firebase Storage Bucket', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK Storage Bucket', sort: 18 },
  { key: 'firebase_measurement_id', label: 'Firebase Measurement ID', group: 'provider', subGroup: 'notifications', type: 'string', inputType: 'text', isPublic: true, description: 'Firebase Client SDK Measurement ID', sort: 19 },
  { key: 'revalidate_secret', label: 'Revalidate Secret', group: 'security', subGroup: 'General', type: 'string', inputType: 'password', isPublic: false, description: 'Secret key for cache revalidation in Frontend Website', sort: 10 },
  { key: 'history_logging_enabled', label: 'History Logging Enabled', group: 'system', subGroup: 'General', type: 'boolean', inputType: 'switch', isPublic: false, description: 'Enable or disable logging changes history for documents', sort: 22 },
  { key: 'history_mongo_uri', label: 'History MongoDB URI', group: 'system', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, description: 'MongoDB URI for storing history logs (Leave empty to use main DB)', sort: 23 },
  { key: 'history_mongodb_name', label: 'History App Name', group: 'system', subGroup: 'General', type: 'string', inputType: 'text', isPublic: false, description: 'Identifier for this app in history logs', sort: 24 },
  {
    key: 'history_storage_mode', label: 'History Storage Mode', group: 'system', subGroup: 'General', type: 'string', inputType: 'select', isPublic: false, description: 'Choose between embedding history in document or using separate collection', sort: 25,
    options: [
      { value: 'embedded', label: 'common.embedded', description: 'Embedded (Inside the document history field)' },
      { value: 'separate', label: 'common.separate', description: 'Separate (In histories collection or external DB)' }
    ]
  },
  {
    key: 'history_log_level', label: 'History Log Level', group: 'system', subGroup: 'General', type: 'string', inputType: 'select', isPublic: false, description: 'Detail level of history logs', sort: 26,
    options: [
      { value: 'minimal', label: 'common.minimal', description: 'Minimal (No diff data)' },
      { value: 'detailed', label: 'common.detailed', description: 'Detailed (With diff data)' }
    ]
  },
  {
    key: 'allow_sku_edit_after_save', label: 'Allow SKU Edit After Save', group: 'system', subGroup: 'Products', type: 'boolean', inputType: 'switch', isPublic: true, description: 'If disabled, SKUs cannot be modified after the initial save to prevent data inconsistency in inventory and reports.', sort: 30
  },
  {
    key: 'allow_edit_stock', label: 'Allow Edit Stock', group: 'system', subGroup: 'Products', type: 'boolean', inputType: 'switch', isPublic: true, description: 'If disabled, stock management is mandatory and stock quantities cannot be edited manually per item.', sort: 31
  },
  {
    key: 'allow_manual_import_price', label: 'Allow Manual Import Price', group: 'system', subGroup: 'Products', type: 'boolean', inputType: 'switch', isPublic: true, description: 'If enabled, you can manually input the import price (cost price) for a product.', sort: 32
  }
]

export const configService = {
  // 1. Initialization function (Load from DB to RAM)
  async load(force = false) {
    if (configCache && !force) return

    try {
      // Initialize with defaults
      const defaults = { ...defaultValues }

      const configs = await SystemConfig.find().lean()

      // Convert array to object { key: value } for easy access
      const dbConfigs = configs.reduce((acc: any, curr: any) => {
        acc[curr.key] = curr.value
        return acc
      }, {} as Record<string, any>)

      // Merge defaults with DB configs (DB takes precedence)
      configCache = { ...defaults, ...dbConfigs }

      console.log('Dynamic Config loaded:', Object.keys(configCache!).length, 'items')
    } catch (e) {
      console.error('Failed to load config:', e)
      // Fallback to defaults if DB fails
      configCache = { ...defaultValues }
    }
  },

  // 2. Function to get config (Used everywhere)
  get(key: string, defaultValue: any = null) {
    const defaults = defaultValues as Record<string, any>
    const val = configCache ? (configCache[key] ?? defaults[key] ?? defaultValue) : (defaults[key] ?? defaultValue)
    return val
  },

  // 3. Update function (Used for Admin API)
  async set(key: string, value: any, options: { type?: string, inputType?: string, isPublic?: boolean, description?: string, group?: string, subGroup?: string, sort?: number } = {}) {
    const updateData = this.prepareUpdateData(key, value, options)

    const updated = await SystemConfig.findOneAndUpdate(
      { key },
      updateData,
      { upsert: true, returnDocument: 'after' }
    ).lean()

    // Update immediately to RAM
    this.updateCache(key, value)

    return updated
  },

  // 3.1 Bulk Update function
  async setMany(items: { key: string, value: any, type?: string, inputType?: string, isPublic?: boolean, description?: string, group?: string, subGroup?: string, sort?: number }[]) {
    if (!items || items.length === 0) return { success: true, message: 'No items to update' }

    const bulkOps = items.map(item => {
      const { key, value, ...options } = item
      const updateData = this.prepareUpdateData(key, value, options)

      return {
        updateOne: {
          filter: { key },
          update: { $set: updateData },
          upsert: true
        }
      }
    })

    const result = await SystemConfig.bulkWrite(bulkOps)

    // Update cache for all items
    for (const item of items) {
      await this.updateCache(item.key, item.value)
    }

    return result
  },

  // Helper to prepare data for update
  prepareUpdateData(key: string, value: any, options: any = {}) {
    const meta = configMeta.find(m => m.key === key)
    const subGroup = options.subGroup || meta?.subGroup || 'General'

    // Detect image type: if value is an object with images props OR key contains image keywords
    const isImage = options.type === 'image' || meta?.type === 'image' ||
      (value && typeof value === 'object' && value.url && value.public_id) ||
      (['image', 'icon', 'favicon', 'avatar', 'logo', 'banner'].some(k => key.toLowerCase().includes(k)))

    let type = options.type || meta?.type
    if (!type) {
      if (isImage) type = 'image'
      else type = typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : typeof value === 'object' ? 'json' : 'string'
    }

    let inputType = options.inputType || meta?.inputType
    if (!inputType) {
      if (isImage) inputType = 'image'
      else if (type === 'boolean') inputType = 'switch'
      else if (type === 'number') inputType = 'number'
      else if (type === 'json') inputType = 'json'
      else if (['pass', 'secret', 'token', 'key'].some(k => key.toLowerCase().includes(k))) inputType = 'password'
      else if (typeof value === 'string' && value.length > 100) inputType = 'textarea'
      else inputType = 'text'
    }

    let isPublic = options.isPublic ?? meta?.isPublic ?? false

    const updateData: any = { key, value, type, inputType, isPublic, subGroup }
    if (options.sort !== undefined || meta?.sort !== undefined) {
      updateData.sort = options.sort !== undefined ? options.sort : meta?.sort
    }
    if (options.description !== undefined || meta?.description) {
      updateData.description = options.description || meta?.description
    }
    if (options.group !== undefined || meta?.group) {
      updateData.group = options.group || meta?.group
    }

    return updateData
  },

  // Helper to update RAM cache
  async updateCache(key: string, value: any) {
    if (!configCache) {
      await this.load()
    } else {
      configCache[key] = value

      // Sync/Validation: If content_locales changes, ensure content_locale (singular) is still valid
      if (key === 'content_locales' && Array.isArray(value)) {
        const currentLocale = configCache.content_locale
        if (currentLocale && !value.includes(currentLocale)) {
          const newDefault = value[0] || 'vi'
          configCache.content_locale = newDefault
          // Update DB as well to keep it persistent
          try {
            await SystemConfig.findOneAndUpdate(
              { key: 'content_locale' },
              { key: 'content_locale', value: newDefault, type: 'string', inputType: 'text', isPublic: true },
              { upsert: true }
            )
          } catch (e) {
            console.error('Failed to sync content_locale in DB:', e)
          }
        }
      }
    }
  },

  // 4. Reload function (Used when you want to resynchronize the entire)
  async reload() {
    await this.load(true)
  },

  // 5. Get all configs (Cache - Key/Value only)
  getAll() {
    return configCache || {}
  },

  // 6. List all stored configs (DB - Full Metadata)
  async list(projection: string = '-history') {
    const dbConfigs = await SystemConfig.find().select(projection).lean()

    // Map of DB configs for easy lookup
    const dbMap = new Map(dbConfigs.map(c => [c.key, c]))

    // Combine metadata with DB values
    const allConfigs = configMeta.map(meta => {
      const dbConfig = dbMap.get(meta.key)

      return {
        _id: dbConfig?._id,
        key: meta.key,
        value: dbConfig ? dbConfig.value : (defaultValues as any)[meta.key],
        label: meta.label,
        group: meta.group,
        subGroup: meta.subGroup || 'General',
        type: meta.type,
        inputType: meta.inputType,
        isPublic: meta.isPublic,
        description: meta.description || '',
        sort: dbConfig?.sort ?? meta.sort ?? 0,
        options: meta.options,
        updatedAt: dbConfig?.updatedAt,
        createdAt: dbConfig?.createdAt
      }
    })

    // Add any items in DB that are NOT in configMeta (safety for legacy data)
    const metaKeys = new Set(configMeta.map(m => m.key))
    const legacyConfigs = dbConfigs.filter(c => !metaKeys.has(c.key))

    return [...allConfigs, ...legacyConfigs].sort((a, b) => {
      if (a.group !== b.group) return (a.group || '').localeCompare(b.group || '')
      if (a.subGroup !== b.subGroup) return (a.subGroup || '').localeCompare(b.subGroup || '')
      // Sort by sort
      if ((a.sort || 0) !== (b.sort || 0)) return (a.sort || 0) - (b.sort || 0)
      // Finally by key
      return a.key.localeCompare(b.key)
    })
  },

  // 7. Get metadata definition (Static)
  getMeta() {
    return configMeta
  },

  // 8. Get default configs
  getDefaults() {
    return {
      public: Object.fromEntries(configMeta.filter(m => m.isPublic).map(m => [m.key, defaultValues[m.key as keyof typeof defaultValues]])),
      private: Object.fromEntries(configMeta.filter(m => !m.isPublic).map(m => [m.key, defaultValues[m.key as keyof typeof defaultValues]]))
    }
  },

  // 9. Transform image data based on storage mode
  transformImages(data: any, direction: 'storage' | 'response' = 'storage') {
    const mode = this.get('image_storage_mode', 'string')

    // If mode is object and we are storing, we keep as is.
    if (mode === 'object' && direction === 'storage') return data

    return this.walkAndTransform(data, mode, direction)
  },

  walkAndTransform(item: any, mode: string, direction: 'storage' | 'response'): any {
    if (item === null || item === undefined) return item

    // If it's an array, process each element
    if (Array.isArray(item)) {
      return item.map(i => this.walkAndTransform(i, mode, direction))
    }

    // If it's an object
    if (typeof item === 'object') {
      // Storage Mode: Convert Object -> String (if mode is string)
      if (direction === 'storage' && mode === 'string') {
        if (item.url && item.public_id) {
          return item.url
        }
      }

      // Response Mode: Convert String -> Object (if mode is string)
      // Note: This only happens if we find a string that looks like an image URL
      // where we expect an image or if the object itself is being walked.
      // But usually, we only expand if we find a string that was previously shrunken.

      // Process object keys recursively
      const result: any = {}
      for (const key in item) {
        if (Object.prototype.hasOwnProperty.call(item, key)) {
          const value = item[key]
          // Heuristic for response expansion: if key looks like an image field and value is a string
          if (direction === 'response' && typeof value === 'string' && value.startsWith('http') &&
            ['image', 'thumb', 'avatar', 'icon', 'favicon', 'logo', 'banner', 'url'].some(k => key.toLowerCase().includes(k))) {
            result[key] = {
              url: value,
              public_id: value,
              display_name: value.split('/').pop()?.split('?')[0] || 'Image',
              thumbnail_url: value
            }
          } else {
            result[key] = this.walkAndTransform(value, mode, direction)
          }
        }
      }
      return result
    }

    // If it's a primitive string (not inside an object), we can't easily tell if it's an image
    // unless it's top-level or we have more context.
    return item
  }
}
