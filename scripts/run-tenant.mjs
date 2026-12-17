import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  buildTenantProcessEnv,
  generateTenantAssets,
  listTenantCodes,
  normalizeTenantCode,
  parseCliArgs,
  resolveTenantDirName,
} from './lib/tenant-core.mjs';

const ROOT_DIR = process.cwd();

function printHelp() {
  console.log(`
TM-Admin Multi-Tenant Runner (node scripts/run-tenant.mjs <dev|build|start> [tenant-id])

Lệnh hỗ trợ:
  dev <tenant-id> [options]        Chuẩn bị asset + chạy Next.js dev server cho tenant
  build <tenant-id> [options]      Chuẩn bị asset + build production Next.js cho 1 tenant
  build --all [options]            Build tuần tự toàn bộ tenant vào .next-tenants/<tenant-id>
  start <tenant-id> [options]      Chạy production server cho tenant đã build

Tùy chọn:
  --all                 Build tất cả tenant trong public/tenants/
  --only <csv>          Chỉ build danh sách tenant chỉ định (vd: --only default,acme)
  --isolated            Cô lập thư mục build vào .next-tenants/<tenant-id> (tránh ghi đè .next/)
  --dist-dir <dir>      Chỉ định thư mục output Next.js tùy chọn (NEXT_DIST_DIR)
  --port <port>         Cổng chạy dev/start (mặc định 3000)
  --force-assets        Tạo lại toàn bộ icon & favicon trước khi build/dev
  --skip-prepare        Bỏ qua bước kiểm tra/tạo asset
  --dry-run             Kiểm tra cấu hình, chuẩn bị asset và in kế hoạch build (không chạy next build)
`);
}

function resolveNextBin() {
  const localNext = path.join(ROOT_DIR, 'node_modules', '.bin', 'next');
  if (fs.existsSync(localNext)) {
    return { bin: localNext, baseArgs: [] };
  }
  return { bin: process.platform === 'win32' ? 'npx.cmd' : 'npx', baseArgs: ['next'] };
}

