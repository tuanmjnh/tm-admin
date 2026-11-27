import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CLIENT_SCAN_DIRS = ['components', 'lib'];
const FORBIDDEN_PATTERNS = [
  { name: 'mongoose import', regex: /from\s+['"]mongoose['"]/ },
  { name: 'server-only module import', regex: /from\s+['"]@\/server\// },
  { name: 'node:crypto in browser code', regex: /from\s+['"]node:crypto['"]/ },
  { name: 'MONGODB_URI secret reference', regex: /process\.env\.MONGODB_URI/ },
  { name: 'TM_HUB_APP_SECRET reference', regex: /process\.env\.TM_HUB_APP_SECRET/ },
  { name: 'ADMIN_PASSCODE reference', regex: /process\.env\.ADMIN_PASSCODE/ },
  { name: 'TM_ADMIN_SERVICE_KEY reference', regex: /process\.env\.TM_ADMIN_SERVICE_KEY/ },
];

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      walk(full, results);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const files = CLIENT_SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d)));
// Also scan non-API App Router pages/layouts
const appDir = path.join(ROOT, 'app');
for (const file of walk(appDir)) {
  const rel = path.relative(appDir, file);
  if (!rel.startsWith(`api${path.sep}`) && rel !== 'api') {
    files.push(file);
  }
}

const violations = [];
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(content)) {
      violations.push({
        file: path.relative(ROOT, file),
        rule: rule.name,
      });
    }
  }
}

if (violations.length > 0) {
  console.error('Client/Server boundary violations detected:');
  for (const v of violations) {
    console.error(` - ${v.file}: ${v.rule}`);
  }
  process.exit(1);
}

console.log(`Client/Server boundary check passed across ${files.length} files (0 violations).`);
