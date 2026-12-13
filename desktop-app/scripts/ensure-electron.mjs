import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

function getPlatformBinary() {
  switch (process.platform) {
    case 'darwin':
      return 'Electron.app/Contents/MacOS/Electron';
    case 'linux':
      return 'electron';
    case 'win32':
      return 'electron.exe';
    default:
      throw new Error(`Unsupported platform for Electron: ${process.platform}`);
  }
}

function isElectronInstalled(electronDir, version, platformBinary) {
  try {
    const installedVersion = fs
      .readFileSync(path.join(electronDir, 'dist', 'version'), 'utf-8')
      .trim()
      .replace(/^v/, '');
    const recordedPath = fs.readFileSync(path.join(electronDir, 'path.txt'), 'utf-8').trim();
    if (installedVersion !== version || recordedPath !== platformBinary) {
      return false;
    }
    return fs.existsSync(path.join(electronDir, 'dist', platformBinary));
  } catch {
    return false;
  }
}

async function main() {
  const localRequire = createRequire(import.meta.url);
  const electronPkgPath = fs.realpathSync(localRequire.resolve('electron/package.json'));
  const electronDir = path.dirname(electronPkgPath);
  const electronPkg = JSON.parse(fs.readFileSync(electronPkgPath, 'utf-8'));
  const version = electronPkg.version;
  const platformBinary = getPlatformBinary();

  if (isElectronInstalled(electronDir, version, platformBinary)) {
    return;
  }

  console.log(`[ensure-electron] Preparing Electron v${version} (${process.platform}-${process.arch})...`);

  const electronRequire = createRequire(electronPkgPath);
  const { downloadArtifact } = electronRequire('@electron/get');

  const checksumsPath = path.join(electronDir, 'checksums.json');
  const checksums = fs.existsSync(checksumsPath)
    ? JSON.parse(fs.readFileSync(checksumsPath, 'utf-8'))
    : undefined;

  const zipPath = await downloadArtifact({
    version,
    artifactName: 'electron',
    platform: process.platform,
    arch: process.arch,
    checksums,
  });

  const distDir = path.join(electronDir, 'dist');
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // Windows built-in bsdtar extracts standard zip archives cleanly and avoids extract-zip's Node 24 premature-exit issue.
  let extracted = spawnSync('tar', ['-xf', zipPath, '-C', distDir], { stdio: 'inherit' }).status === 0;

  if (!extracted && process.platform === 'win32') {
    const escapedZip = zipPath.replace(/'/g, "''");
    const escapedDist = distDir.replace(/'/g, "''");
    extracted =
      spawnSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedDist}' -Force`,
        ],
        { stdio: 'inherit' }
      ).status === 0;
  }

  if (!extracted) {
    throw new Error(`Failed to extract Electron archive from ${zipPath}`);
  }

  const srcTypeDefs = path.join(distDir, 'electron.d.ts');
  const targetTypeDefs = path.join(electronDir, 'electron.d.ts');
  if (fs.existsSync(srcTypeDefs)) {
    fs.renameSync(srcTypeDefs, targetTypeDefs);
  }

  fs.writeFileSync(path.join(electronDir, 'path.txt'), platformBinary, 'utf-8');

  const exePath = path.join(distDir, platformBinary);
  if (!fs.existsSync(exePath)) {
    throw new Error(`Electron binary missing after extraction: ${exePath}`);
  }

  console.log(`[ensure-electron] Electron v${version} ready at ${exePath}`);
}

main().catch((err) => {
  console.error('[ensure-electron] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
