# Privacy Policy

**Effective Date:** 2026-11-27  
**Application:** {{BRAND_NAME}}

## 1. Overview

{{BRAND_NAME}} ("we", "our", or "the Platform") provides an enterprise administration, omnichannel commerce, inventory, and multi-language content management workspace. This Privacy Policy explains how we collect, use, store, and protect information when you access our web application, portals, or sign in using Google OAuth 2.0 / OIDC.

## 2. Information We Collect

### 2.1 Account & Authentication Information
- **Profile Data:** Full name, email address, assigned role (`admin`, `staff`, `customer`, or `supplier`), and linked business/partner entity code.
- **Google Sign-In (OAuth 2.0) Data:** When you authenticate with Google, we request only the minimal scopes required (`openid`, `email`, `profile`) to verify your identity and match your provisioned account.
- **Credentials:** Local passwords are never stored in plaintext; they are hashed using salted `scrypt` and verified with constant-time comparison.

### 2.2 Operational & Business Data
- Orders, purchase orders, inventory movements, invoices, inquiries, and content assets created or managed within authorized workspaces.

### 2.3 Technical & Security Logs
- Request correlation IDs (`X-Request-Id`), IP rate-limiting metadata, and audit logs (`AuditLog`) for security monitoring and compliance.

## 3. How We Use Your Information

We use collected information strictly to:
1. Authenticate users and enforce Role-Based Access Control (RBAC).
2. Operate business workflows (POS, order fulfillment, supplier procurement, customer portal, and CMS publishing).
3. Maintain system security, prevent unauthorized access, and troubleshoot service reliability.
4. Send transactional notifications (email or Web Push) when explicitly configured.

## 4. Google API Services User Data Policy

{{BRAND_NAME}}'s use and transfer to any other app of information received from Google APIs will adhere to the **Google API Services User Data Policy**, including the **Limited Use** requirements:
- We do **not** sell your Google user data to third parties.
- We do **not** use Google user data for targeted advertising, data brokering, or AI model training.
- Access to Google OAuth tokens and integration keys is restricted to encrypted server-side storage (`AES-256-GCM`) and is never exposed in browser bundles.

## 5. Data Sharing & Subprocessors

We do not share personal data with third parties except:
- Authorized infrastructure providers configured by your workspace administrator (e.g., MongoDB Atlas for database persistence, Cloudinary/S3 for media storage, or SMTP for transactional email).
- When required by applicable law or valid legal process.

## 6. Data Retention & Your Rights

- Account and operational records are retained for as long as your organization's workspace remains active or as required by accounting/audit regulations.
- You may request access, correction, export, or deletion of your personal account data by contacting your workspace administrator at **{{CONTACT_EMAIL}}**.

## 7. Security Measures

We implement industry-standard safeguards including TLS encryption in transit, AES-256-GCM encryption at rest for integration secrets, strict client/server boundary isolation, HTTP security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`), and per-IP rate limiting.

## 8. Contact Us

If you have questions about this Privacy Policy or Google OAuth data handling, please contact:
- **Organization:** {{BRAND_NAME}}
- **Email:** {{CONTACT_EMAIL}}
