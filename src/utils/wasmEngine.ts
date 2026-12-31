import {
  downloadNnueWeights,
  getCachedNnueWeights,
  saveCachedNnueWeights,
} from './nnueCache';

export interface WasmEngineStatus {
  ready: boolean;
  downloading: boolean;
  downloadProgress: number;
  cachedInBrowser: boolean;
  error: string | null;
}

export interface UciOptionDef {
  name: string;
  type: 'check' | 'spin' | 'combo' | 'button' | 'string';
  defaultValue: boolean | number | string;
  min?: number;
  max?: number;
  vars?: string[];
}

export interface WasmPlayPayload {
  fen?: string;
  moves?: string[];
  wtime?: number;
  btime?: number;
  winc?: number;
  binc?: number;
  unlimited?: boolean;
  style?: 'Normal' | 'Aggressive' | 'Solid';
  uciOptions?: Record<string, string | number | boolean>;
  newGame?: boolean;
}

export interface WasmPlayResult {
  bestMove: string | null;
  scoreCp: number;
  mateIn: number | null;
  depth: number;
  nodes: number;
  nps: number;
  timeMs: number;
  engineVersion: string;
  debugEngineFen?: string;
  debugUsedFenFallback?: boolean;
}

export interface WasmDrawCheckPayload {
  fen?: string;
  moves?: string[];
  plyCount?: number;
  style?: 'Normal' | 'Aggressive' | 'Solid';
  uciOptions?: Record<string, string | number | boolean>;
}

export interface WasmDrawCheckResult {
  accepted: boolean;
  reason: 'opening_rule' | 'within_eval_range' | 'outside_eval_range';
  scoreCp: number;
  mateIn: number | null;
}

export interface WasmAnalyzePlyPayload {
  startFen?: string;
  moves?: string[];
  depth: number;
  newGame?: boolean;
}

export interface WasmAnalyzePlyResult {
  bestMove: string | null;
  scoreCp: number;
  mateIn: number | null;
  depth: number;
  nodes: number;
  nps: number;
  timeMs: number;
  pv: string[];
  engineVersion: string;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
}

class SparkFishWasmController {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private initPromise: Promise<void> | null = null;
  private workerReady = false;
  private nnueRamBuffer: ArrayBuffer | null = null;
  private status: WasmEngineStatus = {
    ready: false,
    downloading: false,
    downloadProgress: 0,
    cachedInBrowser: false,
    error: null,
  };
  private listeners = new Set<(s: WasmEngineStatus) => void>();

