import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const target = process.argv[2] || 'all';
const baseManifest = JSON.parse(fs.readFileSync('manifest.base.json', 'utf8'));
const version = baseManifest.version || '1.0.0';

const targets = target === 'all' ? ['chrome', 'firefox'] : [target];

for (const t of targets) {
  const dir = path.join('dist', t);
  if (!fs.existsSync(dir)) {
    console.error(`Directory ${dir} not found. Run "bun run build:${t}" first.`);
    process.exit(1);
  }
  for (const required of ['manifest.json', 'background.js', 'sidepanel.html']) {
    if (!fs.existsSync(path.join(dir, required))) {
      console.error(`Missing ${required} in ${dir}. Run "bun run build:${t}" first.`);
      process.exit(1);
    }
  }
  const zipName = `mktb-dl-${t}-v${version}.zip`;
  if (fs.existsSync(zipName)) {
    fs.unlinkSync(zipName);
  }
  execSync(
    `cd "${dir}" && zip -q -r "../../${zipName}" . -x "*.DS_Store" "*/**/.DS_Store" "__MACOSX*" "*/**/__MACOSX*"`,
    { stdio: 'inherit' },
  );
  console.log(`Created ${zipName}`);
}
