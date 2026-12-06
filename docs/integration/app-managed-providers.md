# App-Managed Provider Architecture (`tm-admin`)

> Tài liệu mô tả kiến trúc **App-Managed Providers** (ứng dụng tự quản lý key & cấu hình kết nối), đồng bộ danh mục AI provider với hệ sinh thái `tm-hub` & `tm-platform`.
> Đã đối chiếu lại với `lib/providerCatalog.ts`, `server/providers/runtime.ts`, `app/api/providers/*` (2026-12-06). Xem thêm [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md) (`S-06`), [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-007`), [`../ENVIRONMENT.md`](../ENVIRONMENT.md).

---

## 1. Mô hình Ownership: App-Managed (`app-local`)

Theo chuẩn kiến trúc app-local (`@tuanmjnh/tm-ai-client`), `tm-admin` tự quản lý cấu hình và API key của mình độc lập với Control Plane:

- **Lưu trữ tại DB riêng của app**: Toàn bộ cấu hình provider của `tm-admin` được lưu vào collection `provider_configs` trong MongoDB riêng của ứng dụng, thông qua model [ProviderConfig.ts](../../server/models/ProviderConfig.ts).
- **Mã hóa đầu cuối tại Server Runtime**: Toàn bộ trường nhạy cảm (`secretFields`) được mã hóa bằng **AES-256-GCM** (`v1:<iv>:<tag>:<ciphertext>`) trước khi ghi xuống MongoDB ([runtime.ts](../../server/providers/runtime.ts)), sử dụng `deriveEncryptionKey()` (`sha256` của khóa nguồn):
  - Chuỗi đọc hiện tại trong code: `TM_PROVIDER_SECRET_KEY` → `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI` → (nếu `NODE_ENV !== 'production'`: `tm-admin-dev-keystore:<cwd>`, hoặc key ngẫu nhiên trong bộ nhớ). Không có `ADMIN_PASSCODE`.
  - **Ràng buộc vận hành (`ADR-007`, `S-06`)**: Trên production **luôn phải đặt riêng `TM_PROVIDER_SECRET_KEY`**. Không dựa vào fallback `AUTH_SESSION_SECRET`, `TM_ADMIN_SERVICE_KEY` hay `MONGODB_URI` vì xoay vòng (rotate) các khóa đó sẽ làm secret đã mã hóa trong `provider_configs` không giải mã được (hiện chưa có công cụ re-encrypt `v2:`, theo `S-06`).
- **Không lộ plaintext ra Client**: API `GET /api/providers` chỉ trả về trạng thái `configured`, `source` (`database` | `env` | `none`) và chuỗi đã che (`masked`).
- **Thứ tự ưu tiên đọc cấu hình (`resolveProviderRuntime`)**:
  1. Giá trị cấu hình & secret giải mã từ MongoDB (`provider_configs`) — ưu tiên cao nhất.
  2. Biến môi trường trong `.env.local` / `.env` (`envVar` fallback — trừ `CLOUDINARY_URL` được đọc bổ sung ở media runtime, các provider khác chỉ đọc fallback hoặc dùng từ DB).
  3. Giá trị mặc định của catalog (`defaultBaseUrl` cho các provider OpenAI-compatible / local).

---

## 2. Danh mục AI Providers (19 built-in — đồng bộ `tm-hub` / `tm-platform`)

Định nghĩa tại [lib/providerCatalog.ts](../../lib/providerCatalog.ts):

| Key | Tên hiển thị | Adapter | Base URL mặc định | Env Fallback | Ghi chú |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ai:gemini` | Google AI (Gemini) | `google_gemini` | `https://generativelanguage.googleapis.com/v1beta` | `GEMINI_API_KEY` | Multimodal chính |
| `ai:openai` | OpenAI | `openai_compatible` | `https://api.openai.com/v1` | `OPENAI_API_KEY` | GPT-4o / o-series |
| `ai:anthropic` | Anthropic Claude | `anthropic` | `https://api.anthropic.com/v1` | `ANTHROPIC_API_KEY` | Claude Sonnet / Haiku |
| `ai:openrouter` | OpenRouter | `openai_compatible` | `https://openrouter.ai/api/v1` | `OPENROUTER_API_KEY` | Gateway đa model |
| `ai:groq` | Groq | `openai_compatible` | `https://api.groq.com/openai/v1` | `GROQ_API_KEY` | LPU tốc độ cao |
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
| `ai:opencode` | OpenCode Server | `openai_compatible` | *(tự nhập)* | `OPENCODE_API_KEY` | Self-hosted |
| `ai:custom_openai` | Custom (OpenAI-compatible) | `openai_compatible` | *(tự nhập)* | `CUSTOM_AI_API_KEY` | Endpoint tùy chỉnh |

---

## 3. Danh mục Infrastructure, Storage & Messaging Providers (16 providers)

Định nghĩa tại [lib/providerCatalog.ts](../../lib/providerCatalog.ts) (không có `infra:tm_hub` trong catalog hiện tại):

| Key | Nhóm | Tên hiển thị | Env Fallback chính |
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

## 4. API & Kiểm tra kết nối

- `GET /api/providers?category=ai|infra` ([app/api/providers/route.ts](../../app/api/providers/route.ts)): Liệt kê catalog kèm trạng thái kết nối (`database` / `env` / `none`), guard `settings:view`.
- `PUT /api/providers`: Lưu cấu hình & mã hóa secret vào `provider_configs`, guard `settings:edit`.
- `POST /api/providers/test` ([app/api/providers/test/route.ts](../../app/api/providers/test/route.ts)):
  - Kiểm tra thực tế tới endpoint của `ai:gemini`, `ai:anthropic`, toàn bộ 17 provider `openai_compatible` (bao gồm endpoint local không cần key như `ai:ollama`, `ai:freellmapi`), `infra:cloudflare_r2`, `infra:s3`, `infra:cloudinary`, `infra:resend`, và `infra:brevo`.
- Giao diện quản trị: `/ai-providers` và `/infra-providers` ([ProvidersView.tsx](../../components/admin/views/ProvidersView.tsx)).
