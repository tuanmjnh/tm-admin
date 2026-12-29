# Privacy Policy

**Effective Date:** 2026-12-28  
**Version:** 2.0  
**Brand:** {{BRAND_NAME}}  
**Legal Entity:** {{COMPANY_NAME}}

## 1. Overview & Scope

**{{BRAND_NAME}}** (operated by **{{COMPANY_NAME}}**, referred to as "we", "our", or "the Platform") is committed to respecting and protecting the privacy and personal data of our customers, partners, suppliers, and workspace users.

This Privacy Policy applies across all services in the {{BRAND_NAME}} ecosystem, including:
- The internal Admin Workspace;
- The Customer Portal and Supplier Portal;
- Public storefront pages, content services, and associated APIs.

We collect and process personal data fairly, transparently, for specified purposes, and using industry-standard safeguards consistent with applicable Vietnamese data protection laws (including **Decree 13/2023/ND-CP** on Personal Data Protection) as well as international privacy and Google OAuth 2.0 standards.

## 2. Information We Collect

### 2.1 Account & Authentication Information
- **Profile Data:** Full name, email address, phone number, job title, assigned role (`root`, `admin`, `staff`, `customer`, or `supplier`), and linked customer/supplier entity code.
- **Google Sign-In (OAuth 2.0 / OIDC):** When you sign in with Google, we request only the minimal scopes required (`openid`, `email`, `profile`) to verify your identity and match it to an authorized account.
- **Local Credentials:** Passwords are never stored in plaintext; all local passwords are hashed using salted `scrypt` and verified with constant-time comparison.

### 2.2 Transaction, Commerce & Operational Data
- Orders, quotations, carts, purchase history, payment records, and electronic VAT invoice details (company name, tax ID, billing address).
- Fulfillment and installation details: recipient name, phone number, delivery address, and partial-shipment schedules handled by carriers or in-house fleets.
- B2B procurement and payable/receivable reconciliation records for suppliers and partners.
- Inquiries, support requests, warranty/return claims, and attachments you voluntarily submit.

### 2.3 Preferences & On-Device AI Processing
- Interface preferences (language `vi`/`en`, light/dark theme, accent color, navigation layout, list display mode) are stored locally in your browser (`localStorage`).
- When **Chrome Built-in AI** is enabled, summarization, translation, and drafting run directly on your device without sending content to external servers.

### 2.4 Technical & Security Logs
- Request correlation IDs (`X-Request-Id`), IP rate-limiting metadata, and basic device/browser telemetry needed for reliability and abuse prevention.
- Audit logs (`AuditLog`) recording sensitive workspace actions (sign-ins, permission changes, data edits, exports, integration updates) for security monitoring and accountability.

## 3. Purposes & Legal Basis of Processing

We process personal data solely for lawful, specific purposes:
1. **Authentication & Access Control:** Verifying identity, maintaining secure sessions, and enforcing Role-Based Access Control (RBAC).
2. **Contract & Transaction Fulfillment:** Processing orders, quotations, VAT invoices, payments, delivery/installation dispatch, warranty service, and customer support.
3. **Workspace & CMS Operations:** Managing product catalogs, inventory movements, purchasing, accounting workflows, and multi-language publishing.
4. **Security & Legal Compliance:** Preventing unauthorized access, fraud, and system abuse, and fulfilling statutory accounting, tax, and audit obligations.
5. **Transactional Notifications:** Delivering email or Web Push notifications strictly related to accounts, orders, or security events when configured by workspace administrators.

## 4. Google API Services User Data Policy

**{{BRAND_NAME}}**'s access, use, storage, and transfer of information received from Google APIs strictly adhere to the **Google API Services User Data Policy**, including the **Limited Use** requirements:
- We use basic Google account data (`openid`, `email`, `profile`) **only** to authenticate users and display account identity within the Platform.
- We do **not** sell, rent, or trade Google user data to third parties.
- We do **not** use Google user data for targeted advertising, data brokering, credit scoring, or training AI/ML models.
- Internal personnel access is strictly limited to what is necessary to troubleshoot security/operational issues or comply with applicable law.
- OAuth tokens and integration secrets are encrypted server-side (`AES-256-GCM`) and are never exposed in client-side bundles.

## 5. Cookies & Local Storage

We use only essential browser storage technologies:
- **Session Cookies (`HttpOnly`, `SameSite`, `Secure` over HTTPS):** Maintain authenticated sessions securely and protect against CSRF attacks.
- **Browser Storage (`localStorage`):** Persist UI preferences such as locale, theme mode, and sidebar state.
- We do **not** deploy third-party advertising or cross-site tracking cookies. You may block or clear cookies via browser settings, though disabling essential session cookies may prevent sign-in.

