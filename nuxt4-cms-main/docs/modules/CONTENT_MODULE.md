# Content Module

> Last verified against code: 2026-09-27

## Overview

The Content module manages **posts** (blog/articles), **pages** (static/hierarchical), **content categories** (taxonomy), **attributes** (custom key-value pairs), and **keywords/tags** (SEO & tagging). All content types share the `contents` MongoDB collection (`server/models/Content.ts`) differentiated by the `type` field (`post` | `page` | `item` | `project` | `service`), while categories live in `content_categories` (`server/models/ContentCategory.ts`).

**Related docs:** [../API_REFERENCE.md](../API_REFERENCE.md),
[../ARCHITECTURE.md](../ARCHITECTURE.md), [SYSTEM_MODULE.md](SYSTEM_MODULE.md),
[COMMERCE_MODULE.md](COMMERCE_MODULE.md), [CATALOG_MODULE.md](CATALOG_MODULE.md),
[../QUICK_REFERENCE.md](../QUICK_REFERENCE.md), [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md)

### Verified endpoint map

| Area | Base path | Endpoints |
|------|-----------|-----------|
| Posts (admin) | `/api/v1/admin/content/posts*` | 11 |
| Pages (admin) | `/api/v1/admin/content/pages*` | 11 |
| Categories (admin) | `/api/v1/admin/content/categories*` | 10 |
| Attributes (admin) | `/api/v1/admin/attributes*` | 10 |
| Keywords (admin) | `/api/v1/admin/keywords*` | 8 |
| Public resolve | `/api/v1/public/resolve/[...slug]` | 1 |

---

## 1. Data models

### 1.1 Content (`server/models/Content.ts`)

Single collection for all content types; `type` discriminates.

| Group | Fields | Notes |
|-------|--------|-------|
| **Identity** | `_id`, `type` (`post`|`page`|`item`|`project`|`service`), `format` (`standard`|`gallery`|`video`|`audio`|`quote`|`link`|`dynamic`), `tenantId` | `format` drives editor UI |
| **Localized** | `title{vi,en}`, `slug{vi,en}`, `fullPath{vi,en}`, `content{vi,en}`, `excerpt{vi,en}`, `description{vi,en}` | `fullPath` auto-generated from slug + parent/category; `searchString` shadow field for text search |
| **Author** | `author{userId, name, avatar, url}` | Snapshot at create time |
| **Taxonomy** | `categories[]` (ref `content_categories`), `tags[]` (`{title, slug}`) | Tags synced via `keywordService.syncTags()` |
| **Attributes** | `attributes[{g, k, v}]` | Custom key-value pairs (group, key, value) |
| **SEO** | `seo{title, description, keywords[], image, ogType, robots}` | Keywords synced via `keywordService.syncKeywords()` |
| **Publishing** | `status` (`draft`|`published`|`scheduled`|`archived`), `publishedAt`, `scheduledAt`, `expiredAt`, `isDeleted`, `deletedAt` | `publishedAt` auto-set when status → `published` |
| **Page hierarchy** | `parent` (ref `contents`), `template` (`default`|`full_width`|`landing`|`contact`), `sort` | Pages only |
| **Media** | `thumbnail`, `gallery[]`, `media[{type,url,duration,thumbnail,title,excerpt}]`, `quote{text,author}`, `linkUrl` | Format-specific fields cleaned on save |
| **Display** | `display{flags[], priority, showOnHome}` | `flags`: `featured`|`hot`|`new` |
| **Stats** | `views`, `likes`, `shares`, `comments`, `ratingCount`, `ratingAverage` | Denormalized counters |
| **History** | `history[{field,oldValue,newValue,at,actor}]` | Auto-logged by `historyService` |

**Indexes** (24 total): text on `searchString`, unique on `tenantId+fullPath`, compound on `type+status+publishedAt`, `categories+status+publishedAt`, `tags+status`, `author+status`, `display.flags+priority`, `parent+sort`.

### 1.2 ContentCategory (`server/models/ContentCategory.ts`)

| Field | Notes |
|-------|-------|
| `title{vi,en}`, `slug{vi,en}`, `fullPath{vi,en}`, `description{vi,en}` | `fullPath` = parent path + slug |
| `pid` (ref self), `ancestors[{_id,title,slug}]` | Materialized path for tree queries |
| `type` (`news`|`tutorial`|`case-study`|`event`|`promotion`|`review`) | From system data `content_category_type` |
| `image`, `banner`, `thumbnail`, `gallery[]` | Media |
| `attributes[{g,k,v}]`, `tags[]` | Same pattern as Content |
| `seo`, `sort`, `isDeleted`, `history[]`, `searchString` | |

