#!/usr/bin/env node
/**
 * AKIA-web Static Release Packager (Zero external dependencies)
 * Produces GitHub Release-ready static deployment bundles (.zip & .tar.gz),
 * Apache-2.0 compliance notices (LICENSE, NOTICE, THIRD_PARTY_NOTICES.md, licenses/),
 * SHA256SUMS.txt, and release-manifest.json under ./release/.
 */

import { execFileSync, execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function countFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full);
    else if (entry.isFile()) count += 1;
  }
  return count;
}

function findLicenseFile(pkgDir) {
  const candidates = [
    'LICENSE',
    'LICENSE.md',
    'LICENSE.txt',
    'LICENSE.MIT',
    'LICENCE',
    'LICENCE.md',
    'LICENCE.txt',
  ];
  for (const name of candidates) {
    const full = path.join(pkgDir, name);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return full;
    }
  }
  return null;
}

function collectRuntimePackages(rootPkg) {
  const queue = Object.keys(rootPkg.dependencies || {});
  const visited = new Map();

  while (queue.length > 0) {
    const name = queue.shift();
    if (!name || visited.has(name)) continue;

    const pkgDir = path.join(ROOT, 'node_modules', ...name.split('/'));
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) continue;

    const meta = readJson(pkgJsonPath);
    const repo =
      typeof meta.repository === 'string'
        ? meta.repository
        : meta.repository?.url || meta.homepage || '';
    const license =
      typeof meta.license === 'string'
        ? meta.license
        : meta.license?.type || 'See bundled license';
    const licenseFile = findLicenseFile(pkgDir);

    visited.set(name, {
      name: meta.name || name,
      version: meta.version || 'unknown',
      license,
      repository: repo.replace(/^git\+/, '').replace(/\.git$/, ''),
      licenseFile,
    });

    for (const dep of Object.keys(meta.dependencies || {})) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }

  return Array.from(visited.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function buildDeployGuide(version) {
  return `# AKIA-web v${version} — 静态部署快速指南 (Static Deployment Guide)

本压缩包为 **AKIA-web**（AKIA 个人 IE 与质量分析桌面软件的 Web 孪生与拓展端）预构建静态发布产物，无后端账号依赖、纯浏览器本地计算，并支持连接本地 AKIA FastAPI 桥接服务。

## 1. 快速启动（任选其一）

### 方式 A：Python 内置静态服务（Windows / Linux / macOS）
\`\`\`bash
python3 -m http.server 3000 --bind 0.0.0.0
\`\`\`
启动后浏览器访问 \`http://127.0.0.1:3000\`（局域网访问 \`http://<本机IP>:3000\`）。

### 方式 B：Node.js 静态服务
\`\`\`bash
npx serve -s . -l 3000
\`\`\`

### 方式 C：Nginx 车间局域网托管
\`\`\`nginx
server {
    listen 3000;
    server_name _;
    root /opt/akia-web-v${version}-dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
\`\`\`

## 2. 车间 TV 大屏与本地桥接
- **大屏只读直达链接**：\`http://<host>:3000/?tab=live_monitor&tv=1&readonly=1\`（按 \`Esc\` 退出全屏）。
- **连接本地 AKIA FastAPI 宿主**：打开任意工作区后点击顶栏引擎状态按钮，填写本地宿主地址（例如 \`http://127.0.0.1:8000\`）与可选会话级局域网令牌即可切换至 Bridge 模式。
- **使用指南**：打开 \`/help/guide.html\` 或点击欢迎页底部「使用指南」。

## 3. 开源合规说明
本分发包遵循 **Apache License 2.0**，随附 \`LICENSE\`、\`NOTICE\`、\`THIRD_PARTY_NOTICES.md\` 及 \`licenses/\` 第三方许可证原文。
`;
}

function createZipWithPython(stagingParent, folderName, outZipPath) {
  const pyScript = `
import os, sys, zipfile
parent, folder, out_zip = sys.argv[1], sys.argv[2], sys.argv[3]
root = os.path.join(parent, folder)
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        filenames.sort()
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, parent).replace(os.sep, '/')
            zf.write(full, rel)
`;
  execFileSync('python3', ['-c', pyScript, stagingParent, folderName, outZipPath], {
    stdio: 'inherit',
  });
}

function main() {
  const pkg = readJson(path.join(ROOT, 'package.json'));
  const constantsSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/constants.ts'), 'utf8');
  const match = constantsSrc.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  const constantsVersion = match ? match[1] : null;

  if (!constantsVersion || constantsVersion !== pkg.version) {
    throw new Error(
      `Version mismatch: package.json (${pkg.version}) vs src/analysis/constants.ts (${constantsVersion})`,
    );
  }

  const version = pkg.version;
  const bundleName = `akia-web-v${version}-dist`;
  const releaseDir = path.join(ROOT, 'release');
  const stagingDir = path.join(releaseDir, bundleName);
  const distDir = path.join(ROOT, 'dist');

  console.log(`[AKIA-web Release] Version verified: v${version}`);
  console.log('[AKIA-web Release] Building production bundle (npm run build)...');
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('Build output dist/index.html not found.');
  }

  // Clean previous release directory
  fs.rmSync(releaseDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });

  // 1. Copy compiled static web bundle
  copyDirRecursive(distDir, stagingDir);

  // 2. Copy Apache-2.0 project license & notice + deployment guide
  for (const doc of ['LICENSE', 'NOTICE', 'README.md', 'README.en.md']) {
    const src = path.join(ROOT, doc);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(stagingDir, doc));
    }
  }
  fs.writeFileSync(path.join(stagingDir, 'DEPLOY.md'), buildDeployGuide(version), 'utf8');

  // 3. Collect runtime third-party licenses & generate THIRD_PARTY_NOTICES.md
  const runtimePkgs = collectRuntimePackages(pkg);
  const licensesDir = path.join(stagingDir, 'licenses');
  fs.mkdirSync(licensesDir, { recursive: true });

  const noticeLines = [
    `# Third-Party Notices — AKIA-web v${version}`,
    '',
    'This static distribution bundles runtime open-source packages listed below.',
    'Full license texts are included in the `licenses/` directory where provided by upstream packages.',
    '',
    '| Package | Version | License | Source | Bundled License File |',
    '| :--- | :--- | :--- | :--- | :--- |',
  ];

  const manifestPackages = [];
  for (const p of runtimePkgs) {
    let bundledFile = '—';
    if (p.licenseFile) {
      const safeName = p.name.replace(/^@/, '').replace(/\//g, '__');
      const targetName = `${safeName}.LICENSE.txt`;
      fs.copyFileSync(p.licenseFile, path.join(licensesDir, targetName));
      bundledFile = `licenses/${targetName}`;
    }
    noticeLines.push(
      `| \`${p.name}\` | ${p.version} | ${p.license} | ${p.repository || '—'} | ${bundledFile} |`,
    );
    manifestPackages.push({
      name: p.name,
      version: p.version,
      license: p.license,
      license_file: bundledFile === '—' ? null : bundledFile,
    });
  }
  noticeLines.push('');

  const thirdPartyContent = noticeLines.join('\n');
  fs.writeFileSync(path.join(stagingDir, 'THIRD_PARTY_NOTICES.md'), thirdPartyContent, 'utf8');
  // Also copy THIRD_PARTY_NOTICES.md at release/ root for GitHub Release attachment convenience
  fs.writeFileSync(path.join(releaseDir, 'THIRD_PARTY_NOTICES.md'), thirdPartyContent, 'utf8');

  const includedFilesCount = countFiles(stagingDir);

  // 4. Create .zip and .tar.gz archives
  const zipFilename = `${bundleName}.zip`;
  const tarFilename = `${bundleName}.tar.gz`;
  const zipPath = path.join(releaseDir, zipFilename);
  const tarPath = path.join(releaseDir, tarFilename);

  console.log(`[AKIA-web Release] Creating ${zipFilename}...`);
  createZipWithPython(releaseDir, bundleName, zipPath);

  console.log(`[AKIA-web Release] Creating ${tarFilename}...`);
  execFileSync('tar', ['-czf', tarPath, '-C', releaseDir, bundleName], { stdio: 'inherit' });

  // Remove uncompressed staging directory so release/ contains clean upload-ready assets
  fs.rmSync(stagingDir, { recursive: true, force: true });

  // 5. Generate SHA256SUMS.txt & release-manifest.json
  const artifacts = [
    { filename: zipFilename, format: 'zip', path: zipPath },
    { filename: tarFilename, format: 'tar.gz', path: tarPath },
  ].map((a) => ({
    filename: a.filename,
    format: a.format,
    size_bytes: fs.statSync(a.path).size,
    sha256: sha256File(a.path),
    included_files_count: includedFilesCount,
  }));

  const shaLines = artifacts.map((a) => `${a.sha256}  ${a.filename}`).join('\n') + '\n';
  fs.writeFileSync(path.join(releaseDir, 'SHA256SUMS.txt'), shaLines, 'utf8');

  const manifest = {
    schema_version: '1.0',
    app: pkg.name,
    version,
    license: pkg.license || 'Apache-2.0',
    generated_at: new Date().toISOString(),
    node_version: process.version,
    artifacts,
    third_party_packages: manifestPackages,
  };
  fs.writeFileSync(
    path.join(releaseDir, 'release-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );

  console.log('\n[AKIA-web Release] Artifacts generated in ./release/:');
  for (const a of artifacts) {
    const kb = (a.size_bytes / 1024).toFixed(1);
    console.log(`  - ${a.filename} (${kb} KB)  sha256:${a.sha256.slice(0, 16)}...`);
  }
  console.log('  - release-manifest.json');
  console.log('  - SHA256SUMS.txt');
  console.log('  - THIRD_PARTY_NOTICES.md');
}

main();
