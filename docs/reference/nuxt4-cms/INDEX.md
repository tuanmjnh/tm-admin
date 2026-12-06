# Documentation Index

> Last verified against code: 2026-10-19

Quick navigation to all documentation in this project.

---

## 📚 Core Documentation

| Document | Purpose |
|----------|---------|
| [README.md](PROJECT_README.md) | Project overview, quick start, scripts, structure |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture, layers, data flows, tech stack |
| [ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md](ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md) | Target architecture for modular TM-Admin and TM-Site API integration |
| [API_REFERENCE.md](API_REFERENCE.md) | Complete API endpoint reference (all 363 routes) |
| [QUICK_REFERENCE.md](QUICK_REFERENCE.md) | Cheatsheet: enums, patterns, commands |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Environment variables, defaults, security notes |
| [AUTH_SESSIONS.md](AUTH_SESSIONS.md) | Auth, tokens, sessions, RBAC |
| [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md) | Google / Cloudinary connect |
| [NOTIFICATIONS.md](NOTIFICATIONS.md) | In-app + Web Push + Firebase |
| [PWA.md](PWA.md) | PWA & service worker |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Vercel & Docker deployment |

---

## 🔍 Audit

| Document | Purpose |
|----------|---------|
| [audit/README.md](audit/README.md) | Pointer to the single audit set, kept in `docs/audit/` in the `tm-admin` repository |
| [MASTER.md](../../audit/MASTER.md) | Audit entrypoint, document map, program status |
| [NUXT_STATE_AUDIT.md](../../audit/NUXT_STATE_AUDIT.md) | This repository: measured metrics, API/model inventory, auth model, findings `N-01`…`N-10` |
| [DIRECTION_COMPARISON.md](../../audit/DIRECTION_COMPARISON.md) | Nuxt-first vs Next-first, evidence and recommendation |
| [OWNER_DECISIONS.md](../../audit/OWNER_DECISIONS.md) | Decisions `D0`…`D7`, including `D0 = B` (`tm-admin` is TM-Admin; this repository is a read-only reference) |
| [AUDIT_EXECUTION_LOG.md](../../audit/AUDIT_EXECUTION_LOG.md) | Every audit command, exit code and deliberate omission |

---

## 📦 Modules

| Document | Area |
|----------|------|
| [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md) | Users, roles, routes, config, menus, notifications, import |
| [modules/CATALOG_MODULE.md](modules/CATALOG_MODULE.md) | Products, categories, attributes, pricing |
| [modules/CONTENT_MODULE.md](modules/CONTENT_MODULE.md) | Posts, pages, categories, attributes, keywords |
| [modules/COMMERCE_MODULE.md](modules/COMMERCE_MODULE.md) | Customers, segments, orders, POS |
| [modules/QUOTATION_MODULE.md](modules/QUOTATION_MODULE.md) | Quotations, price negotiation, quote-to-order convert |
| [modules/SHIPPING_MODULE.md](modules/SHIPPING_MODULE.md) | Shipping carriers, adapters, rates, shipments & tracking |
| [modules/POS_GUIDE.md](modules/POS_GUIDE.md) | Point of sale quick reference |
| [modules/INVENTORY_MODULE.md](modules/INVENTORY_MODULE.md) | Stock, warehouses, transfers |
| [modules/INBOUND_WORKFLOW.md](modules/INBOUND_WORKFLOW.md) | Suppliers, purchase orders, goods receipt |
| [modules/ORDER_WORKFLOW.md](modules/ORDER_WORKFLOW.md) | Order lifecycle |
| [modules/FINANCE_MODULE.md](modules/FINANCE_MODULE.md) | Transactions, payments, debts, reports |
| [modules/HR_MODULE.md](modules/HR_MODULE.md) | Staff, attendance, payroll |

---

## 🔗 Cross-References by Feature

**Authentication & Access**
- [AUTH_SESSIONS.md](AUTH_SESSIONS.md) → [API_REFERENCE.md](API_REFERENCE.md) → [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

**Products & Content**
- [modules/CATALOG_MODULE.md](modules/CATALOG_MODULE.md) → [modules/CONTENT_MODULE.md](modules/CONTENT_MODULE.md) → [API_REFERENCE.md](API_REFERENCE.md)

**Orders & Inventory**
- [modules/COMMERCE_MODULE.md](modules/COMMERCE_MODULE.md) → [modules/QUOTATION_MODULE.md](modules/QUOTATION_MODULE.md) → [modules/SHIPPING_MODULE.md](modules/SHIPPING_MODULE.md) → [modules/ORDER_WORKFLOW.md](modules/ORDER_WORKFLOW.md) → [modules/INVENTORY_MODULE.md](modules/INVENTORY_MODULE.md) → [modules/POS_GUIDE.md](modules/POS_GUIDE.md)

**Purchasing & Finance**
- [modules/INBOUND_WORKFLOW.md](modules/INBOUND_WORKFLOW.md) → [modules/FINANCE_MODULE.md](modules/FINANCE_MODULE.md)

**HR & System**
- [modules/HR_MODULE.md](modules/HR_MODULE.md) → [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

---

## 🎯 Getting Started

| Role | Path |
|------|------|
| **New Developer** | [README.md](PROJECT_README.md) → [ARCHITECTURE.md](ARCHITECTURE.md) → [AUTH_SESSIONS.md](AUTH_SESSIONS.md) → relevant module doc |
| **Frontend Dev** | [README.md](PROJECT_README.md) → [API_REFERENCE.md](API_REFERENCE.md) → [QUICK_REFERENCE.md](QUICK_REFERENCE.md) |
| **DevOps / Deploy** | [DEPLOYMENT.md](DEPLOYMENT.md) → [ENVIRONMENT.md](ENVIRONMENT.md) |
| **API Consumer** | [API_REFERENCE.md](API_REFERENCE.md) → [AUTH_SESSIONS.md](AUTH_SESSIONS.md) |

---

## 📝 Documentation Standards

- **Format**: Markdown, English
- **Accuracy**: Every file starts with `> Last verified against code: 2026-09-27` — only verified facts, no fabricated features
- **Links**: Relative paths, lowercase, `.md` extension
- **Structure**: H1 title → verification stamp → TOC (if >3 sections) → sections with H2/H3

---

## 🔄 Maintaining Documentation

1. **Code changes** → update corresponding doc(s)
2. **New feature** → add section or new file, link from INDEX.md
3. **Verify** → `grep` claims against code before committing
4. **Commit** → message prefix `docs: update [topic]`

---

## 📞 Support

For questions about:
- **Setup** → [README.md](PROJECT_README.md), [ENVIRONMENT.md](ENVIRONMENT.md)
- **Features** → relevant module doc above
- **API** → [API_REFERENCE.md](API_REFERENCE.md)
- **Auth / RBAC** → [AUTH_SESSIONS.md](AUTH_SESSIONS.md)
- **Architecture** → [ARCHITECTURE.md](ARCHITECTURE.md)
- **Deploy** → [DEPLOYMENT.md](DEPLOYMENT.md)