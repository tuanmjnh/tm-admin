import fs from 'node:fs';
import path from 'node:path';
import {
  buildTenantProcessEnv,
  generateTenantAssets,
  inspectTenantAssets,
  isValidTenantCode,
  listTenantCodes,
  normalizeTenantCode,
  parseCliArgs,
  resolveTenantBrandConfig,
  resolveTenantDirName,
} from './lib/tenant-core.mjs';

const ROOT_DIR = process.cwd();

function printHelp() {
  console.log(`
TM-Admin Multi-Tenant CLI (node scripts/tenant-tools.mjs <command>)

Lệnh hỗ trợ:
  list                                 Liệt kê toàn bộ tenant trong public/tenants/ và trạng thái logo/icon
  new <tenant-id> [options]            Khởi tạo tenant mới (brand.json, bộ icon/favicon, .env.<tenant-id>)
  assets <tenant-id> [options]         Tạo/cập nhật icon PWA & favicon cho 1 tenant (ưu tiên logo.svg -> logo.png)
  assets:all [--force]                 Tạo/cập nhật icon & favicon cho toàn bộ tenant
  prepare [tenant-id] [--force]        Kiểm tra & bổ sung asset còn thiếu trước khi dev/build

Tùy chọn phổ biến:
  --logo <path>        Đường dẫn logo nguồn (.svg, .png, .webp, .jpg). Tự động bật --force
  --clean-source       Xóa logo.* cũ trong thư mục tenant khi nhập --logo mới
  --force              Ghi đè toàn bộ icon/favicon (kể cả khi file đã tồn tại)
  --force-env          Ghi đè file .env.<tenant-id> khi chạy tenant:new
  --name <str>         Tên hiển thị thương hiệu
  --short <str>        Tên ngắn PWA (<= 12 ký tự khuyến nghị)
  --tagline <str>      Khẩu hiệu hiển thị ở tiêu đề/đăng nhập
  --desc <str>         Mô tả SEO/PWA
  --color <hex>        Màu chủ đạo (primaryColor & gradientTo)
  --accent <hex>       Màu nhấn (accentColor)
  --from <hex>         Màu nền gradient đầu (gradientFrom)
  --bg <hex>           Màu nền (backgroundColor & themeColor)
  --monogram <str>     Chữ viết tắt 1-3 ký tự (vd: ST)
`);
}

function extractBrandOverrides(flags) {
  const primaryHex =
    typeof flags.to === 'string'
      ? flags.to
      : typeof flags.color === 'string'
        ? flags.color
        : typeof flags.primary === 'string'
          ? flags.primary
          : undefined;

  return {
    ...(typeof flags.name === 'string' ? { name: flags.name } : {}),
    ...(typeof flags.short === 'string' ? { shortName: flags.short } : {}),
    ...(typeof flags.tagline === 'string' ? { tagline: flags.tagline } : {}),
    ...(typeof flags.description === 'string' || typeof flags.desc === 'string'
      ? { description: flags.description || flags.desc }
      : {}),
    ...(primaryHex ? { primaryColor: primaryHex, gradientTo: primaryHex } : {}),
    ...(typeof flags.from === 'string' ? { gradientFrom: flags.from } : {}),
    ...(typeof flags.accent === 'string' ? { accentColor: flags.accent } : {}),
    ...(typeof flags.bg === 'string'
      ? { backgroundColor: flags.bg, themeColor: flags.bg }
      : {}),
    ...(typeof flags.monogram === 'string'
      ? { monogram: String(flags.monogram).toUpperCase().slice(0, 3) }
      : {}),
  };
}

function formatLogoSourceLabel(info) {
  if (!info.sourceLogo) return 'none';
  if (info.sourceLogo.origin === 'default-fallback') {
    return `fallback: default/${info.sourceLogo.filename}`;
  }
  const hasBoth = info.hasOwnLogoSvg && info.hasOwnLogoPng;
  return hasBoth
    ? `${info.sourceLogo.filename} (ưu tiên trên logo.png)`
    : info.sourceLogo.filename;
}

