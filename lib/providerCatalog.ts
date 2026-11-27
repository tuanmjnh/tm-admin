export type ProviderGroup = 'ai' | 'infra';

export type ProviderCategory = 'ai' | 'storage' | 'google' | 'messaging' | 'iam';

export interface ProviderFieldSpec {
  key: string;
  label: string;
  labelVi: string;
  placeholder?: string;
  type: 'text' | 'password' | 'select' | 'number' | 'boolean';
  options?: { value: string; label: string }[];
  envVar?: string;
  helper?: string;
  helperVi?: string;
}

export interface ProviderDefinition {
  key: string;
  group: ProviderGroup;
  category: ProviderCategory;
  name: string;
  description: string;
  descriptionVi: string;
  badge: string;
  configFields: ProviderFieldSpec[];
  secretFields: ProviderFieldSpec[];
}

export interface SecretFieldStatus {
  configured: boolean;
  source: 'database' | 'env' | 'none';
  masked: string;
  envVar?: string;
}

export interface ProviderAdminDTO {
  key: string;
  group: ProviderGroup;
  category: ProviderCategory;
  name: string;
  description: string;
  descriptionVi: string;
  badge: string;
  enabled: boolean;
  config: Record<string, string>;
  secrets: Record<string, SecretFieldStatus>;
  updatedAt: string | null;
}

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  // =========================================================================
  // AI PROVIDERS
  // =========================================================================
  {
    key: 'ai:gemini',
    group: 'ai',
    category: 'ai',
    name: 'Google Gemini',
    description: 'Primary multimodal LLM for content generation, translation & copilot.',
    descriptionVi: 'Mô hình AI đa phương thức chính cho tạo nội dung, dịch thuật & trợ lý.',
    badge: 'Gemini',
    configFields: [
      {
        key: 'defaultModel',
        label: 'Default Model',
        labelVi: 'Model mặc định',
        type: 'select',
        options: [
          { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Fast)' },
          { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro (Reasoning)' },
          { value: 'gemini-2.0-flash', label: 'gemini-2.0-flash' },
        ],
      },
      {
        key: 'temperature',
        label: 'Temperature',
        labelVi: 'Temperature',
        type: 'text',
        placeholder: '0.7',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Gemini API Key',
        labelVi: 'Gemini API Key',
        type: 'password',
        placeholder: 'AIzaSy...',
        envVar: 'GEMINI_API_KEY',
      },
    ],
  },
  {
    key: 'ai:openai',
    group: 'ai',
    category: 'ai',
    name: 'OpenAI',
    description: 'GPT-4o / o-series models and embeddings via OpenAI API.',
    descriptionVi: 'Hỗ trợ GPT-4o, o-series và embeddings qua OpenAI API.',
    badge: 'OpenAI',
    configFields: [
      {
        key: 'defaultModel',
        label: 'Default Model',
        labelVi: 'Model mặc định',
        type: 'select',
        options: [
          { value: 'gpt-4o-mini', label: 'gpt-4o-mini' },
          { value: 'gpt-4o', label: 'gpt-4o' },
          { value: 'o3-mini', label: 'o3-mini' },
        ],
      },
      {
        key: 'baseUrl',
        label: 'Base URL (Optional)',
        labelVi: 'Base URL (Tùy chọn)',
        type: 'text',
        placeholder: 'https://api.openai.com/v1',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'OpenAI API Key',
        labelVi: 'OpenAI API Key',
        type: 'password',
        placeholder: 'sk-proj-...',
        envVar: 'OPENAI_API_KEY',
      },
    ],
  },
  {
    key: 'ai:anthropic',
    group: 'ai',
    category: 'ai',
    name: 'Anthropic Claude',
    description: 'Claude Sonnet & Haiku models for long-form writing and analysis.',
    descriptionVi: 'Mô hình Claude Sonnet & Haiku cho viết nội dung dài và phân tích.',
    badge: 'Claude',
    configFields: [
      {
        key: 'defaultModel',
        label: 'Default Model',
        labelVi: 'Model mặc định',
        type: 'select',
        options: [
          { value: 'claude-3-5-sonnet-latest', label: 'claude-3-5-sonnet-latest' },
          { value: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest' },
        ],
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Anthropic API Key',
        labelVi: 'Anthropic API Key',
        type: 'password',
        placeholder: 'sk-ant-...',
        envVar: 'ANTHROPIC_API_KEY',
      },
    ],
  },
  {
    key: 'ai:openrouter',
    group: 'ai',
    category: 'ai',
    name: 'OpenRouter / Custom Compatible',
    description: 'Unified gateway or self-hosted OpenAI-compatible inference endpoint.',
    descriptionVi: 'Cổng OpenRouter hoặc endpoint tương thích OpenAI tự host.',
    badge: 'Custom',
    configFields: [
      {
        key: 'baseUrl',
        label: 'Endpoint Base URL',
        labelVi: 'Endpoint Base URL',
        type: 'text',
        placeholder: 'https://openrouter.ai/api/v1',
      },
      {
        key: 'defaultModel',
        label: 'Model ID',
        labelVi: 'Mã Model',
        type: 'text',
        placeholder: 'google/gemini-2.5-flash',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'API Key',
        labelVi: 'API Key',
        type: 'password',
        placeholder: 'sk-or-...',
        envVar: 'OPENROUTER_API_KEY',
      },
    ],
  },

  // =========================================================================
  // INFRASTRUCTURE, STORAGE, GOOGLE & MESSAGING PROVIDERS
  // =========================================================================
  {
    key: 'infra:cloudinary',
    group: 'infra',
    category: 'storage',
    name: 'Cloudinary Media',
    description: 'Cloud image/video optimization, CDN delivery and media transformations.',
    descriptionVi: 'Lưu trữ, tối ưu hóa hình ảnh/video và CDN phân phối Media.',
    badge: 'Storage',
    configFields: [
      {
        key: 'cloudName',
        label: 'Cloud Name',
        labelVi: 'Cloud Name',
        type: 'text',
        placeholder: 'my-cloud-name',
      },
      {
        key: 'folder',
        label: 'Default Folder',
        labelVi: 'Thư mục mặc định',
        type: 'text',
        placeholder: 'tm-admin/media',
      },
      {
        key: 'uploadPreset',
        label: 'Upload Preset',
        labelVi: 'Upload Preset',
        type: 'text',
        placeholder: 'tm_unsigned',
      },
    ],
    secretFields: [
      {
        key: 'cloudinaryUrl',
        label: 'CLOUDINARY_URL / Secret',
        labelVi: 'CLOUDINARY_URL / Secret',
        type: 'password',
        placeholder: 'cloudinary://api_key:api_secret@cloud_name',
        envVar: 'CLOUDINARY_URL',
      },
    ],
  },
  {
    key: 'infra:s3',
    group: 'infra',
    category: 'storage',
    name: 'S3 / Cloudflare R2',
    description: 'Object storage compatible with AWS S3, Cloudflare R2, or MinIO.',
    descriptionVi: 'Lưu trữ đối tượng tương thích AWS S3, Cloudflare R2 hoặc MinIO.',
    badge: 'Object Storage',
    configFields: [
      {
        key: 'endpoint',
        label: 'Endpoint URL',
        labelVi: 'Endpoint URL',
        type: 'text',
        placeholder: 'https://<account>.r2.cloudflarestorage.com',
      },
      {
        key: 'region',
        label: 'Region',
        labelVi: 'Region',
        type: 'text',
        placeholder: 'auto',
      },
      {
        key: 'bucket',
        label: 'Bucket Name',
        labelVi: 'Tên Bucket',
        type: 'text',
        placeholder: 'tm-admin-assets',
      },
      {
        key: 'publicBaseUrl',
        label: 'Public CDN URL',
        labelVi: 'URL CDN công khai',
        type: 'text',
        placeholder: 'https://cdn.example.com',
      },
    ],
    secretFields: [
      {
        key: 'accessKeyId',
        label: 'Access Key ID',
        labelVi: 'Access Key ID',
        type: 'password',
        placeholder: 'AKIA...',
        envVar: 'S3_ACCESS_KEY_ID',
      },
      {
        key: 'secretAccessKey',
        label: 'Secret Access Key',
        labelVi: 'Secret Access Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'S3_SECRET_ACCESS_KEY',
      },
    ],
  },
  {
    key: 'infra:google',
    group: 'infra',
    category: 'google',
    name: 'Google OAuth & Workspace',
    description: 'Google Sign-In (OIDC), Google Maps, and GA4 measurement settings.',
    descriptionVi: 'Đăng nhập Google OAuth/OIDC, Google Maps và Google Analytics 4.',
    badge: 'Google',
    configFields: [
      {
        key: 'clientId',
        label: 'OAuth Client ID',
        labelVi: 'OAuth Client ID',
        type: 'text',
        placeholder: '123456-xxxx.apps.googleusercontent.com',
        envVar: 'GOOGLE_CLIENT_ID',
      },
      {
        key: 'analyticsId',
        label: 'GA4 Measurement ID',
        labelVi: 'Mã GA4 Measurement',
        type: 'text',
        placeholder: 'G-XXXXXXXXXX',
      },
    ],
    secretFields: [
      {
        key: 'clientSecret',
        label: 'OAuth Client Secret',
        labelVi: 'OAuth Client Secret',
        type: 'password',
        placeholder: 'GOCSPX-...',
        envVar: 'GOOGLE_CLIENT_SECRET',
      },
      {
        key: 'mapsApiKey',
        label: 'Google Maps API Key',
        labelVi: 'Google Maps API Key',
        type: 'password',
        placeholder: 'AIza...',
        envVar: 'GOOGLE_MAPS_API_KEY',
      },
    ],
  },
  {
    key: 'infra:smtp',
    group: 'infra',
    category: 'messaging',
    name: 'SMTP Email Delivery',
    description: 'Transactional email server for order alerts, receipts & notifications.',
    descriptionVi: 'Máy chủ SMTP gửi email xác nhận đơn hàng & thông báo hệ thống.',
    badge: 'Email',
    configFields: [
      {
        key: 'host',
        label: 'SMTP Host',
        labelVi: 'SMTP Host',
        type: 'text',
        placeholder: 'smtp.gmail.com',
        envVar: 'SMTP_HOST',
      },
      {
        key: 'port',
        label: 'SMTP Port',
        labelVi: 'SMTP Port',
        type: 'text',
        placeholder: '587',
        envVar: 'SMTP_PORT',
      },
      {
        key: 'user',
        label: 'SMTP Username',
        labelVi: 'Tài khoản SMTP',
        type: 'text',
        placeholder: 'noreply@example.com',
        envVar: 'SMTP_USER',
      },
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Email người gửi',
        type: 'text',
        placeholder: 'TM-Admin <noreply@example.com>',
      },
    ],
    secretFields: [
      {
        key: 'pass',
        label: 'SMTP Password / App Password',
        labelVi: 'Mật khẩu SMTP / App Password',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'SMTP_PASS',
      },
    ],
  },
  {
    key: 'infra:vapid',
    group: 'infra',
    category: 'messaging',
    name: 'Web Push (VAPID)',
    description: 'Browser push notification keys for admin alerts and PWA updates.',
    descriptionVi: 'Cặp khóa VAPID gửi thông báo đẩy trình duyệt & ứng dụng PWA.',
    badge: 'Push',
    configFields: [
      {
        key: 'publicKey',
        label: 'VAPID Public Key',
        labelVi: 'VAPID Public Key',
        type: 'text',
        placeholder: 'BEl62iUYgUiv...',
        envVar: 'VAPID_PUBLIC_KEY',
      },
      {
        key: 'subject',
        label: 'VAPID Subject',
        labelVi: 'VAPID Subject',
        type: 'text',
        placeholder: 'mailto:admin@example.com',
      },
    ],
    secretFields: [
      {
        key: 'privateKey',
        label: 'VAPID Private Key',
        labelVi: 'VAPID Private Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'VAPID_PRIVATE_KEY',
      },
    ],
  },
  {
    key: 'infra:tm_hub',
    group: 'infra',
    category: 'iam',
    name: 'TM-Hub IAM / SSO',
    description: 'Centralized identity provider and SSO callback configuration.',
    descriptionVi: 'Kết nối xác thực tập trung IAM / SSO với TM-Hub.',
    badge: 'IAM',
    configFields: [
      {
        key: 'baseUrl',
        label: 'TM-Hub Base URL',
        labelVi: 'TM-Hub Base URL',
        type: 'text',
        placeholder: 'https://hub.example.com',
        envVar: 'TM_HUB_BASE_URL',
      },
      {
        key: 'appId',
        label: 'App ID',
        labelVi: 'App ID',
        type: 'text',
        placeholder: 'tm-admin-prod',
        envVar: 'TM_HUB_APP_ID',
      },
    ],
    secretFields: [
      {
        key: 'appSecret',
        label: 'App Secret',
        labelVi: 'App Secret',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'TM_HUB_APP_SECRET',
      },
    ],
  },
];