### 1.3 Attribute (`server/models/Attribute.ts`)

| Field | Notes |
|-------|-------|
| `title`, `slug`, `type` (`content`|`item`), `values[]` | `type` scopes the attribute to content or catalog |
| `sort`, `history[]`, `isDeleted` | |

### 1.4 Keywords (`server/models/Keywords.ts`)

| Field | Notes |
|-------|-------|
| `title`, `slug`, `type` (`tag`|`keyword`|`hashtag`), `scope` (`item`|`content`|`share`) | `scope` filters where tags are suggested |
| `description`, `color`, `count` (usage counter) | |
| `history[]`, `isDeleted` | |

---

## 2. Admin API — Posts (`/api/v1/admin/content/posts*`)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/admin/content/posts` | Paged list (query: `type`, `limit`, `cursor`, `search`, `status`, `category`, `tag`, `author`, `sort`, `fields`) |
| `POST` | `/api/v1/admin/content/posts` | Create post (validated by `createPostSchema`) |
| `POST` | `/api/v1/admin/content/posts/list` | Filtered cursor query (body mirrors GET params) |
| `PATCH` | `/api/v1/admin/content/posts` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE` | `/api/v1/admin/content/posts` | Permanent bulk delete (`{ ids }`) |
| `POST` | `/api/v1/admin/content/posts/check` | Slug uniqueness (`{ slug, type, excludeId }`) |
| `GET` | `/api/v1/admin/content/posts/[id]` | Detail |
| `PUT` | `/api/v1/admin/content/posts/[id]` | Update (partial validated) |
| `DELETE` | `/api/v1/admin/content/posts/[id]` | Soft delete (`isDeleted`, `deletedAt`) |
| `GET` | `/api/v1/admin/content/posts/[id]/history` | Change history |
| `PUT` | `/api/v1/admin/content/posts/order` | Bulk sort order (`{ _id, sort }[]`) |

**Create payload example** (`POST /api/v1/admin/content/posts`):

```json
{
  "title": { "vi": "Bài viết mẫu", "en": "Sample Post" },
  "slug": { "vi": "bai-viet-mau", "en": "sample-post" },
  "excerpt": { "vi": "Tóm tắt", "en": "Excerpt" },
  "content": { "vi": "<p>Nội dung HTML</p>", "en": "<p>HTML content</p>" },
  "status": "draft",
  "format": "standard",
  "categories": ["<category-id>"],
  "tags": [{ "title": "tag1", "slug": "tag1" }],
  "attributes": [{ "k": "author_type", "v": "staff", "g": "meta" }],
  "seo": { "title": { "vi": "SEO Title" }, "keywords": ["seo", "tag"] },
  "thumbnail": null,
  "scheduledAt": null,
  "display": { "flags": [], "priority": 0, "showOnHome": false }
}
```

**List filter body** (`POST /api/v1/admin/content/posts/list`):

```json
{
  "q": "search term",
  "status": ["published", "draft"],
  "format": ["standard", "video"],
  "categories": ["<cat-id>"],
  "isDeleted": false,
  "sort": { "createdAt": -1 },
  "limit": 16,
  "cursor": "base64encoded"
}
```

---

## 3. Admin API — Pages (`/api/v1/admin/content/pages*`)

Identical endpoint structure to posts, but `type` forced to `page`.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/admin/content/pages` | Paged list |
| `POST` | `/api/v1/admin/content/pages` | Create page (`createPageSchema`) |
| `POST` | `/api/v1/admin/content/pages/list` | Filtered cursor query |
| `PATCH` | `/api/v1/admin/content/pages` | Bulk soft delete/restore |
| `DELETE` | `/api/v1/admin/content/pages` | Permanent bulk delete |
| `POST` | `/api/v1/admin/content/pages/check` | Slug uniqueness |
| `GET` | `/api/v1/admin/content/pages/[id]` | Detail |
| `PUT` | `/api/v1/admin/content/pages/[id]` | Update |
| `DELETE` | `/api/v1/admin/content/pages/[id]` | Soft delete |
| `GET` | `/api/v1/admin/content/pages/[id]/history` | History |
| `PUT` | `/api/v1/admin/content/pages/order` | Bulk `parent` + `sort` update |

