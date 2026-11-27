# Company & Brand vs. System Config Contract (TM-Admin → TM-Site)

Version: `v1`  
Status: Stable Handover Contract

## 1. Domain Separation Principle

TM-Admin strictly separates business identity (`Company`) from application/storefront runtime preferences (`SystemConfig`):

- **`companies` collection (`key: 'primary'`)**: Legal name, localized `companyName`, `brandName`, tax code, public email, phone, address, and localized `about` biography.
- **`system_configs` collection (`key: 'primary'`)**: Editor defaults (`defaultEditor`, `allowEditorSwitch`), storefront visibility flag (`publishToWebsite`), SEO title template (`seoTitleTemplate`, `siteShortName`), **Localization** (`fallbackLocale`, `autoDetectLocale`, `urlStrategy`, `country`, `measurementUnit`), **Date & Time** (`timezone`, `dateFormat`, `timeFormat`, `firstDayOfWeek`, `numberFormat`), and **Finance & Multi-Currency** (`baseCurrency`, `currencyPosition`, `currencySpace`, `decimalPlaces`, `taxEnabled`, `taxRate`, `taxInclusive`, `orderPrefix`, `financePrefix`, `currencies[]`).

## 2. Public Consumption Pattern

TM-Site must read resolved public company and storefront configuration exclusively via:

```http
GET /api/v1/public/bootstrap?locale=vi
```

Private or operational fields (tax IDs, internal document prefixes, admin editor preferences, inactive currencies) are stripped server-side before returning the public DTO.

## 3. Static Tenant Assets Rule

TM-Admin stores media metadata and public URLs in the `media_assets` collection. Tenant static assets deployed with TM-Site (logos, favicons, OG banners) remain decoupled from TM-Admin's filesystem so TM-Admin can run independently without TM-Site installed.
