import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const target = process.argv[2] || 'all';
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const version = pkg.version || '1.0.0';

const targets = target === 'all' ? ['chrome', 'firefox'] : [target];

for (const t of targets) {
  const dir = path.join('dist', t);
  if (!fs.existsSync(dir)) {
    console.error(`Directory ${dir} not found. Run "npm run build:${t}" first.`);
    process.exit(1);
  }
  for (const required of ['manifest.json', 'background.js']) {
    if (!fs.existsSync(path.join(dir, required))) {
      console.error(`Missing ${required} in ${dir}. Run "npm run build:${t}" first.`);
      process.exit(1);
    }
  }
  const zipName = `mktb-dl-${t}-v${version}.zip`;
  const zipPath = path.join('dist', zipName);
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }
  execSync(
    `cd "${dir}" && zip -q -r "../${zipName}" . -x "*.DS_Store" "*/**/.DS_Store" "__MACOSX*" "*/**/__MACOSX*"`,
    { stdio: 'inherit' },
  );
  console.log(`Created ${zipPath}`);
}
