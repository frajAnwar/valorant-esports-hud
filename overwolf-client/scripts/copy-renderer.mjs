import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve('src', 'renderer');
const destDir = path.resolve('dist', 'renderer');

fs.mkdirSync(destDir, { recursive: true });

for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith('.html') || file.endsWith('.css')) {
    fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
  }
}

console.log('[overwolf-client] Copied renderer assets to dist/renderer');