## 6. Data Sharing & Subprocessors

We do not sell personal data. We share information only where necessary and lawful with:
- **Authorized Infrastructure Providers:** Database hosting (e.g., MongoDB Atlas), media storage (Cloudinary or S3-compatible storage), and transactional email (SMTP) configured by your workspace administrator under confidentiality safeguards.
- **Shipping & Payment Partners:** Carriers (e.g., GHN, GHTK, Viettel Post, or designated dispatch fleets) and payment gateways receive only the minimum details required to deliver orders and reconcile payments.
- **Cloud AI Providers (Opt-In):** When enabled by an administrator, only task-specific prompt content is transmitted over encrypted connections; passwords, secrets, and payment tokens are never automatically sent.
- **Legal Authorities:** When required by valid court order, law enforcement, or statutory obligation, or to protect the rights and safety of users and the Platform.

## 7. Data Retention & International Transfers

- **Account Records:** Retained while your account or organization workspace remains active and deleted or anonymized within a reasonable timeframe upon verified request (unless required by law).
- **Orders, Invoices & Financial Records:** Retained for statutory accounting and tax periods (typically 5 to 10 years depending on document type).
- **Security & Audit Logs (`AuditLog`):** Retained on rolling schedules for incident investigation, fraud prevention, and compliance.
- **Cross-Border Transfers:** Where cloud infrastructure operates outside Vietnam, transfers are encrypted end-to-end via TLS and handled exclusively by providers maintaining recognized security standards.

## 8. Security Safeguards

We employ layered technical and organizational controls:
- End-to-end encryption in transit via **TLS/HTTPS**.
- Encryption at rest for integration secrets and sensitive tokens via **AES-256-GCM**.
- Strict **Client/Server boundary isolation** and server-side RBAC authorization checks on every API route before reading or modifying data.
- Fail-closed session revocation (`revoked_sessions`), per-IP rate limiting, and Zod schema validation on all inputs.
- Rich HTML sanitization to prevent cross-site scripting (XSS) attacks.
- Hardened HTTP security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, frame protections).

In the event of a security incident affecting personal data, we will promptly contain the issue, remediate the vulnerability, and notify affected administrators/users and relevant authorities as required by law.

## 9. Your Privacy Rights

Subject to applicable law, you have the right to:
1. **Be Informed & Consent:** Receive clear information about how and why your data is processed.
2. **Access & Rectify:** View and request correction of inaccurate or outdated personal data.
3. **Export / Portability:** Request a copy of your personal data in a commonly used format.
4. **Erase & Withdraw Consent:** Request deletion of your account data or withdraw consent for non-essential processing (subject to statutory accounting/tax retention).
5. **Restrict or Object:** Request suspension of specific non-essential processing activities.
6. **Lodge a Complaint:** Raise concerns with us or with a competent data protection authority.

To exercise any of these rights, email **{{CONTACT_EMAIL}}**. We will verify your identity and respond within **15 business days** unless otherwise required by applicable law.

## 10. Children's Privacy

The Platform and its B2B/administration portals are intended for individuals aged 18 or older and legitimate business entities. We do not knowingly collect personal data from children under 16. If you believe data was submitted in error without parental/guardian consent, please contact us so we can promptly remove it.

## 11. Third-Party Links & Embeds

Our pages or posts may contain links or embedded media from third-party services (such as Google, YouTube, Vimeo, Spotify, social networks, or carrier tracking portals). We do not control and are not responsible for their privacy practices. Please review those services' respective policies before submitting personal information.

## 12. Updates to This Policy

We may update this Privacy Policy periodically to reflect product changes, infrastructure updates, or evolving legal requirements. Material updates will be published on this page with a revised **Effective Date** and **Version**. Continued use of the Platform after updates take effect constitutes acceptance of the revised policy.

## 13. Contact Information

For questions, feedback, or data protection requests, please contact:
- **Brand:** {{BRAND_NAME}}
- **Legal Entity:** {{COMPANY_NAME}}
- **Tax ID:** {{TAX_CODE}}
- **Address:** {{COMPANY_ADDRESS}}
- **Email:** {{CONTACT_EMAIL}}
- **Phone / Hotline:** {{CONTACT_PHONE}}
- **Website:** {{WEBSITE}}

Please also review our [Terms of Service](/terms).
