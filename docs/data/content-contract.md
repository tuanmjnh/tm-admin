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

## Dual Rich-Text Editor Storage
- Both **TipTap** and **TinyMCE** read and write sanitized HTML stored in the same localized field (`body[locale]` or `description[locale]`).
- `editorPreference: 'tiptap' | 'tinymce'` stores the editor last used per document so editors can switch anytime without losing formatting.
- All rich HTML is sanitized server-side via strict allowlist before persistence.

## Monetary & Inventory Precision
- All currency fields (`price`, `compareAtPrice`, `subtotal`, `discount`, `total`, `unitCost`, `amount`, `baseSalary`, `allowance`, `debtBalance`) are stored as **integers (VND)**.
- Order creation deducts stock atomically (`stock >= quantity` filter + `$inc`) with automatic rollback on partial insufficiency.
- Purchase order receipt transitions atomically (`status != 'received'`) so stock increments are idempotent.
