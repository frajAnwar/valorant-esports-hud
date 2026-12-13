import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import OBSWebSocket from 'obs-websocket-js';

const execFileAsync = promisify(execFile);

export interface FrameProvider {
  connect(): Promise<void>;
  capturePng(): Promise<Buffer>;
  close(): Promise<void>;
}

export class ObsScreenshotCapture implements FrameProvider {
  private obs = new OBSWebSocket();
  private connected = false;

  constructor(
    private readonly url: string,
    private readonly password: string | undefined,
    private readonly sourceName: string
  ) {}

  async connect(): Promise<void> {
    await this.obs.connect(this.url, this.password);
    this.connected = true;
    console.log(`[vision-bridge] Connected to OBS WebSocket (${this.url}), source="${this.sourceName}"`);
  }

  async capturePng(): Promise<Buffer> {
    if (!this.connected) throw new Error('OBS WebSocket not connected');
    const res = await this.obs.call('GetSourceScreenshot', {
      sourceName: this.sourceName,
      imageFormat: 'png',
      imageWidth: 1920,
      imageHeight: 1080,
    });
    const base64 = res.imageData.replace(/^data:image\/png;base64,/, '');
    return Buffer.from(base64, 'base64');
  }

  async close(): Promise<void> {
    if (this.connected) {
      await this.obs.disconnect();
      this.connected = false;
    }
  }
}

export class WindowsDesktopCapture implements FrameProvider {
  async connect(): Promise<void> {
    console.log('[vision-bridge] Using Windows .NET Desktop screen capture (1920x1080 primary display)');
  }

  async capturePng(): Promise<Buffer> {
    const psScript = [
      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing;',
      '$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds;',
      '$bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height;',
      '$g = [System.Drawing.Graphics]::FromImage($bmp);',
      '$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size);',
      '$ms = New-Object System.IO.MemoryStream;',
      '$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png);',
      '[Convert]::ToBase64String($ms.ToArray());',
      '$g.Dispose(); $bmp.Dispose(); $ms.Dispose();',
    ].join(' ');

    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      psScript,
    ]);
    return Buffer.from(stdout.trim(), 'base64');
  }

  async close(): Promise<void> {
    // No persistent resources
  }
}

export class StaticImageCapture implements FrameProvider {
  constructor(private readonly imagePath: string) {}

  async connect(): Promise<void> {
    if (!fs.existsSync(this.imagePath)) {
      throw new Error(`Screenshot file not found: ${this.imagePath}`);
    }
    console.log(`[vision-bridge] Loaded static PNG source: ${this.imagePath}`);
  }

  async capturePng(): Promise<Buffer> {
    return fs.promises.readFile(this.imagePath);
  }

  async close(): Promise<void> {
    // No-op
  }
}
