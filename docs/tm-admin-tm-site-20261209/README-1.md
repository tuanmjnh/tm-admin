# TM Ecosystem — Data Contracts, Google Maps, 3D Product & Media AI Upgrade

**Ngày lập:** 2026-12-09  
**Phạm vi:** `tuanmjnh/tm-platform`, `tuanmjnh/tm-admin`, `tuanmjnh/tm-site`  
**Mục đích:** Tài liệu giao việc cho AI coding agent. Đây là đặc tả nâng cấp, không phải tuyên bố rằng code đã được thay đổi.

## 1. Các tài liệu theo repository

| Repository | Tài liệu | Trọng tâm |
|---|---|---|
| `tm-platform` | [TM-PLATFORM-DATA-CONTRACTS-UPGRADE.md](./TM-PLATFORM-DATA-CONTRACTS-UPGRADE.md) | Mở rộng `tm-data-contracts`: địa chỉ công ty + Google Maps pin, `model3d`, media asset contracts, usage tracking, versioning |
| `tm-admin` | [TM-ADMIN-MEDIA-COMPANY-PRODUCT-UPGRADE.md](./TM-ADMIN-MEDIA-COMPANY-PRODUCT-UPGRADE.md) | Quản trị địa chỉ, sản phẩm 3D, Media Library, upload 3D, AI Media Assistant và quy trình duyệt |
| `tm-site` | [TM-SITE-STOREFRONT-MAP-3D-UPGRADE.md](./TM-SITE-STOREFRONT-MAP-3D-UPGRADE.md) | Tự kết nối MongoDB, đọc shared collections bằng model/repository riêng, render map và Three.js, bảo vệ public DTO |

## 2. Kiến trúc đã chốt

```text
                  @tuanmjnh/tm-data-contracts
                 Zod schemas / TS types / registry
                         (tm-platform)
                          /         \
                         /           \
              tm-admin                 tm-site
        Next.js + Mongoose        Next.js + Mongoose
        own models / APIs         own models / APIs
              |                         |
              +------ MongoDB ----------+
                    shared collections
```

- `tm-platform` chỉ cung cấp **data contracts, types, validators, collection metadata và helper thuần**. Không xuất Mongoose model, DB connection, API route hoặc UI component.
- `tm-admin` và `tm-site` có runtime, kết nối MongoDB, Mongoose models, repositories, services, APIs, deployment và release độc lập.
- `tm-admin` là nơi quản trị dữ liệu gốc: thông tin công ty/địa điểm, menu, sản phẩm, danh mục, nội dung và Media Library.
- `tm-site` tự xây dựng API/read model phù hợp storefront và truy vấn MongoDB trực tiếp qua `tm-mongo` + `mongoose`; không bắt buộc gọi HTTP API của TM-Admin.
- Hai app dùng chung database/collections **không có nghĩa là được quyền ghi mọi trường của nhau**. Quyền đọc/ghi phải được khai báo theo collection và operation; riêng orders, stock, payments cần quyết định owner trước khi bật production checkout.

## 3. Baseline đã rà soát

Các SHA bên dưới là trạng thái `main` được đọc khi chuẩn bị tài liệu; AI phải kiểm tra lại `HEAD` trước khi sửa vì repository có thể đã có commit mới.

| Repository | Main commit đã rà soát | Quan sát chính |
|---|---|---|
| `tm-platform` | `89ef12c4afbd91fd619ff3897aa5117808355fe8` | `@tuanmjnh/tm-data-contracts` đang ở `0.1.1`, `DATA_CONTRACT_SCHEMA_VERSION` là `1.0.0`; `config.ts` có `CompanyDocSchema.address` dạng string/localized/legacy array; `catalog.ts` chưa có `model3d`; registry chưa đăng ký `media_assets`. |
| `tm-admin` | `4499b246af0dec0076ff8b241d865a97b0688dbf` | Đã dùng `tm-data-contracts@0.1.1`; `Company.ts` chỉ có `address: string`; `Product.ts` chưa có `model3d`; `MediaAsset` và Media Center đã có, nhưng chưa hỗ trợ loại `model3d`; upload allowlist mới bao gồm ảnh/PDF/video/audio. |
| `tm-site` | `8e08be0e719136970fef1e3146831857db10e78e` | Đã có `mongoose`, `tm-mongo`, Mongo connection manager; hiện có repository truy vấn native Mongo và API riêng. Cần chuẩn hóa models/repositories bằng contract chung và thêm renderer map/3D; package chưa thấy khai báo `tm-data-contracts` trong `package.json` tại baseline. |