function cmdList() {
  const codes = listTenantCodes(ROOT_DIR);
  console.log(`\nTìm thấy ${codes.length} tenant trong public/tenants/:\n`);

  const rows = codes.map((code) => inspectTenantAssets(ROOT_DIR, code));
  const codeW = Math.max(10, ...rows.map((r) => r.tenantCode.length)) + 2;
  const nameW = Math.max(16, ...rows.map((r) => String(r.brand.name || '').length)) + 2;
  const logoW = Math.max(20, ...rows.map((r) => formatLogoSourceLabel(r).length)) + 2;

  const header =
    'TENANT'.padEnd(codeW) +
    'BRAND'.padEnd(nameW) +
    'LOGO NGUỒN'.padEnd(logoW) +
    'ENV'.padEnd(8) +
    'TRẠNG THÁI';
  console.log(header);
  console.log('-'.repeat(header.length + 12));

  for (const r of rows) {
    const envStatus = r.envFileExists ? 'yes' : 'no';
    const readyLabel = r.ready
      ? 'READY (9/9 assets)'
      : `Thiếu (${r.missingIcons.join(', ') || 'brand.json'})`;
    console.log(
      r.tenantCode.padEnd(codeW) +
        String(r.brand.name || '').padEnd(nameW) +
        formatLogoSourceLabel(r).padEnd(logoW) +
        envStatus.padEnd(8) +
        readyLabel
    );
  }
  console.log('');
}

async function cmdNew(positionals, flags) {
  const rawId = flags.tenant || positionals[0];
  if (!rawId || typeof rawId !== 'string') {
    throw new Error('Thiếu <tenant-id>. Ví dụ: npm run tenant:new -- acme --name "Acme Corp"');
  }
  const tenantCode = normalizeTenantCode(rawId);
  if (!isValidTenantCode(tenantCode)) {
    throw new Error(`Mã tenant không hợp lệ: "${rawId}"`);
  }

  const brandOverrides = extractBrandOverrides(flags);
  const result = await generateTenantAssets({
    rootDir: ROOT_DIR,
    tenantCode,
    brandOverrides,
    logoPath: typeof flags.logo === 'string' ? flags.logo : null,
    force: Boolean(flags.force),
    cleanSource: Boolean(flags['clean-source']),
    writeBrandJson: true,
  });

  const envFilePath = path.join(ROOT_DIR, `.env.${tenantCode}`);
  let envCreated = false;
  if (!fs.existsSync(envFilePath) || Boolean(flags['force-env'])) {
    const dbSuffix = tenantCode.replace(/-/g, '_');
    const envTemplate = `# Cấu hình môi trường riêng cho tenant "${tenantCode}"
# Không commit file .env.* chứa mật khẩu/secret lên Git.

TM_TENANT_CODE=${tenantCode}
TENANT_ID=${tenantCode}
MONGODB_DB_NAME=tm_admin_${dbSuffix}

# MONGODB_URI=mongodb://127.0.0.1:27017
# AUTH_SESSION_SECRET=replace-with-at-least-32-character-random-secret
# APP_URL=https://admin.${tenantCode}.example.com
# APP_ORIGIN=https://admin.${tenantCode}.example.com
`;
    fs.writeFileSync(envFilePath, envTemplate, 'utf8');
    envCreated = true;
  }

  for (const w of result.warnings) {
    console.warn(`⚠ ${w}`);
  }

  console.log(`✓ Đã khởi tạo tenant "${tenantCode}" tại public/tenants/${tenantCode}/`);
  console.log(`  - Brand: ${result.brand.name} (${result.brand.shortName})`);
  console.log(`  - Logo nguồn: ${result.sourceLogo} (${result.sourceKind}, sharp=${result.usedSharp})`);
  console.log(`  - Files tạo mới: ${result.generatedFiles.join(', ') || 'không có'}`);
  console.log(
    `  - Env template: ${envCreated ? `.env.${tenantCode} (mới tạo)` : `.env.${tenantCode} (giữ nguyên file hiện có)`}`
  );
  console.log(`\nBước tiếp theo:`);
  console.log(`  npm run dev:tenant -- ${tenantCode}`);
  console.log(`  npm run build:tenant -- ${tenantCode}\n`);
}