  subscribe(listener: (s: WasmEngineStatus) => void): () => void {
    this.listeners.add(listener);
    listener({ ...this.status });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(patch: Partial<WasmEngineStatus>) {
    this.status = { ...this.status, ...patch };
    const snap = { ...this.status };
    this.listeners.forEach((fn) => fn(snap));
  }

  isReady(): boolean {
    return this.workerReady && this.status.ready;
  }

  terminate() {
    this.initPromise = null;
    this.workerReady = false;
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    this.rejectAllPending('WASM engine terminated');
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(
      `${import.meta.env.BASE_URL}wasm/sparkfish.worker.js`
    );
    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data || {};
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);

      if (msg.type === 'error') {
        entry.reject(new Error(msg.error || 'WASM worker error'));
      } else if (msg.type === 'init-ok') {
        entry.resolve(true);
      } else if (
        msg.type === 'play-result' ||
        msg.type === 'draw-result' ||
        msg.type === 'analyze-result' ||
        msg.type === 'options-result'
      ) {
        entry.resolve(msg.result);
      } else {
        entry.reject(new Error(`Unexpected worker response: ${String(msg.type)}`));
      }
    };
    worker.onerror = (ev: ErrorEvent) => {
      const message = ev.message || 'SparkFish WASM worker crashed';
      this.workerReady = false;
      this.initPromise = null;
      if (this.worker === worker) {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        this.worker = null;
      }
      this.rejectAllPending(message);
    };
    this.worker = worker;
    return worker;
  }

  private sendToWorker<T>(
    type: string,
    payload: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }

      const worker = this.ensureWorker();
      const id = this.nextId++;

      const onAbort = () => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          this.terminate();
          reject(new DOMException('Aborted', 'AbortError'));
        }
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      this.pending.set(id, {
        resolve: (val: T) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(val);
        },
        reject: (err: Error) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        },
      });

      worker.postMessage({ type, id, ...payload });
    });
  }

  private rejectAllPending(reason: string) {
    const err = new Error(reason);
    this.pending.forEach((p) => p.reject(err));
    this.pending.clear();
  }

  async init(signal?: AbortSignal): Promise<void> {
    if (this.workerReady && this.status.ready) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        this.setStatus({
          ready: false,
          downloading: true,
          downloadProgress: 2,
          error: null,
        });

        let nnueBuffer = this.nnueRamBuffer;
        let fromBrowserCache = false;

        if (!nnueBuffer) {
          nnueBuffer = await getCachedNnueWeights();
          if (nnueBuffer) {
            fromBrowserCache = true;
            this.nnueRamBuffer = nnueBuffer;
            this.setStatus({
              downloadProgress: 96,
              cachedInBrowser: true,
            });
          }
        } else {
          fromBrowserCache = true;
        }

        if (!nnueBuffer) {
          nnueBuffer = await downloadNnueWeights({
            signal,
            onProgress: (pct) => {
              this.setStatus({ downloadProgress: pct });
            },
          });
          this.nnueRamBuffer = nnueBuffer;
          this.setStatus({ downloadProgress: 96 });
          const saved = await saveCachedNnueWeights(nnueBuffer);
          this.setStatus({ cachedInBrowser: saved });
        }

        this.setStatus({ downloadProgress: 98 });

        const bufferCopy = nnueBuffer.slice(0);
        const worker = this.ensureWorker();
        const id = this.nextId++;

        await new Promise<void>((resolve, reject) => {
          if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const onAbort = () => {
            if (this.pending.has(id)) {
              this.pending.delete(id);
              this.terminate();
              reject(new DOMException('Aborted', 'AbortError'));
            }
          };
          signal?.addEventListener('abort', onAbort, { once: true });

          this.pending.set(id, {
            resolve: () => {
              signal?.removeEventListener('abort', onAbort);
              resolve();
            },
            reject: (err: Error) => {
              signal?.removeEventListener('abort', onAbort);
              reject(err);
            },
          });

          worker.postMessage({ type: 'init', id, nnueBuffer: bufferCopy }, [
            bufferCopy,
          ]);
        });

        this.workerReady = true;
        this.setStatus({
          ready: true,
          downloading: false,
          downloadProgress: 100,
          cachedInBrowser: fromBrowserCache || this.status.cachedInBrowser,
          error: null,
        });
      } catch (err) {
        this.workerReady = false;
        this.initPromise = null;
        const msg =
          err instanceof Error ? err.message : 'Unable to initialize WASM engine';
        this.setStatus({
          ready: false,
          downloading: false,
          error: msg,
        });
        throw err;
      }
    })();

    return this.initPromise;
  }

  async getUciOptions(signal?: AbortSignal): Promise<UciOptionDef[]> {
    await this.init(signal);
    return await this.sendToWorker<UciOptionDef[]>('get-options', {}, signal);
  }

  async play(
    payload: WasmPlayPayload,
    signal?: AbortSignal
  ): Promise<WasmPlayResult> {
    await this.init(signal);
    return await this.sendToWorker<WasmPlayResult>(
      'play',
      { payload },
      signal
    );
  }

  async checkDraw(
    payload: WasmDrawCheckPayload,
    signal?: AbortSignal
  ): Promise<WasmDrawCheckResult> {
    await this.init(signal);
    return await this.sendToWorker<WasmDrawCheckResult>(
      'draw-check',
      { payload },
      signal
    );
  }

  async analyzePly(
    payload: WasmAnalyzePlyPayload,
    signal?: AbortSignal
  ): Promise<WasmAnalyzePlyResult> {
    await this.init(signal);
    return await this.sendToWorker<WasmAnalyzePlyResult>(
      'analyze-ply',
      { payload },
      signal
    );
  }
}

export const wasmEngine = new SparkFishWasmController();
