# App-Managed Provider Architecture (`tm-admin`)

> Architecture documentation for **App-Managed Providers** (self-managed credentials and connection settings), aligned with the AI provider catalog across `tm-hub` & `tm-platform`.
> Reconciled against `lib/providerCatalog.ts`, `server/providers/runtime.ts`, and `app/api/providers/*` (2026-12-06). See also [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md) (`S-06`), [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-007`), and [`../ENVIRONMENT.md`](../ENVIRONMENT.md).

---

## 1. Ownership Model: App-Managed (`app-local`)

Following the app-local standard (`@tuanmjnh/tm-ai-client`), `tm-admin` manages its own provider configurations and API keys independently of the Control Plane:

- **Stored in the app's own DB**: All provider configurations live in the `provider_configs` collection in `tm-admin`'s MongoDB via [ProviderConfig.ts](../../server/models/ProviderConfig.ts).
- **Server-side encryption**: All sensitive fields (`secretFields`) are encrypted with **AES-256-GCM** (`v2:` when `TM_PROVIDER_SECRET_KEY` >= 16 chars, legacy `v1:` fallback) before writing to MongoDB ([runtime.ts](../../server/providers/runtime.ts)):
  - Fallback chain in code: `TM_PROVIDER_SECRET_KEY` → `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI` → (in non-production: `tm-admin-dev-keystore:<cwd>`, or an in-memory ephemeral key). There is no `ADMIN_PASSCODE`.
  - **Operational constraint (`ADR-007`, `S-06`)**: In production, **always configure a dedicated `TM_PROVIDER_SECRET_KEY`**. Do not rely on `AUTH_SESSION_SECRET`, `TM_ADMIN_SERVICE_KEY`, or `MONGODB_URI` fallbacks because rotating those keys invalidates ciphertexts unless re-encrypted with `scripts/rotate-provider-keys.mjs`.
- **No plaintext exposed to Client**: `GET /api/providers` returns only `configured`, `source` (`database` | `env` | `none`), and a `masked` preview string.
- **Resolution priority (`resolveProviderRuntime`)**:
  1. Decrypted configuration & secrets from MongoDB (`provider_configs`) — highest priority.
  2. Environment variables in `.env.local` / `.env` (`envVar` fallback — plus `CLOUDINARY_URL` in the media runtime).
  3. Catalog defaults (`defaultBaseUrl` for OpenAI-compatible / local providers).

---

## 2. AI Providers Catalog (19 built-in — aligned with `tm-hub` / `tm-platform`)

Defined in [lib/providerCatalog.ts](../../lib/providerCatalog.ts):

| Key | Display Name | Adapter | Default Base URL | Env Fallback | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ai:gemini` | Google AI (Gemini) | `google_gemini` | `https://generativelanguage.googleapis.com/v1beta` | `GEMINI_API_KEY` | Primary multimodal |
| `ai:openai` | OpenAI | `openai_compatible` | `https://api.openai.com/v1` | `OPENAI_API_KEY` | GPT-4o / o-series |
| `ai:anthropic` | Anthropic Claude | `anthropic` | `https://api.anthropic.com/v1` | `ANTHROPIC_API_KEY` | Claude Sonnet / Haiku |
| `ai:openrouter` | OpenRouter | `openai_compatible` | `https://openrouter.ai/api/v1` | `OPENROUTER_API_KEY` | Multi-model gateway |
| `ai:groq` | Groq | `openai_compatible` | `https://api.groq.com/openai/v1` | `GROQ_API_KEY` | High-speed LPU |
| `ai:deepseek` | DeepSeek | `openai_compatible` | `https://api.deepseek.com/v1` | `DEEPSEEK_API_KEY` | DeepSeek Chat / R1 |
| `ai:mistral` | Mistral AI | `openai_compatible` | `https://api.mistral.ai/v1` | `MISTRAL_API_KEY` | Mistral / Codestral |
| `ai:together` | Together AI | `openai_compatible` | `https://api.together.xyz/v1` | `TOGETHER_API_KEY` | Open-weight hosting |
| `ai:cerebras` | Cerebras | `openai_compatible` | `https://api.cerebras.ai/v1` | `CEREBRAS_API_KEY` | Wafer-scale inference |
| `ai:cohere` | Cohere (Compatibility) | `openai_compatible` | `https://api.cohere.ai/compatibility/v1` | `COHERE_API_KEY` | Command R / R+ |
| `ai:github_models` | GitHub Models | `openai_compatible` | `https://models.inference.ai.azure.com` | `GITHUB_MODELS_API_KEY` | Azure AI / GitHub PAT |
| `ai:nvidia` | NVIDIA NIM | `openai_compatible` | `https://integrate.api.nvidia.com/v1` | `NVIDIA_API_KEY` | Enterprise NIM |
| `ai:amd_radeon` | AMD Radeon AI | `openai_compatible` | `https://developer.amd.com.cn/radeon/api/v1` | `AMD_RADEON_API_KEY` | Radeon AI gateway |
| `ai:huggingface` | Hugging Face Router | `openai_compatible` | `https://router.huggingface.co/v1` | `HF_TOKEN` | HF Inference Router |
| `ai:zhipu` | Zhipu AI (GLM) | `openai_compatible` | `https://open.bigmodel.cn/api/paas/v4` | `ZHIPU_API_KEY` | GLM-4 series |
| `ai:ollama` | Ollama (Local) | `openai_compatible` | `http://127.0.0.1:11434/v1` | — | **Keyless** (Local/LAN) |
| `ai:freellmapi` | FreeLLMAPI (Local) | `openai_compatible` | `http://127.0.0.1:31415/v1` | — | **Keyless** (Local proxy) |
| `ai:opencode` | OpenCode Server | `openai_compatible` | *(custom)* | `OPENCODE_API_KEY` | Self-hosted |
| `ai:custom_openai` | Custom (OpenAI-compatible) | `openai_compatible` | *(custom)* | `CUSTOM_AI_API_KEY` | Custom endpoint |

---

## 3. Infrastructure, Storage & Messaging Providers Catalog (16 providers)

Defined in [lib/providerCatalog.ts](../../lib/providerCatalog.ts) (no `infra:tm_hub` exists in the current catalog):

| Key | Category | Display Name | Primary Env Fallback |
| :--- | :--- | :--- | :--- |
| `infra:cloudinary` | Storage | Cloudinary Media | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| `infra:s3` | Storage | S3 / Compatible Storage | `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` |
| `infra:cloudflare_r2` | Storage | Cloudflare R2 | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` |
| `infra:supabase_storage` | Storage | Supabase Storage | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `infra:backblaze_b2` | Storage | Backblaze B2 | `B2_KEY_ID`, `B2_APPLICATION_KEY` |
| `infra:uploadthing` | Storage | UploadThing | `UPLOADTHING_TOKEN` |
| `infra:pexels` | Stock Media | Pexels Stock Media | `PEXELS_API_KEY` |
| `infra:pixabay` | Stock Media | Pixabay Stock Media | `PIXABAY_API_KEY` |
| `infra:google` | Google | Google OAuth, Analytics & Maps | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_MAPS_API_KEY` |
| `infra:smtp` | Messaging | SMTP Email Server | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` |
| `infra:resend` | Messaging | Resend Mail API | `RESEND_API_KEY` |
| `infra:brevo` | Messaging | Brevo (Sendinblue) API | `BREVO_API_KEY` |
| `infra:sendgrid` | Messaging | SendGrid Mail API | `SENDGRID_API_KEY` |
| `infra:mailgun` | Messaging | Mailgun API | `MAILGUN_API_KEY` |
| `infra:postmark` | Messaging | Postmark API | `POSTMARK_SERVER_TOKEN` |
| `infra:vapid` | Messaging | Web Push (VAPID) | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` |

---

## 4. API & Connection Testing

- `GET /api/providers?category=ai|infra` ([app/api/providers/route.ts](../../app/api/providers/route.ts)): Lists catalog entries and connection status (`database` / `env` / `none`), guarded by `settings:view`.
- `PUT /api/providers`: Saves config and encrypts secrets into `provider_configs`, guarded by `settings:edit`.
- `POST /api/providers/test` ([app/api/providers/test/route.ts](../../app/api/providers/test/route.ts)):
  - Runs live connectivity checks against `ai:gemini`, `ai:anthropic`, all 17 `openai_compatible` providers (including keyless local endpoints such as `ai:ollama` and `ai:freellmapi`), `infra:cloudflare_r2`, `infra:s3`, `infra:cloudinary`, `infra:resend`, and `infra:brevo`.
- Admin UI: `/ai-providers` and `/infra-providers` ([ProvidersView.tsx](../../components/admin/views/ProvidersView.tsx)).