### Source files đã đối chiếu

- Platform: [config.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/config.ts), [catalog.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/catalog.ts), [registry.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/registry.ts), [common.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/common.ts), [tm-data-contracts README](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/README.md).
- Admin: [Company.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Company.ts), [Product.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Product.ts), [MediaAsset.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/MediaAsset.ts), [storage.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/media/storage.ts), [MediaView.tsx](https://github.com/tuanmjnh/tm-admin/blob/main/components/admin/views/MediaView.tsx), [AI client](https://github.com/tuanmjnh/tm-admin/blob/main/server/ai/client.ts).
- Site: [Mongo connection](https://github.com/tuanmjnh/tm-site/blob/main/server/db/mongo.ts), [Mongo repository](https://github.com/tuanmjnh/tm-site/blob/main/server/db/tm-admin-repository.ts), [storefront loaders](https://github.com/tuanmjnh/tm-site/blob/main/server/loaders/storefront.ts), [package.json](https://github.com/tuanmjnh/tm-site/blob/main/package.json).

## 4. Các quyết định thiết kế đề xuất

### 4.1 Company addresses: giữ `address` legacy, thêm `addresses[]` canonical

Trong TM-Admin, `Company.ts` hiện định nghĩa `address` là một string. Trong `tm-data-contracts/config.ts`, `address` còn hỗ trợ localized object và legacy array. Không được đổi field `address` từ string thành array một cách trực tiếp vì có nguy cơ phá code đang đọc/ghi `company.address`.

Đề xuất:

- Giữ nguyên `address` để tương thích ngược.
- Thêm `addresses: CompanyAddressDoc[]` làm danh sách địa điểm canonical mới.
- Mỗi item có `mapEmbed?: CompanyAddressMapEmbed`, cùng `id`, `label`, `address`, `fullAddress`, `phone`, `email`, `isDefault`, `isActive`, `sortOrder`.
- `mapEmbed` lưu dữ liệu định vị (Google Place ID hoặc query hoặc cặp latitude/longitude) chứ **không lưu nguyên HTML iframe**.
- Site/Admin tạo iframe URL từ metadata đã validate và API key bị giới hạn domain/API. Khi không có cấu hình map thì vẫn hiển thị địa chỉ và link mở Google Maps.

Google Maps Embed API hiển thị map bằng iframe `src`, hỗ trợ query địa chỉ hoặc Place ID, và yêu cầu API key; key cần restriction theo website/API. Tham khảo [Embed a map](https://developers.google.com/maps/documentation/embed/embedding-map) và [API key setup](https://developers.google.com/maps/documentation/embed/get-api-key).

### 4.2 Product model3d: giữ shape đơn giản nhưng thêm khả năng quản trị asset

Shape đề xuất cho v1:

```ts
model3d?: {
  url: string;                 // URL GLB/GLTF chính
  posterUrl: string;           // ảnh preview/fallback, bắt buộc khi có model3d
  usdzUrl?: string;             // tùy chọn cho Apple Quick Look / AR
  autoRotate?: boolean;        // default false
  format?: 'glb' | 'gltf';     // default 'glb'
  assetId?: string;            // MediaAsset _id để track usage
  posterAssetId?: string;
  usdzAssetId?: string;
  cameraControls?: boolean;    // default true
  autoPlayAnimation?: boolean;// default false
}
```

Nhận xét: `url`, `posterUrl`, `usdzUrl`, `autoRotate` là đủ để prototype một viewer, nhưng thiếu định dạng, quyền quản trị asset, khả năng track/xóa an toàn và các control cơ bản. Các field bổ sung phía trên giữ gọn nhưng giải quyết phần lớn nhu cầu vận hành. `posterUrl` nên bắt buộc khi `model3d` tồn tại; viewer phải có poster fallback.

- Ưu tiên **GLB** cho file model chính vì gói geometry/material/texture trong một file dễ phân phối hơn; hỗ trợ GLTF nếu cần pipeline nhiều tài nguyên.
- Three.js dùng `GLTFLoader` cho glTF 2.0/GLB; `usdzUrl` không phải file để đưa vào `GLTFLoader`.
- USDZ dùng cho trải nghiệm Apple Quick Look trên iOS/iPadOS; giữ nó là asset AR tùy chọn riêng. Tham khảo [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Three.js loading models](https://threejs.org/manual/pages/loading-3d-models.html), [Apple Quick Look](https://developer.apple.com/documentation/quicklook/).
- Không đưa renderer-specific camera vector, shader, Three.js scene graph hoặc animation metadata phức tạp vào persisted product contract trong v1. Đưa các cấu hình viewer nâng cao vào version sau khi có use case thực tế.

### 4.3 File management và AI

Không cần dựng một File Manager hoàn toàn mới: TM-Admin đã có `MediaAsset`, `MediaView`, storage adapter cho local/Cloudinary/S3-R2. Nên **nâng cấp Media Center hiện có** thành nguồn quản trị tài sản thống nhất, thêm 3D media type, asset reference, version/lifecycle và xử lý upload file lớn.

Nên có AI Media Assistant tích hợp bên trong Media Center/Product editor của TM-Admin. Không đặt AI file generation vào `tm-platform`: Platform giữ contract thuần, Admin quản lý provider, job, file đầu ra và duyệt xuất bản. AI client hiện được kiểm tra chủ yếu cho chat/model discovery; không được suy ra rằng mọi provider đã hỗ trợ image/3D generation. Capability phải được khai báo và kiểm tra trước khi hiển thị action.

## 5. Thứ tự triển khai

1. **P0 — tm-platform:** hoàn thiện schema và test; phát hành `tm-data-contracts` phiên bản minor tương thích ngược.
2. **P0 — tm-admin:** cập nhật Company/Product/MediaAsset models, migration dry-run, UI quản trị địa chỉ và 3D.
3. **P0 — tm-site:** sử dụng contracts mới, own Mongoose models/repositories/API, render map và 3D an toàn.
4. **P1 — Media lifecycle:** upload lớn dạng direct-to-object-storage, asset usage, versioning, derivatives, orphan detection.
5. **P1 — AI Media Assistant:** metadata + thao tác ảnh trước; image generation/file generation theo capability thật; 3D generation để phase riêng.
6. **P2 — tối ưu liên app:** contract conformance CI, revalidation event/webhook, data ownership matrix, monitoring.

## 6. Cách giao việc cho AI

Mở từng file MD tương ứng trong repository đích và yêu cầu agent:

1. Đọc `AGENTS.md`, README, ADR, source hiện tại và ghi nhận commit HEAD.
2. Audit file/field/route thật trước khi sửa; cập nhật kế hoạch nếu code đã thay đổi.
3. Triển khai theo phase, không làm tắt kiểm tra hoặc xóa compatibility để build xanh.
4. Tạo migration dry-run, test old documents và new documents; tuyệt đối không ghi đè dữ liệu cũ khi chưa có báo cáo.
5. Chỉ commit vào branch riêng; không merge/deploy production nếu chưa được owner yêu cầu.
6. Báo cáo file thay đổi, test command/output, migration count, residual risks và quyết định còn cần owner.

