import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import readline from 'node:readline';
import OBSWebSocket from 'obs-websocket-js';

export interface FrameProvider {
  connect(): Promise<void>;
  capturePng(): Promise<Buffer>;
  close(): Promise<void>;
}

export class ObsScreenshotCapture implements FrameProvider {
  private obs = new OBSWebSocket();
  private connected = false;
  private lastAttemptAt = 0;
  private waitingLogged = false;

  constructor(
    private readonly url: string,
    private readonly password: string | undefined,
    private readonly sourceName: string
  ) {
    this.obs.on('ConnectionClosed', () => {
      if (this.connected) {
        console.warn(`[vision-bridge] OBS WebSocket disconnected (${this.url}), will auto-reconnect...`);
      }
      this.connected = false;
    });
  }

  private async ensureConnected(): Promise<void> {
    if (this.connected) return;
    const now = Date.now();
    if (now - this.lastAttemptAt < 2_000) {
      throw new Error('OBS WebSocket reconnect cooling down');
    }
    this.lastAttemptAt = now;
    await this.obs.connect(this.url, this.password);
    this.connected = true;
    this.waitingLogged = false;
    console.log(
      `[vision-bridge] Connected to OBS WebSocket (${this.url}), source="${this.sourceName}"`
    );
  }

  async connect(): Promise<void> {
    try {
      await this.ensureConnected();
    } catch (err) {
      if (!this.waitingLogged) {
        this.waitingLogged = true;
        console.log(
          `[vision-bridge] Waiting for OBS WebSocket at ${this.url} (${err instanceof Error ? err.message : 'not ready'})...`
        );
      }
    }
  }

  async capturePng(): Promise<Buffer> {
    await this.ensureConnected();
    try {
      const res = await this.obs.call('GetSourceScreenshot', {
        sourceName: this.sourceName,
        imageFormat: 'png',
        imageWidth: 1920,
        imageHeight: 1080,
      });
      const base64 = res.imageData.replace(/^data:image\/png;base64,/, '');
      return Buffer.from(base64, 'base64');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('not connected') || msg.toLowerCase().includes('socket')) {
        this.connected = false;
      }
      throw err;
    }
  }

  async close(): Promise<void> {
    if (this.connected) {
      this.connected = false;
      try {
        await this.obs.disconnect();
      } catch {
        // Ignore disconnect race
      }
    }
  }
}

const PERSISTENT_CAPTURE_PS = `
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
try {
  Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();' -Name DpiHelper -Namespace Win32 -ErrorAction Stop | Out-Null
  [void][Win32.DpiHelper]::SetProcessDPIAware()
} catch {}
$targetW = 1920
$targetH = 1080
while (($line = [Console]::In.ReadLine()) -ne $null) {
  if ($line -eq 'EXIT') { break }
  if ($line -ne 'CAPTURE') { continue }
  try {
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $rawBmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
    $gRaw = [System.Drawing.Graphics]::FromImage($rawBmp)
    $gRaw.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $gRaw.Dispose()
    $outBmp = $rawBmp
    if ($bounds.Width -ne $targetW -or $bounds.Height -ne $targetH) {
      $outBmp = New-Object System.Drawing.Bitmap $targetW, $targetH
      $gOut = [System.Drawing.Graphics]::FromImage($outBmp)
      $gOut.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
      $gOut.DrawImage($rawBmp, 0, 0, $targetW, $targetH)
      $gOut.Dispose()
      $rawBmp.Dispose()
    }
    $ms = New-Object System.IO.MemoryStream
    $outBmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $b64 = [Convert]::ToBase64String($ms.ToArray())
    $ms.Dispose()
    $outBmp.Dispose()
    [Console]::Out.WriteLine("FRAME:$b64")
    [Console]::Out.Flush()
  } catch {
    [Console]::Out.WriteLine("ERR:$($_.Exception.Message)")
    [Console]::Out.Flush()
  }
}
`;

export class WindowsDesktopCapture implements FrameProvider {
  private worker: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private closed = false;
  private pending: {
    resolve: (buf: Buffer) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  } | null = null;

  private spawnWorker(): void {
    this.cleanupWorker();
    const encoded = Buffer.from(PERSISTENT_CAPTURE_PS, 'utf16le').toString('base64');
    const worker = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    this.worker = worker;

    const rl = readline.createInterface({ input: worker.stdout });
    this.rl = rl;

    rl.on('line', (line) => {
      const req = this.pending;
      if (!req) return;
      if (line.startsWith('FRAME:')) {
        clearTimeout(req.timer);
        this.pending = null;
        req.resolve(Buffer.from(line.slice(6), 'base64'));
      } else if (line.startsWith('ERR:')) {
        clearTimeout(req.timer);
        this.pending = null;
        req.reject(new Error(line.slice(4)));
      }
    });

    worker.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8').trim();
      if (text) {
        console.warn(`[vision-bridge] Desktop worker stderr: ${text}`);
      }
    });

    worker.on('exit', (code) => {
      if (this.pending) {
        clearTimeout(this.pending.timer);
        this.pending.reject(new Error(`Desktop capture worker exited (code=${code ?? 'null'})`));
        this.pending = null;
      }
      if (this.worker === worker) {
        this.worker = null;
        this.rl?.close();
        this.rl = null;
      }
    });
  }

  private cleanupWorker(): void {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.reject(new Error('Desktop capture worker reset'));
      this.pending = null;
    }
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
    if (this.worker && !this.worker.killed) {
      try {
        this.worker.kill();
      } catch {
        // Ignore cleanup race
      }
    }
    this.worker = null;
  }

  async connect(): Promise<void> {
    this.closed = false;
    this.spawnWorker();
    console.log(
      '[vision-bridge] Started persistent DPI-aware Windows Desktop capture worker (scaled to 1920x1080)'
    );
  }

  async capturePng(): Promise<Buffer> {
    if (this.closed) {
      throw new Error('WindowsDesktopCapture is closed');
    }
    if (!this.worker || this.worker.killed) {
      this.spawnWorker();
    }
    if (this.pending) {
      throw new Error('Desktop capture already in progress');
    }

    const worker = this.worker;
    if (!worker || !worker.stdin.writable) {
      throw new Error('Desktop capture worker stdin unavailable');
    }

    return new Promise<Buffer>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending) {
          this.pending = null;
          this.cleanupWorker();
          reject(new Error('Desktop capture timed out after 3000ms'));
        }
      }, 3_000);

      this.pending = { resolve, reject, timer };
      worker.stdin.write('CAPTURE\n');
    });
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.worker && !this.worker.killed && this.worker.stdin.writable) {
      try {
        this.worker.stdin.write('EXIT\n');
      } catch {
        // Ignore
      }
    }
    this.cleanupWorker();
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
