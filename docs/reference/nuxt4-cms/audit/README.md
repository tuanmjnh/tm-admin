# Audit set relocated

The baseline audit for `nuxt4-cms` (`fabe4aa`) lives with the rest of the audit
set in the `tm-admin` repository. Inside this snapshot the set is one level up:

- [`../../../audit/MASTER.md`](../../../audit/MASTER.md) — entry point and document map
- [`../../../audit/NUXT_STATE_AUDIT.md`](../../../audit/NUXT_STATE_AUDIT.md) — this repository: metrics, API/model inventory, auth model, findings `N-01`…`N-10`
- [`../../../audit/TM_ADMIN_STATE_AUDIT.md`](../../../audit/TM_ADMIN_STATE_AUDIT.md) — the Next.js repository, for comparison
- [`../../../audit/DIRECTION_COMPARISON.md`](../../../audit/DIRECTION_COMPARISON.md) — Nuxt-first vs Next-first with measured evidence
- [`../../../audit/OWNER_DECISIONS.md`](../../../audit/OWNER_DECISIONS.md) — open decisions, including `D0` on which repository is TM-Admin

The previous copies in `nuxt4-cms/docs/audit/` were removed on 2026-12-05 to keep
one authoritative set (Entry 003 in
[`../../../audit/AUDIT_EXECUTION_LOG.md`](../../../audit/AUDIT_EXECUTION_LOG.md)).
Their content is unchanged apart from translation and retitling, and is still
recoverable from git history at commit `5eef32e`.