async function cmdAssets(positionals, flags) {
  const rawId = flags.tenant || positionals[0] || process.env.TM_TENANT_CODE || process.env.TENANT_ID || 'default';
  const tenantCode = normalizeTenantCode(rawId);
  const brandOverrides = extractBrandOverrides(flags);

  const result = await generateTenantAssets({
    rootDir: ROOT_DIR,
    tenantCode,
    brandOverrides,
    logoPath: typeof flags.logo === 'string' ? flags.logo : null,
    force: Boolean(flags.force),
    cleanSource: Boolean(flags['clean-source']),
    writeBrandJson: Object.keys(brandOverrides).length > 0,
  });

  for (const w of result.warnings) {
    console.warn(`⚠ ${w}`);
  }

  console.log(
    `✓ [tenant:assets] "${result.tenantCode}" | nguồn=${result.sourceLogo} | sharp=${result.usedSharp} | tạo/cập nhật=${result.generatedFiles.length}, bỏ qua=${result.skippedFiles.length}`
  );
  if (result.generatedFiles.length > 0) {
    console.log(`  -> ${result.generatedFiles.join(', ')}`);
  }
}

async function cmdAssetsAll(flags) {
  const codes = listTenantCodes(ROOT_DIR);
  console.log(`Đang kiểm tra và tạo asset cho ${codes.length} tenant (ưu tiên logo.svg -> logo.png)...`);

  for (const code of codes) {
    const result = await generateTenantAssets({
      rootDir: ROOT_DIR,
      tenantCode: code,
      force: Boolean(flags.force),
    });
    for (const w of result.warnings) {
      console.warn(`⚠ ${w}`);
    }
    console.log(
      `  • ${code}: nguồn=${result.sourceLogo}, cập nhật=${result.generatedFiles.length}, giữ nguyên=${result.skippedFiles.length}`
    );
  }
  console.log('✓ Hoàn tất tenant:assets:all\n');
}

async function cmdPrepare(positionals, flags) {
  const explicit = typeof flags.tenant === 'string' ? flags.tenant : positionals[0];
  const resolved = resolveTenantDirName(ROOT_DIR, process.env, explicit);
  const { env, loadedFiles } = buildTenantProcessEnv(ROOT_DIR, resolved.tenantCode, process.env);
  const brand = resolveTenantBrandConfig(ROOT_DIR, resolved.tenantCode, env);

  const result = await generateTenantAssets({
    rootDir: ROOT_DIR,
    tenantCode: resolved.tenantCode,
    force: Boolean(flags.force),
    env,
  });

  for (const w of result.warnings) {
    console.warn(`⚠ ${w}`);
  }

  console.log(
    `✓ [tenant:prepare] active="${result.tenantCode}" (requested="${resolved.requestedCode}", fallback=${resolved.isFallback})`
  );
  console.log(`  - Brand: ${brand.name} (${brand.shortName})`);
  console.log(`  - Logo nguồn: ${result.sourceLogo} (${result.sourceKind})`);
  console.log(`  - Env files: ${loadedFiles.join(' -> ') || 'none'}`);
  if (result.generatedFiles.length > 0) {
    console.log(`  - Asset bổ sung: ${result.generatedFiles.join(', ')}`);
  }
}

async function main() {
  const [, , command = 'list', ...rest] = process.argv;
  const { flags, positionals } = parseCliArgs(rest);

  if (flags.help || command === 'help' || command === '--help') {
    printHelp();
    return;
  }

  switch (command) {
    case 'list':
      cmdList();
      break;
    case 'new':
      await cmdNew(positionals, flags);
      break;
    case 'assets':
      await cmdAssets(positionals, flags);
      break;
    case 'assets:all':
      await cmdAssetsAll(flags);
      break;
    case 'prepare':
      await cmdPrepare(positionals, flags);
      break;
    default:
      console.error(`Lệnh không hợp lệ: "${command}"`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error('[tenant-tools] Lỗi:', err?.message || err);
  process.exit(1);
});
