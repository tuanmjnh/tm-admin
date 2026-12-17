import {
  generateTenantAssets,
  normalizeTenantCode,
  parseCliArgs,
} from './lib/tenant-core.mjs';

async function main() {
  const { flags } = parseCliArgs(process.argv.slice(2));
  const tenantCode = normalizeTenantCode(flags.tenant || 'default');

  const brandOverrides = {
    ...(typeof flags.name === 'string' ? { name: flags.name } : {}),
    ...(typeof flags.short === 'string' ? { shortName: flags.short } : {}),
    ...(typeof flags.tagline === 'string' ? { tagline: flags.tagline } : {}),
    ...(typeof flags.description === 'string' || typeof flags.desc === 'string'
      ? { description: flags.description || flags.desc }
      : {}),
    ...(typeof flags.from === 'string' ? { gradientFrom: flags.from } : {}),
    ...(typeof flags.to === 'string' ? { gradientTo: flags.to, primaryColor: flags.to } : {}),
    ...(typeof flags.accent === 'string' ? { accentColor: flags.accent } : {}),
    ...(typeof flags.bg === 'string' ? { backgroundColor: flags.bg, themeColor: flags.bg } : {}),
    ...(typeof flags.monogram === 'string'
      ? { monogram: String(flags.monogram).toUpperCase().slice(0, 3) }
      : {}),
  };

  const result = await generateTenantAssets({
    rootDir: process.cwd(),
    tenantCode,
    brandOverrides,
    logoPath: typeof flags.logo === 'string' ? flags.logo : null,
    force: Boolean(flags.force),
    cleanSource: Boolean(flags['clean-source']),
    writeBrandJson: Object.keys(brandOverrides).length > 0 || Boolean(flags.force),
  });

  for (const w of result.warnings) {
    console.warn(`⚠ ${w}`);
  }

  console.log(
    `[brand:icons] Tenant "${result.tenantCode}" | source=${result.sourceLogo} (${result.sourceKind}) | generated=${result.generatedFiles.length}, skipped=${result.skippedFiles.length}`
  );
}

main().catch((err) => {
  console.error('[brand:icons] Failed:', err?.message || err);
  process.exit(1);
});