function ensureNodeOptions(env) {
  if (!env.NODE_OPTIONS || !env.NODE_OPTIONS.includes('--max-old-space-size')) {
    return {
      ...env,
      NODE_OPTIONS: `${env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ` : ''}--max-old-space-size=4096`.trim(),
    };
  }
  return env;
}

function writeBuildMetadata(distDirRel, payload) {
  const distAbs = path.resolve(ROOT_DIR, distDirRel);
  fs.mkdirSync(distAbs, { recursive: true });
  fs.writeFileSync(
    path.join(distAbs, 'tenant-build.json'),
    JSON.stringify(payload, null, 2) + '\n',
    'utf8'
  );
}

async function prepareTenantForRun(requestedTenant, flags) {
  const resolved = resolveTenantDirName(ROOT_DIR, process.env, requestedTenant);
  const { env: mergedEnv, loadedFiles } = buildTenantProcessEnv(
    ROOT_DIR,
    resolved.tenantCode,
    process.env
  );

  let assetResult = null;
  if (!flags['skip-prepare']) {
    assetResult = await generateTenantAssets({
      rootDir: ROOT_DIR,
      tenantCode: resolved.tenantCode,
      force: Boolean(flags['force-assets']),
      env: mergedEnv,
    });
    for (const w of assetResult.warnings) {
      console.warn(`⚠ ${w}`);
    }
  }

  return {
    tenantCode: resolved.tenantCode,
    requestedCode: resolved.requestedCode,
    isFallback: resolved.isFallback,
    env: mergedEnv,
    loadedFiles,
    assetResult,
  };
}

async function runSingleBuild(tenantCode, flags, { isolatedDefault = false } = {}) {
  const startedAt = Date.now();
  const prep = await prepareTenantForRun(tenantCode, flags);

  const distDir =
    typeof flags['dist-dir'] === 'string' && flags['dist-dir'].trim()
      ? flags['dist-dir'].trim()
      : flags.isolated || isolatedDefault
        ? path.posix.join('.next-tenants', prep.tenantCode)
        : '.next';

  const childEnv = ensureNodeOptions({
    ...prep.env,
    NEXT_DIST_DIR: distDir === '.next' ? '' : distDir,
  });
  if (!childEnv.NEXT_DIST_DIR) {
    delete childEnv.NEXT_DIST_DIR;
  }

  const sourceLogo = prep.assetResult?.sourceLogo || 'skipped';
  console.log(
    `\n▶ [build:tenant] "${prep.tenantCode}" | logo=${sourceLogo} | distDir=${distDir} | env=${prep.loadedFiles.join(',') || 'process'}`
  );

  if (flags['dry-run']) {
    return {
      tenantCode: prep.tenantCode,
      ok: true,
      dryRun: true,
      distDir,
      sourceLogo,
      durationMs: Date.now() - startedAt,
    };
  }

  const { bin, baseArgs } = resolveNextBin();
  const res = spawnSync(bin, [...baseArgs, 'build'], {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: 'inherit',
  });

  const ok = res.status === 0;
  const durationMs = Date.now() - startedAt;

  if (ok) {
    writeBuildMetadata(distDir, {
      tenantCode: prep.tenantCode,
      requestedCode: prep.requestedCode,
      brandName: prep.assetResult?.brand?.name || prep.tenantCode,
      sourceLogo,
      distDir,
      builtAt: new Date().toISOString(),
      durationMs,
    });
  }

  return {
    tenantCode: prep.tenantCode,
    ok,
    exitCode: res.status ?? 1,
    distDir,
    sourceLogo,
    durationMs,
  };
}

async function cmdDev(positionals, flags) {
  const requested = typeof flags.tenant === 'string' ? flags.tenant : positionals[0];
  if (!requested && !process.env.TM_TENANT_CODE && !process.env.TENANT_ID) {
    throw new Error('Thiếu <tenant-id>. Ví dụ: npm run dev:tenant -- default');
  }

  const prep = await prepareTenantForRun(requested, flags);
  const port = String(flags.port || process.env.PORT || '3000');

  console.log(
    `\n▶ [dev:tenant] "${prep.tenantCode}" | logo=${prep.assetResult?.sourceLogo || 'skipped'} | port=${port} | env=${prep.loadedFiles.join(',') || 'process'}`
  );

  const { bin, baseArgs } = resolveNextBin();
  const childEnv = ensureNodeOptions(prep.env);
  const res = spawnSync(bin, [...baseArgs, 'dev', '--turbopack', '-p', port, '-H', '0.0.0.0'], {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: 'inherit',
  });

  process.exit(res.status ?? 0);
}

async function cmdBuild(positionals, flags) {
  const buildAll = Boolean(flags.all);
  if (buildAll) {
    let tenants = listTenantCodes(ROOT_DIR);
    if (typeof flags.only === 'string' && flags.only.trim()) {
      const allow = new Set(
        flags.only
          .split(',')
          .map((s) => normalizeTenantCode(s))
          .filter(Boolean)
      );
      tenants = tenants.filter((t) => allow.has(t));
    }

    if (tenants.length === 0) {
      throw new Error('Không có tenant nào phù hợp để build.');
    }

    console.log(
      `\n=== Bắt đầu build ${tenants.length} tenant (${tenants.join(', ')}) vào .next-tenants/<tenant> ===`
    );

    const results = [];
    for (const code of tenants) {
      const result = await runSingleBuild(code, flags, { isolatedDefault: true });
      results.push(result);
      if (!result.ok) {
        console.error(`✗ Build thất bại cho tenant "${code}" (exit=${result.exitCode})`);
      }
    }

    const summaryDir = path.resolve(ROOT_DIR, '.next-tenants');
    fs.mkdirSync(summaryDir, { recursive: true });
    fs.writeFileSync(
      path.join(summaryDir, 'build-summary.json'),
      JSON.stringify({ builtAt: new Date().toISOString(), results }, null, 2) + '\n',
      'utf8'
    );

    console.log('\n=== Tổng kết Build Đa Tenant ===');
    for (const r of results) {
      const sec = (r.durationMs / 1000).toFixed(1);
      console.log(
        `  ${r.ok ? '✓' : '✗'} ${r.tenantCode.padEnd(18)} | logo=${String(r.sourceLogo).padEnd(10)} | ${r.distDir} (${sec}s)`
      );
    }
    console.log('');

    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0) {
      process.exit(1);
    }
    return;
  }

  const requested = typeof flags.tenant === 'string' ? flags.tenant : positionals[0];
  if (!requested && !process.env.TM_TENANT_CODE && !process.env.TENANT_ID) {
    throw new Error(
      'Thiếu <tenant-id> hoặc cờ --all. Ví dụ: npm run build:tenant -- default hoặc npm run build:tenants:all'
    );
  }

  const result = await runSingleBuild(requested, flags, { isolatedDefault: false });
  if (!result.ok) {
    process.exit(result.exitCode ?? 1);
  }
  console.log(
    `\n✓ Build thành công tenant "${result.tenantCode}" trong ${(result.durationMs / 1000).toFixed(1)}s -> ${result.distDir}\n`
  );
}

async function cmdStart(positionals, flags) {
  const requested = typeof flags.tenant === 'string' ? flags.tenant : positionals[0];
  if (!requested && !process.env.TM_TENANT_CODE && !process.env.TENANT_ID) {
    throw new Error('Thiếu <tenant-id>. Ví dụ: npm run start:tenant -- default');
  }

  const resolved = resolveTenantDirName(ROOT_DIR, process.env, requested);
  const { env, loadedFiles } = buildTenantProcessEnv(ROOT_DIR, resolved.tenantCode, process.env);
  const port = String(flags.port || process.env.PORT || '3000');

  let distDir = '.next';
  if (typeof flags['dist-dir'] === 'string' && flags['dist-dir'].trim()) {
    distDir = flags['dist-dir'].trim();
  } else if (flags.isolated) {
    distDir = path.posix.join('.next-tenants', resolved.tenantCode);
  } else {
    const isolatedCandidate = path.posix.join('.next-tenants', resolved.tenantCode);
    const defaultMetaPath = path.resolve(ROOT_DIR, '.next', 'tenant-build.json');
    let defaultMatches = false;
    if (fs.existsSync(defaultMetaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(defaultMetaPath, 'utf8'));
        defaultMatches = meta?.tenantCode === resolved.tenantCode;
      } catch {
        defaultMatches = false;
      }
    }
    if (
      !defaultMatches &&
      fs.existsSync(path.resolve(ROOT_DIR, isolatedCandidate, 'BUILD_ID'))
    ) {
      distDir = isolatedCandidate;
    }
  }

  const buildIdPath = path.resolve(ROOT_DIR, distDir, 'BUILD_ID');
  if (!fs.existsSync(buildIdPath)) {
    throw new Error(
      `Chưa tìm thấy bản build tại "${distDir}". Hãy chạy: npm run build:tenant -- ${resolved.tenantCode}${distDir !== '.next' ? ' --isolated' : ''}`
    );
  }

  const childEnv = {
    ...env,
    ...(distDir !== '.next' ? { NEXT_DIST_DIR: distDir } : {}),
  };

  console.log(
    `\n▶ [start:tenant] "${resolved.tenantCode}" | distDir=${distDir} | port=${port} | env=${loadedFiles.join(',') || 'process'}`
  );

  const { bin, baseArgs } = resolveNextBin();
  const res = spawnSync(bin, [...baseArgs, 'start', '-p', port, '-H', '0.0.0.0'], {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}

async function main() {
  const [, , command = 'help', ...rest] = process.argv;
  const { flags, positionals } = parseCliArgs(rest);

  if (flags.help || command === 'help' || command === '--help') {
    printHelp();
    return;
  }

  switch (command) {
    case 'dev':
      await cmdDev(positionals, flags);
      break;
    case 'build':
      await cmdBuild(positionals, flags);
      break;
    case 'start':
      await cmdStart(positionals, flags);
      break;
    default:
      console.error(`Lệnh không hợp lệ: "${command}"`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error('[run-tenant] Lỗi:', err?.message || err);
  process.exit(1);
});
