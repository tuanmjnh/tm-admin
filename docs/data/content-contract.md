# TM-Admin Content & Multi-Language Data Contract

## Dynamic Multi-Language Pattern

Translatable text fields (`title`, `slug`, `body`, `name`, `description`, `companyName`, `about`) use a scalable key-value map (`Record<string, string>` in TypeScript, `Map<String, String>` in Mongoose):

```json
{
  "title": {
    "vi": "Chương trình ưu đãi mùa cuối năm",
    "en": "Year-end promotional program",
    "ja": "年末プロモーション"
  }
}
```

### Indexing & Uniqueness
To keep per-locale slug lookups fast and unique without schema migrations when adding new languages, localized models maintain a derived `slugIndex` array:

```json
{
  "slugIndex": [
    { "locale": "vi", "value": "chuong-trinh-uu-dai" },
    { "locale": "en", "value": "year-end-promotion" }
  ]
}
```

With a sparse compound unique index on `{ "slugIndex.locale": 1, "slugIndex.value": 1 }`.

## Rich-Text Storage (`editorPreference` Metadata)
- HTML stored in localized fields (`body[locale]` or `description[locale]`) is sanitized server-side via an allowlist (`lib/sanitizeHtml.ts`) before persistence.
- `editorPreference: 'tiptap' | 'tinymce'` preserves the legacy editor-preference metadata per document. In the current `tm-admin` codebase, [`components/tm-ui/RichTextEditor.tsx`](../../components/tm-ui/RichTextEditor.tsx) renders a custom `contentEditable` + `execCommand` editor (neither TipTap nor TinyMCE packages are installed yet).

## Monetary & Inventory Precision
- **Mixed money units (`R-06` in [`../audit/DATABASE_AUDIT.md`](../audit/DATABASE_AUDIT.md))**: `Product.price` is documented as integer VND minor units, whereas `Order.total`, `FinanceTransaction.amount`, and `Payroll.baseSalary` store plain numbers without a single enforced conversion layer. Copy the convention of the module you are editing until a dedicated money-standardization task runs (`UPGRADE_ROADMAP.md` §8).
- Order creation deducts stock atomically (`stock >= quantity` filter + `$inc`) with automatic rollback on partial insufficiency.
- Purchase order receipt transitions atomically (`status != 'received'`) so stock increments are idempotent.