**Page-specific fields** (vs posts): `template`, `parent`, `sort`. No `format`, `gallery`, `media`, `quote`, `linkUrl`.

---

## 4. Admin API — Categories (`/api/v1/admin/content/categories*`)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/admin/content/categories` | Paged list (`type`, `limit`, `page`, `fields`) |
| `POST` | `/api/v1/admin/content/categories` | Create (`createContentCategorySchema`) |
| `POST` | `/api/v1/admin/content/categories/list` | Filtered query (`q`, `type`, `isDeleted`, `sort`, `limit`, `cursor`) |
| `PATCH` | `/api/v1/admin/content/categories` | Bulk soft delete/restore |
| `DELETE` | `/api/v1/admin/content/categories` | Permanent bulk delete |
| `POST` | `/api/v1/admin/content/categories/check` | Slug uniqueness |
| `PUT` | `/api/v1/admin/content/categories/[id]` | Update |
| `DELETE` | `/api/v1/admin/content/categories/[id]` | Soft delete |
| `GET` | `/api/v1/admin/content/categories/[id]/history` | History |
| `PUT` | `/api/v1/admin/content/categories/order` | Bulk `pid`/`sort` update |

**Create payload**:

```json
{
  "title": { "vi": "Tin tức", "en": "News" },
  "slug": { "vi": "tin-tuc", "en": "news" },
  "description": { "vi": "Danh mục tin tức" },
  "pid": null,
  "type": "news",
  "thumbnail": null,
  "attributes": [],
  "tags": [],
  "seo": { "title": { "vi": "Tin tức" } },
  "sort": 1
}
```

---

## 5. Admin API — Attributes (`/api/v1/admin/attributes*`)

Shared module for both `content` and `item` types (type passed in query/body).

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/admin/attributes` | Paged list |
| `POST` | `/api/v1/admin/attributes` | Create (`createAttributeSchema`) |
| `POST` | `/api/v1/admin/attributes/list` | Filtered query (`type`, `q`, `limit`, `cursor`, `fields`) |
| `PUT` | `/api/v1/admin/attributes/[id]` | Update |
| `DELETE` | `/api/v1/admin/attributes/[id]` | Soft delete |
| `GET` | `/api/v1/admin/attributes/[id]/history` | History |
| `PATCH` | `/api/v1/admin/attributes` | Bulk soft delete/restore |
| `DELETE` | `/api/v1/admin/attributes` | Permanent bulk delete |
| `PUT` | `/api/v1/admin/attributes/sort` | Reorder |
| `POST` | `/api/v1/admin/attributes/check` | Title uniqueness per type |

---

## 6. Admin API — Keywords (`/api/v1/admin/keywords*`)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/admin/keywords` | Paged list |
| `POST` | `/api/v1/admin/keywords` | Create (`createKeywordSchema`) |
| `POST` | `/api/v1/admin/keywords/list` | Filtered query (`type`, `scope`, `q`, `isDeleted`, `sort`, `limit`, `cursor`) |
| `PUT` | `/api/v1/admin/keywords/[id]` | Update |
| `DELETE` | `/api/v1/admin/keywords/[id]` | Soft delete |
| `GET` | `/api/v1/admin/keywords/[id]/history` | History |
| `PATCH` | `/api/v1/admin/keywords` | Bulk soft delete/restore |
| `DELETE` | `/api/v1/admin/keywords` | Permanent bulk delete |

**Keyword create payload**:

```json
{
  "title": "tag name",
  "slug": "tag-name",
  "type": "tag",
  "scope": "content",
  "description": "optional",
  "color": "#3B82F6"
}
```

---

## 7. Public content rendering

### 7.1 Resolve endpoint

```
GET /api/v1/public/resolve/[...slug]
```

Resolves a URL path to content, item, or category. Checks in order: **Content** → **Item** → **ContentCategory** → **ItemCategory** → **Redirect**. Returns `{ type, subtype, data }` or 404. No auth required.

- Only `status: 'published'`, `isDeleted: false` documents are returned.
- Content `subtype` = `content.type` (`post`, `page`, etc.).
- Category `subtype` = `content` or `item`.

### 7.2 Client-side routes

Admin detail views (used for preview):
- `/content/posts/[id]` → `app/pages/content/posts/[id]/index.vue`
- `/content/pages/[id]` → `app/pages/content/pages/[id]/index.vue`

