export type ProviderGroup = 'ai' | 'infra';

export type ProviderCategory = 'ai' | 'storage' | 'google' | 'messaging' | 'iam';

export type AIAdapterType = 'google_gemini' | 'anthropic' | 'openai_compatible';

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
  adapterType?: AIAdapterType;
  defaultBaseUrl?: string;
  keyless?: boolean;
  configFields: ProviderFieldSpec[];
  secretFields: ProviderFieldSpec[];
}

export interface SecretFieldStatus {
  configured: boolean;
  source: 'database' | 'env' | 'none';
  masked: string;
  envVar?: string;
}

export interface ProviderModelItem {
  id: string;
  name?: string;
  ownedBy?: string;
  description?: string;
  contextWindow?: number;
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
  models: ProviderModelItem[];
  modelsSyncedAt: string | null;
  updatedAt: string | null;
}

export function getFallbackModelsForProvider(def: ProviderDefinition): ProviderModelItem[] {
  if (def.group !== 'ai') return [];
  const defaultModelField = def.configFields.find((f) => f.key === 'defaultModel');
  if (!defaultModelField) return [];
  if (defaultModelField.options && defaultModelField.options.length > 0) {
    return defaultModelField.options.map((opt) => ({
      id: opt.value,
      name: opt.label !== opt.value ? opt.label : undefined,
    }));
  }
  if (defaultModelField.placeholder) {
    return [{ id: defaultModelField.placeholder }];
  }
  return [];
}

