import { version, name, description } from '../package.json'
export default defineAppConfig({
  toaster: {
    position: 'top-right' as const,
    duration: 5000,
    max: 5,
    process: false,
    expand: true
  },
  ui: {
    colors: {
      primary: 'blue',
      secondary: 'indigo',
      neutral: 'slate',
      info: 'cyan',
      success: 'teal',
      warning: 'yellow',
      error: 'red',
      gray: 'gray',
      cyan: 'cyan',
      indigo: 'indigo',
      orange: 'orange',
      pink: 'pink',
      purple: 'purple',
      red: 'red',
      yellow: 'yellow',
      green: 'green',
      lime: 'lime',
      emerald: 'emerald',
      rose: 'rose',
      slate: 'slate',
      stone: 'stone',
      blue: 'blue',
      teal: 'teal'
    },
    icons: {
      system: 'i-lucide-monitor',
      light: 'i-lucide-sun',
      dark: 'i-lucide-moon'
    },
    editor: {
      slots: {
        base: [
          // Tables
          '[&_table]:w-full [&_table]:border-separate [&_table]:border-spacing-0 [&_table]:rounded-md',
          '[&_th]:py-3 [&_th]:px-4 [&_th]:font-semibold [&_th]:text-sm [&_th]:text-left [&_th]:bg-muted/50 [&_th]:border-t [&_th]:border-b [&_th]:border-e [&_th]:first:border-s [&_th]:border-muted',
          '[&_th_p]:my-0 [&_th_p]:leading-5',
          '[&_td]:py-3 [&_td]:px-4 [&_td]:text-sm [&_td]:text-left [&_td]:border-b [&_td]:border-e [&_td]:first:border-s [&_td]:border-muted',
          '[&_td_p]:my-0 [&_td_p]:leading-5 [&_td_code]:text-xs/5 [&_td_ul]:my-0 [&_td_ol]:my-0 [&_td_ul]:ps-4.5 [&_td_ol]:ps-4.5 [&_td_li]:leading-6 [&_td_li]:my-0.5',
          '[&_tr:first-child_th:first-child]:rounded-tl-md [&_tr:first-child_th:last-child]:rounded-tr-md [&_tr:last-child_td:first-child]:rounded-bl-md [&_tr:last-child_td:last-child]:rounded-br-md',
          '[&_.selectedCell]:bg-primary/10 [&_.selectedCell]:ring-2 [&_.selectedCell]:ring-primary [&_.selectedCell]:ring-inset',
          // Task lists
          '[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:ps-1',
          '[&_ul[data-type=taskList]_li]:flex [&_ul[data-type=taskList]_li]:items-center [&_ul[data-type=taskList]_li]:ps-0',
          '[&_ul[data-type=taskList]_li_label]:inline-flex [&_ul[data-type=taskList]_li_label]:pr-2.5',
          '[&_ul[data-type=taskList]_li_label_input]:appearance-none [&_ul[data-type=taskList]_li_label_input]:size-4 [&_ul[data-type=taskList]_li_label_input]:rounded-sm [&_ul[data-type=taskList]_li_label_input]:ring [&_ul[data-type=taskList]_li_label_input]:ring-inset [&_ul[data-type=taskList]_li_label_input]:ring-accented [&_ul[data-type=taskList]_li_label_input]:bg-center',
          '[&_ul[data-type=taskList]_li_label_input:checked]:bg-primary [&_ul[data-type=taskList]_li_label_input:checked]:ring-primary [&_ul[data-type=taskList]_li_label_input:checked]:bg-[url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNCIgaGVpZ2h0PSIxNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTIwIDZMOSAxN2wtNS01Ii8+PC9zdmc+)] dark:[&_ul[data-type=taskList]_li_label_input:checked]:bg-[url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNCIgaGVpZ2h0PSIxNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9ImJsYWNrIiBzdHJva2Utd2lkdGg9IjMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTIwIDZMOSAxN2wtNS01Ii8+PC9zdmc+)]',
          '[&_ul[data-type=taskList]_li[data-checked=true]>div>p]:line-through [&_ul[data-type=taskList]_li[data-checked=true]>div>p]:opacity-50',
          // Youtube
          '[&_div[data-youtube-video]_iframe[style*="text-align:_center"]]:block [&_div[data-youtube-video]_iframe[style*="text-align:_center"]]:mx-auto',
          '[&_div[data-youtube-video]_iframe[style*="text-align:_right"]]:block [&_div[data-youtube-video]_iframe[style*="text-align:_right"]]:ml-auto [&_div[data-youtube-video]_iframe[style*="text-align:_right"]]:mr-0',
          '[&_div[data-youtube-video]_iframe[style*="text-align:_justify"]]:block [&_div[data-youtube-video]_iframe[style*="text-align:_justify"]]:mx-auto'
        ]
      }
    }
  },
  system: {
    site_version: version,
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
    content_locale: 'vi',
    content_locales: ['vi', 'en'],
    vapid_public_key: '',
    notification_provider: 'firebase',
    firebase_api_key: '',
    firebase_auth_domain: '',
    firebase_project_id: '',
    firebase_storage_bucket: '',
    firebase_messaging_sender_id: '',
    firebase_app_id: '',
    firebase_measurement_id: '',
    enabled_modules: [],
    image_storage_mode: 'string' as 'string' | 'object', // 'string' | 'object'
    sync_attributes_mode: 'local' as 'local' | 'db', // 'local' | 'db'
    sync_keywords_mode: 'local' as 'local' | 'db', // 'local' | 'db'
    allow_sku_edit_after_save: false,
    allow_edit_stock: false,
    allow_manual_import_price: false,
    finance_settings: {
      default_currency: 'VND',
      currency_display: 'symbol', // 'symbol' | 'code' | 'name'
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
      first_day_of_week: 1
    },
    purchase_order_status: [
      { value: 'draft', label: 'status.draft', description: 'inventory.status_desc.draft', color: 'neutral' },
      { value: 'ordered', label: 'status.ordered', description: 'inventory.status_desc.ordered', color: 'info' },
      { value: 'receiving', label: 'status.receiving', description: 'inventory.status_desc.receiving', color: 'warning' },
      { value: 'pending', label: 'status.pending', description: 'inventory.status_desc.pending', color: 'secondary' },
      { value: 'completed', label: 'status.completed', description: 'inventory.status_desc.completed', color: 'primary' },
      { value: 'cancelled', label: 'status.cancelled', description: 'inventory.status_desc.cancelled', color: 'error' }
    ],
    payment_status: [
      { value: 'unpaid', label: 'status.unpaid', color: 'error' },
      { value: 'partial', label: 'status.partial', color: 'warning' },
      { value: 'paid', label: 'status.paid', color: 'success' },
      { value: 'refunded', label: 'status.refunded', color: 'neutral' }
    ],
    content_status: [
      { value: 'draft', label: 'status.draft', color: 'neutral' },
      { value: 'published', label: 'status.published', color: 'success' },
      { value: 'scheduled', label: 'status.scheduled', color: 'info' },
      { value: 'archived', label: 'status.archived', color: 'warning' }
    ],
    order_status: [
      { value: 'pending', label: 'status.pending', description: 'orders.status_desc.pending', color: 'warning' },
      { value: 'processing', label: 'status.processing', description: 'orders.status_desc.processing', color: 'info' },
      { value: 'shipped', label: 'status.shipped', description: 'orders.status_desc.shipped', color: 'primary' },
      { value: 'completed', label: 'status.completed', description: 'orders.status_desc.completed', color: 'success' },
      { value: 'cancelled', label: 'status.cancelled', description: 'orders.status_desc.cancelled', color: 'error' }
    ],
    quotation_status: [
      { value: 'draft', label: 'status.draft', description: 'quotations.status_desc_map.draft', color: 'neutral' },
      { value: 'submitted', label: 'status.submitted', description: 'quotations.status_desc_map.submitted', color: 'warning' },
      { value: 'quoted', label: 'status.quoted', description: 'quotations.status_desc_map.quoted', color: 'info' },
      { value: 'revision_requested', label: 'status.revision_requested', description: 'quotations.status_desc_map.revision_requested', color: 'warning' },
      { value: 'confirmed', label: 'status.confirmed', description: 'quotations.status_desc_map.confirmed', color: 'success' },
      { value: 'converted', label: 'status.converted', description: 'quotations.status_desc_map.converted', color: 'primary' },
      { value: 'rejected', label: 'status.rejected', description: 'quotations.status_desc_map.rejected', color: 'error' },
      { value: 'expired', label: 'status.expired', description: 'quotations.status_desc_map.expired', color: 'neutral' },
      { value: 'cancelled', label: 'status.cancelled', description: 'quotations.status_desc_map.cancelled', color: 'error' }
    ],
    payment_txn_status: [
      { value: 'pending', label: 'status.pending', color: 'warning' },
      { value: 'completed', label: 'status.completed', color: 'success' },
      { value: 'failed', label: 'status.failed', color: 'error' }
    ],
    payment_gateway_status: [
      { value: 'pending', label: 'status.pending', color: 'warning' },
      { value: 'processing', label: 'status.processing', color: 'info' },
      { value: 'success', label: 'status.success', color: 'success' },
      { value: 'failed', label: 'status.failed', color: 'error' },
      { value: 'refunded', label: 'status.refunded', color: 'neutral' },
      { value: 'expired', label: 'status.expired', color: 'error' }
    ],
    common_status: [
      { value: 'active', label: 'status.active', color: 'success' },
      { value: 'inactive', label: 'status.inactive', color: 'error' }
    ],
    work_status: [
      { value: 'probation', label: 'hr.status_probation', color: 'warning' },
      { value: 'official', label: 'hr.status_official', color: 'success' },
      { value: 'resigned', label: 'hr.status_resigned', color: 'error' }
    ],
    payment_method: [
      { value: 'cash', label: 'finance.payment_methods.cash', color: 'neutral' },
      { value: 'banking', label: 'finance.payment_methods.banking', color: 'primary' },
      { value: 'card', label: 'finance.payment_methods.card', color: 'info' },
      { value: 'cod', label: 'finance.payment_methods.cod', color: 'warning' },
      { value: 'other', label: 'finance.payment_methods.other', color: 'neutral' }
    ],
    inventory_txn_type: [
      { value: 'import', label: 'inventory.transaction_types.import', color: 'success' },
      { value: 'export', label: 'inventory.transaction_types.export', color: 'primary' },
      { value: 'return_in', label: 'inventory.transaction_types.return_in', color: 'success' },
      { value: 'return_out', label: 'inventory.transaction_types.return_out', color: 'error' },
      { value: 'transfer_in', label: 'inventory.transaction_types.transfer_in', color: 'info' },
      { value: 'transfer_out', label: 'inventory.transaction_types.transfer_out', color: 'info' },
      { value: 'adjustment_inc', label: 'inventory.transaction_types.adjustment_inc', color: 'success' },
      { value: 'adjustment_dec', label: 'inventory.transaction_types.adjustment_dec', color: 'error' }
    ]
  }
})