Customer-facing URLs are **not** rendered by dedicated Nuxt pages in this codebase; they are resolved via the public `/api/v1/public/resolve/[...slug]` endpoint and rendered by the front-end application consuming this API (or a separate Nuxt site). The admin detail pages above are **admin-only previews**.

---

## 8. Editor stack

| Content type | Editor | Location |
|--------------|--------|----------|
| Posts (`format: standard|dynamic`) | **TipTap** (`@tiptap/vue-3`) with extensions: `TextAlign`, `Table`, `Youtube`, `Link`, `Emoji`, custom `MediaGallery`, `EditorImage` | `app/components/editor/tiptap/index.vue` |
| Pages | **TipTap** (same component, reused) | `app/components/content/FormBase.vue` → uses `LazyUEditor` |
| Categories | Simple textarea / localized inputs (no rich text) | `app/components/content/categories/FormBase.vue` |

**TipTap features verified in code:**
- Block types: headings H1–H4, bullet/ordered lists, blockquote, code block, table (resizable), horizontal rule
- Inline marks: bold, italic, underline, strikethrough, code, link
- Media: image upload (Cloudinary via `EditorImage`), media gallery (`MediaGallery`), YouTube embed
- Fullscreen mode, drag-handle reordering, slash-command suggestion menu, mention menu (static list), emoji picker (GitHub set)
- Bubble toolbar on selection (image/media actions, text alignment)
- HTML output stored in `Content.content` localized field

**TinyMCE** exists at `app/components/editor/Tinymce.vue` but **is not used** by any content form (no import found in post/page/category forms).

---

## 9. Draft / Publish flow

| Status value | Meaning | Transition |
|--------------|---------|------------|
| `draft` | Default on create; not visible on public site | → `published` (sets `publishedAt = Date.now()`) |
| `published` | Live on public site (`/api/v1/public/resolve`) | → `archived` or `scheduled` |
| `scheduled` | Future publish; `scheduledAt` set | → `published` (requires external cron/job — **no scheduler in code**) |
| `archived` | Hidden from public but retained | → `draft` or `published` |

**Verified in `contentService.updateContent` (line 88-90):** when `status` changes to `published` and `publishedAt` is empty, it is auto-set to `Date.now()`. No automatic `scheduledAt` → `published` transition exists.

---

## 10. Entity relationships

```
Content (post/page)
  ├── belongs to → ContentCategory[] (categories array of ObjectIds)
  ├── has many → tags (Keyword, scope:content, type:tag) via keywordService.syncTags
  ├── has many → SEO keywords (Keyword, scope:content, type:keyword) via keywordService.syncKeywords
  ├── has many → attributes (embedded {g,k,v})
  ├── has one → author (User snapshot)
  ├── has one → parent (Content, for pages only)
  └── has many → children (Content where parent = this._id)

ContentCategory
  ├── has one → parent (pid → ContentCategory)
  ├── has many → children (pid = this._id)
  ├── materialized ancestors[] for fast tree queries
  └── itemsCount (virtual, computed in UI via aggregation)
```

---

## 11. Media / Cloudinary in editor

- **TipTap image upload** → `EditorImageUploadNode.vue` → uploads to Cloudinary via `/api/v1/admin/media/cloudinary/signature` (signature) and direct Cloudinary upload.
- **Media gallery** → `EditorMediaGalleryNode.vue` → multiple images with captions/links.
- **Video/Audio/Iframe** → stored in `Content.media[]` array (type: `video`|`audio`|`iframe`|`embed`), rendered by `MediaPlayer.vue`.
- **Thumbnail** → single file upload in form sidebar (`FormSidebar.vue`), stored in `Content.thumbnail` (supports both string URL and Cloudinary file object).

---

## 12. SEO fields (actual)

| Field | Location | Notes |
|-------|----------|-------|
| `seo.title{vi,en}` | Content, Page, Category | Fallback to `title` if empty |
| `seo.description{vi,en}` | Content, Page, Category | Fallback to `excerpt` |
| `seo.keywords[]` | Content, Page, Category | Synced to `Keywords` collection (`type: keyword`, `scope: content`) |
| `seo.image` | Content, Page, Category | Open Graph image |
| `seo.ogType` | Content, Page, Category | Default `article` (post) / `website` (page) |
| `seo.robots` | Content, Page, Category | Default `index, follow` |

---

## 13. Import / Export / Bulk