function createOpenAICompatibleProvider(params: {
  key: string;
  name: string;
  description: string;
  descriptionVi: string;
  badge: string;
  defaultBaseUrl?: string;
  modelPlaceholder: string;
  envVar?: string;
  keyPlaceholder?: string;
  keyless?: boolean;
}): ProviderDefinition {
  const {
    key,
    name,
    description,
    descriptionVi,
    badge,
    defaultBaseUrl,
    modelPlaceholder,
    envVar,
    keyPlaceholder = 'sk-...',
    keyless = false,
  } = params;

  return {
    key,
    group: 'ai',
    category: 'ai',
    name,
    description,
    descriptionVi,
    badge,
    adapterType: 'openai_compatible',
    defaultBaseUrl,
    keyless,
    configFields: [
      {
        key: 'baseUrl',
        label: 'Endpoint Base URL',
        labelVi: 'Endpoint Base URL',
        type: 'text',
        placeholder: defaultBaseUrl ?? 'https://api.example.com/v1',
      },
      {
        key: 'defaultModel',
        label: 'Default Model',
        labelVi: 'Model mặc định',
        type: 'text',
        placeholder: modelPlaceholder,
      },
    ],
    secretFields: keyless
      ? []
      : [
          {
            key: 'apiKey',
            label: `${name} API Key`,
            labelVi: `${name} API Key`,
            type: 'password',
            placeholder: keyPlaceholder,
            envVar,
          },
        ],
  };
}

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  // =========================================================================
  // AI PROVIDERS (App-Managed, aligned with TM-Hub & TM-Platform 19-provider catalog)
  // =========================================================================
  {
    key: 'ai:gemini',
    group: 'ai',
    category: 'ai',
    name: 'Google AI (Gemini)',
    description: 'Primary multimodal LLM for content generation, translation & copilot.',
    descriptionVi: 'Mô hình AI đa phương thức chính cho tạo nội dung, dịch thuật & trợ lý.',
    badge: 'Gemini',
    adapterType: 'google_gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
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
    adapterType: 'openai_compatible',
    defaultBaseUrl: 'https://api.openai.com/v1',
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
    adapterType: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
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
    badge: 'OpenRouter',
    adapterType: 'openai_compatible',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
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
  createOpenAICompatibleProvider({
    key: 'ai:groq',
    name: 'Groq',
    description: 'Ultra-low-latency LPU inference for Llama, Mixtral & Whisper.',
    descriptionVi: 'Suy luận tốc độ cao trên Groq LPU cho Llama, Mixtral & Whisper.',
    badge: 'Groq',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    modelPlaceholder: 'llama-3.3-70b-versatile',
    envVar: 'GROQ_API_KEY',
    keyPlaceholder: 'gsk_...',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek Chat & Reasoner (R1/V3) via OpenAI-compatible API.',
    descriptionVi: 'Mô hình DeepSeek Chat & Reasoner (R1/V3) tương thích OpenAI.',
    badge: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    modelPlaceholder: 'deepseek-chat',
    envVar: 'DEEPSEEK_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:mistral',
    name: 'Mistral AI',
    description: 'Mistral Large, Small & Codestral models via Mistral API.',
    descriptionVi: 'Mô hình Mistral Large, Small & Codestral qua Mistral API.',
    badge: 'Mistral',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    modelPlaceholder: 'mistral-large-latest',
    envVar: 'MISTRAL_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:together',
    name: 'Together AI',
    description: 'Hosted open-weight models with OpenAI-compatible endpoint.',
    descriptionVi: 'Chạy các mô hình mã nguồn mở trên Together AI.',
    badge: 'Together',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    modelPlaceholder: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    envVar: 'TOGETHER_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:cerebras',
    name: 'Cerebras',
    description: 'Wafer-scale high-throughput inference via Cerebras API.',
    descriptionVi: 'Suy luận tốc độ siêu cao qua Cerebras Cloud API.',
    badge: 'Cerebras',
    defaultBaseUrl: 'https://api.cerebras.ai/v1',
    modelPlaceholder: 'llama-3.3-70b',
    envVar: 'CEREBRAS_API_KEY',
    keyPlaceholder: 'csk-...',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:cohere',
    name: 'Cohere (Compatibility API)',
    description: 'Command R / R+ models via Cohere OpenAI-compatible endpoint.',
    descriptionVi: 'Mô hình Cohere Command R / R+ qua endpoint tương thích OpenAI.',
    badge: 'Cohere',
    defaultBaseUrl: 'https://api.cohere.ai/compatibility/v1',
    modelPlaceholder: 'command-r-plus',
    envVar: 'COHERE_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:github_models',
    name: 'GitHub Models',
    description: 'Azure AI inference endpoint authenticated with GitHub PAT.',
    descriptionVi: 'Endpoint GitHub Models / Azure AI xác thực bằng GitHub token.',
    badge: 'GitHub',
    defaultBaseUrl: 'https://models.inference.ai.azure.com',
    modelPlaceholder: 'gpt-4o',
    envVar: 'GITHUB_MODELS_API_KEY',
    keyPlaceholder: 'ghp_...',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:nvidia',
    name: 'NVIDIA NIM',
    description: 'NVIDIA NIM microservices endpoint for enterprise LLMs.',
    descriptionVi: 'Cổng suy luận NVIDIA NIM dành cho mô hình doanh nghiệp.',
    badge: 'NVIDIA',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    modelPlaceholder: 'meta/llama-3.1-70b-instruct',
    envVar: 'NVIDIA_API_KEY',
    keyPlaceholder: 'nvapi-...',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:amd_radeon',
    name: 'AMD Radeon AI',
    description: 'AMD Radeon AI OpenAI-compatible inference gateway.',
    descriptionVi: 'Cổng suy luận AMD Radeon AI tương thích OpenAI.',
    badge: 'AMD',
    defaultBaseUrl: 'https://developer.amd.com.cn/radeon/api/v1',
    modelPlaceholder: 'qwen2.5-72b-instruct',
    envVar: 'AMD_RADEON_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:huggingface',
    name: 'Hugging Face Router',
    description: 'Unified Hugging Face Inference Providers router.',
    descriptionVi: 'Bộ định tuyến Hugging Face Inference Providers.',
    badge: 'HF',
    defaultBaseUrl: 'https://router.huggingface.co/v1',
    modelPlaceholder: 'Qwen/Qwen2.5-72B-Instruct',
    envVar: 'HF_TOKEN',
    keyPlaceholder: 'hf_...',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:zhipu',
    name: 'Zhipu AI (GLM)',
    description: 'GLM-4 models via Zhipu AI PaaS v4 endpoint.',
    descriptionVi: 'Mô hình GLM-4 qua Zhipu AI PaaS v4.',
    badge: 'GLM',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    modelPlaceholder: 'glm-4-plus',
    envVar: 'ZHIPU_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:ollama',
    name: 'Ollama (Local)',
    description: 'Keyless local Ollama server running on localhost or LAN.',
    descriptionVi: 'Máy chủ Ollama nội bộ (không cần API key).',
    badge: 'Local',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    modelPlaceholder: 'qwen2.5:14b',
    keyless: true,
  }),
  createOpenAICompatibleProvider({
    key: 'ai:freellmapi',
    name: 'FreeLLMAPI (Local)',
    description: 'Keyless local FreeLLMAPI proxy deployment.',
    descriptionVi: 'Proxy FreeLLMAPI nội bộ (không cần API key).',
    badge: 'Local',
    defaultBaseUrl: 'http://127.0.0.1:31415/v1',
    modelPlaceholder: 'default',
    keyless: true,
  }),
  createOpenAICompatibleProvider({
    key: 'ai:opencode',
    name: 'OpenCode Server',
    description: 'Self-hosted OpenCode OpenAI-compatible server.',
    descriptionVi: 'Máy chủ OpenCode tự host tương thích OpenAI.',
    badge: 'OpenCode',
    modelPlaceholder: 'default',
    envVar: 'OPENCODE_API_KEY',
  }),
  createOpenAICompatibleProvider({
    key: 'ai:custom_openai',
    name: 'Custom (OpenAI-compatible)',
    description: 'Any custom OpenAI-compatible endpoint managed by this app.',
    descriptionVi: 'Endpoint tương thích OpenAI tùy chỉnh do app tự quản lý.',
    badge: 'Custom',
    modelPlaceholder: 'custom-model',
    envVar: 'CUSTOM_AI_API_KEY',
  }),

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
        envVar: 'CLOUDINARY_CLOUD_NAME',
      },
      {
        key: 'uploadPreset',
        label: 'Upload Preset',
        labelVi: 'Upload Preset',
        type: 'text',
        placeholder: 'tm_unsigned',
        envVar: 'CLOUDINARY_UPLOAD_PRESET',
      },
      {
        key: 'folder',
        label: 'Default Folder',
        labelVi: 'Thư mục mặc định',
        type: 'text',
        placeholder: 'tm-admin/media',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Cloudinary API Key',
        labelVi: 'Cloudinary API Key',
        type: 'password',
        placeholder: '123456789012345',
        envVar: 'CLOUDINARY_API_KEY',
      },
      {
        key: 'apiSecret',
        label: 'Cloudinary API Secret',
        labelVi: 'Cloudinary API Secret',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'CLOUDINARY_API_SECRET',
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
  {
    key: 'infra:cloudflare_r2',
    group: 'infra',
    category: 'storage',
    name: 'Cloudflare R2',
    description: 'Zero-egress S3-compatible object storage on Cloudflare R2.',
    descriptionVi: 'Lưu trữ đối tượng Cloudflare R2 tương thích S3, miễn phí egress.',
    badge: 'R2',
    configFields: [
      {
        key: 'accountId',
        label: 'Cloudflare Account ID',
        labelVi: 'Cloudflare Account ID',
        type: 'text',
        placeholder: '32-char account id',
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
        label: 'Public CDN Base URL',
        labelVi: 'Public CDN Base URL',
        type: 'text',
        placeholder: 'https://cdn.example.com',
      },
    ],
    secretFields: [
      {
        key: 'accessKeyId',
        label: 'R2 Access Key ID',
        labelVi: 'R2 Access Key ID',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'R2_ACCESS_KEY_ID',
      },
      {
        key: 'secretAccessKey',
        label: 'R2 Secret Access Key',
        labelVi: 'R2 Secret Access Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'R2_SECRET_ACCESS_KEY',
      },
    ],
  },
  {
    key: 'infra:resend',
    group: 'infra',
    category: 'messaging',
    name: 'Resend Mail API',
    description: 'Modern transactional email delivery via Resend REST API.',
    descriptionVi: 'Gửi email giao dịch qua Resend REST API.',
    badge: 'Email',
    configFields: [
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Địa chỉ gửi (From)',
        type: 'text',
        placeholder: 'no-reply@example.com',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Resend API Key',
        labelVi: 'Resend API Key',
        type: 'password',
        placeholder: 're_...',
        envVar: 'RESEND_API_KEY',
      },
    ],
  },
  {
    key: 'infra:brevo',
    group: 'infra',
    category: 'messaging',
    name: 'Brevo (Sendinblue) API',
    description: 'Transactional email & marketing messaging via Brevo v3 API.',
    descriptionVi: 'Gửi email giao dịch và thông báo qua Brevo v3 API.',
    badge: 'Email',
    configFields: [
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Địa chỉ gửi (From)',
        type: 'text',
        placeholder: 'no-reply@example.com',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Brevo API Key',
        labelVi: 'Brevo API Key',
        type: 'password',
        placeholder: 'xkeysib-...',
        envVar: 'BREVO_API_KEY',
      },
    ],
  },
  {
    key: 'infra:supabase_storage',
    group: 'infra',
    category: 'storage',
    name: 'Supabase Storage',
    description: 'Object storage buckets integrated with Supabase project.',
    descriptionVi: 'Lưu trữ tệp & hình ảnh qua Supabase Storage.',
    badge: 'Storage',
    configFields: [
      {
        key: 'url',
        label: 'Supabase Project URL',
        labelVi: 'Supabase Project URL',
        type: 'text',
        placeholder: 'https://xxxx.supabase.co',
        envVar: 'SUPABASE_URL',
      },
      {
        key: 'bucket',
        label: 'Bucket Name',
        labelVi: 'Tên Bucket',
        type: 'text',
        placeholder: 'media',
      },
    ],
    secretFields: [
      {
        key: 'serviceRoleKey',
        label: 'Service Role Key',
        labelVi: 'Service Role Key',
        type: 'password',
        placeholder: 'eyJhbGci...',
        envVar: 'SUPABASE_SERVICE_ROLE_KEY',
      },
    ],
  },
  {
    key: 'infra:backblaze_b2',
    group: 'infra',
    category: 'storage',
    name: 'Backblaze B2',
    description: 'Low-cost S3-compatible cloud object storage on Backblaze B2.',
    descriptionVi: 'Lưu trữ đám mây Backblaze B2 tương thích S3.',
    badge: 'Storage',
    configFields: [
      {
        key: 'endpoint',
        label: 'Endpoint URL',
        labelVi: 'Endpoint URL',
        type: 'text',
        placeholder: 'https://s3.us-west-004.backblazeb2.com',
      },
      {
        key: 'bucket',
        label: 'Bucket Name',
        labelVi: 'Tên Bucket',
        type: 'text',
        placeholder: 'tm-assets',
      },
    ],
    secretFields: [
      {
        key: 'keyId',
        label: 'Application Key ID',
        labelVi: 'Application Key ID',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'B2_KEY_ID',
      },
      {
        key: 'applicationKey',
        label: 'Application Key',
        labelVi: 'Application Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'B2_APPLICATION_KEY',
      },
    ],
  },
  {
    key: 'infra:uploadthing',
    group: 'infra',
    category: 'storage',
    name: 'UploadThing',
    description: 'Managed file uploads and CDN delivery via UploadThing.',
    descriptionVi: 'Quản lý upload tệp và phân phối CDN qua UploadThing.',
    badge: 'Storage',
    configFields: [
      {
        key: 'appId',
        label: 'App ID',
        labelVi: 'App ID',
        type: 'text',
        placeholder: 'ut_app_...',
      },
    ],
    secretFields: [
      {
        key: 'token',
        label: 'UploadThing Token',
        labelVi: 'UploadThing Token',
        type: 'password',
        placeholder: 'eyJ...',
        envVar: 'UPLOADTHING_TOKEN',
      },
    ],
  },
  {
    key: 'infra:pexels',
    group: 'infra',
    category: 'storage',
    name: 'Pexels Stock Media',
    description: 'Royalty-free stock photos and videos search integration.',
    descriptionVi: 'Tìm kiếm kho ảnh & video miễn phí từ Pexels.',
    badge: 'Stock Media',
    configFields: [],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Pexels API Key',
        labelVi: 'Pexels API Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'PEXELS_API_KEY',
      },
    ],
  },
  {
    key: 'infra:pixabay',
    group: 'infra',
    category: 'storage',
    name: 'Pixabay Stock Media',
    description: 'Royalty-free stock images and illustrations search.',
    descriptionVi: 'Tìm kiếm kho ảnh minh họa miễn phí từ Pixabay.',
    badge: 'Stock Media',
    configFields: [],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Pixabay API Key',
        labelVi: 'Pixabay API Key',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'PIXABAY_API_KEY',
      },
    ],
  },
  {
    key: 'infra:sendgrid',
    group: 'infra',
    category: 'messaging',
    name: 'SendGrid Mail API',
    description: 'Transactional & bulk email delivery via Twilio SendGrid.',
    descriptionVi: 'Gửi email giao dịch qua SendGrid Web API.',
    badge: 'Email',
    configFields: [
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Địa chỉ gửi (From)',
        type: 'text',
        placeholder: 'no-reply@example.com',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'SendGrid API Key',
        labelVi: 'SendGrid API Key',
        type: 'password',
        placeholder: 'SG....',
        envVar: 'SENDGRID_API_KEY',
      },
    ],
  },
  {
    key: 'infra:mailgun',
    group: 'infra',
    category: 'messaging',
    name: 'Mailgun API',
    description: 'Email routing and transactional delivery via Mailgun.',
    descriptionVi: 'Gửi & định tuyến email giao dịch qua Mailgun.',
    badge: 'Email',
    configFields: [
      {
        key: 'domain',
        label: 'Sending Domain',
        labelVi: 'Domain gửi mail',
        type: 'text',
        placeholder: 'mg.example.com',
      },
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Địa chỉ gửi (From)',
        type: 'text',
        placeholder: 'no-reply@example.com',
      },
    ],
    secretFields: [
      {
        key: 'apiKey',
        label: 'Mailgun API Key',
        labelVi: 'Mailgun API Key',
        type: 'password',
        placeholder: 'key-...',
        envVar: 'MAILGUN_API_KEY',
      },
    ],
  },
  {
    key: 'infra:postmark',
    group: 'infra',
    category: 'messaging',
    name: 'Postmark API',
    description: 'High-deliverability transactional email via Postmark.',
    descriptionVi: 'Gửi email giao dịch độ tin cậy cao qua Postmark.',
    badge: 'Email',
    configFields: [
      {
        key: 'fromAddress',
        label: 'From Address',
        labelVi: 'Địa chỉ gửi (From)',
        type: 'text',
        placeholder: 'no-reply@example.com',
      },
    ],
    secretFields: [
      {
        key: 'serverToken',
        label: 'Postmark Server Token',
        labelVi: 'Postmark Server Token',
        type: 'password',
        placeholder: '••••••••',
        envVar: 'POSTMARK_SERVER_TOKEN',
      },
    ],
  },
];