| Operation | Endpoint | Notes |
|-----------|----------|-------|
| Export posts CSV/JSON | `useAdminPost.exportData()` → `POST /api/v1/admin/content/posts/list` (limit 5000) | Client-side CSV/JSON generation |
| Export pages CSV/JSON | `useAdminPage.exportData()` → `POST /api/v1/admin/content/pages/list` | Same |
| Export categories CSV/JSON | `useAdminContentCategory.exportData()` → `POST /api/v1/admin/content/categories/list` | Same |
| Bulk import | `GET|POST /api/v1/admin/system/import` | Targets: `posts`, `pages`, `post_categories` (see `server/utils/seed.database.ts`) |
| Bulk status change | `PATCH /api/v1/admin/content/posts` + `{ ids, isDeleted }` | Soft delete/restore |
| Bulk permanent delete | `DELETE /api/v1/admin/content/posts` + `{ ids }` | Hard delete |

**No dedicated bulk status update** (e.g. bulk publish) — only soft delete/restore via PATCH.

---

## 14. Typical create-post flow (verified steps)

1. **User navigates** to `/content/posts/create` → `app/pages/content/posts/create.vue`
2. **Form loads** `LazyContentPosts` (`app/components/content/Posts.vue`) with `getInitialFormData()` defaults (localized empty fields, `status: draft`, `format: standard`)
3. **User fills** title (required localized), slug (auto-generated from title if empty), excerpt, content (TipTap HTML), selects category, tags, format, SEO, display flags
4. **User clicks** "Create" → `savePost()` → `preparePayload()` sanitizes format-specific fields (gallery, media, quote, linkUrl) and images for storage mode
5. **POST** `/api/v1/admin/content/posts` with validated payload (`createPostSchema`)
6. **Server** `contentService.createContent('post', data, user, ip)`:
   - Syncs tags/keywords via `keywordService`
   - Syncs attributes via `attributeService`
   - Sets author snapshot from current user
   - If `status === 'published'` and no `publishedAt` → sets `publishedAt = Date.now()`
   - Creates `Content` document (pre-save hook generates slug/fullPath/searchString)
   - Logs history
7. **Response** returns created item; store prepends to list; toast success; navigate to list.

---

## 15. i18n handling

- All user-facing strings use `useI18n()` → `$t('key')` with locale files `i18n/locales/{en,vi}.json`
- Localized fields are objects: `{ vi: "...", en: "..." }`
- `useContentLocale()` provides `initLocalizedField()` (returns `{ vi: '', en: '' }`), `initLocalizedArrayField()`, `getLocalizedValue(obj)` (returns value for current locale or fallback)
- Admin UI language switcher: `LazySharedLanguageSelector` component
- URL `fullPath` is per-locale; `configService.get('url_mode')` (`category`|`flat`) controls whether category path is prefixed

---

## 16. Verified absences (common expectations NOT in code)

| Missing feature | Evidence |
|-----------------|----------|
| Automatic scheduled publishing (cron) | `scheduledAt` stored but no job reads it; `contentService.queryPosts` only filters `publishedAt <= now` |
| Post revisions / version history | Only `history` (field-level changes), no full document versions |
| Content blocks / page builder | TipTap only; no block-based layout system |
| Multi-site / multi-tenant content isolation | `tenantId` field exists but all queries hardcode `'default'` |
| Content translation workflow (side-by-side) | Localized fields edited in same form; no translation status tracking |
| Content scheduling UI (date picker for `scheduledAt`) | Field exists in schema but no date picker in `Posts.vue` form — only manual timestamp entry |
| Comments / reviews on content | `comments`, `ratingCount`, `ratingAverage` counters exist but no comment collection or API |
| Related posts auto-suggestion | None; only manual tags/categories |
| Content REST API for headless consumption (beyond `/public/resolve`) | Only `/api/v1/public/resolve/[...slug]` exists; no `/api/v1/public/posts` list endpoint |
| Image focal point / crop tool | Cloudinary upload only; no client-side crop |
| Content locking / concurrent edit protection | None |
| Webhooks on publish | None |

---

## 17. Cross-links

- [../API_REFERENCE.md](../API_REFERENCE.md) — Full endpoint list (sections 2.6–2.8, 2.23)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — Service layer boundaries
- [SYSTEM_MODULE.md](SYSTEM_MODULE.md) — Auth/RBAC protecting these endpoints
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) — Orders, customers, POS
- [CATALOG_MODULE.md](CATALOG_MODULE.md) — Items, product categories, shared attributes/keywords
- [../QUICK_REFERENCE.md](../QUICK_REFERENCE.md) — Endpoint cheat sheet
- [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md) — Session & permission model