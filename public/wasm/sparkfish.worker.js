/* eslint-disable no-restricted-globals */
/**
 * Dedicated browser Web Worker hosting the SparkFish C++20 WASM engine.
 * Runs single-threaded with WebAssembly SIMD128 so it works on GitHub Pages
 * without requiring SharedArrayBuffer / COOP / COEP headers.
 */

const UCI_MOVE_REGEX = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const ALLOWED_STYLES = new Set(['Normal', 'Aggressive', 'Solid']);
const NNUE_RAW_BYTES = 25200656;
const NNUE_PADDED_BYTES = 25200704;

let mod = null;
let nnueReady = false;

function runUci(cmd) {
  if (!mod) throw new Error('WASM engine is not initialized');
  const len = mod.lengthBytesUTF8(cmd) + 1;
  const ptr = mod._malloc(len);
  if (!ptr) throw new Error('WASM out of memory allocating command');
  try {
    mod.stringToUTF8(cmd, ptr, len);
    const outPtr = mod._sf_uci_command(ptr);
    return mod.UTF8ToString(outPtr);
  } finally {
    mod._free(ptr);
  }
}

function sanitizeStyle(raw) {
  return typeof raw === 'string' && ALLOWED_STYLES.has(raw) ? raw : 'Normal';
}

function sanitizeMoves(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < Math.min(raw.length, 400); i++) {
    const m = raw[i];
    if (typeof m === 'string' && UCI_MOVE_REGEX.test(m)) {
      out.push(m);
    }
  }
  return out;
}

function parseSearchOutput(rawOutput) {
  const lines = rawOutput.split(/\r?\n/);
  let bestMove = null;
  let scoreCp = 0;
  let mateIn = null;
  let depth = 0;
  let nodes = 0;
  let nps = 0;
  let timeMs = 0;
  let pvFirstMove = null;
  let pvMoves = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('info ')) {
      const depthMatch = line.match(/\bdepth\s+(\d+)/);
      const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
      const nodesMatch = line.match(/\bnodes\s+(\d+)/);
      const npsMatch = line.match(/\bnps\s+(\d+)/);
      const timeMatch = line.match(/\btime\s+(\d+)/);
      const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);

      if (depthMatch) depth = parseInt(depthMatch[1], 10);
      if (cpMatch) {
        scoreCp = parseInt(cpMatch[1], 10);
        mateIn = null;
      } else if (mateMatch) {
        mateIn = parseInt(mateMatch[1], 10);
        scoreCp = mateIn > 0 ? 10000 : -10000;
      }
      if (nodesMatch) nodes = parseInt(nodesMatch[1], 10);
      if (npsMatch) nps = parseInt(npsMatch[1], 10);
      if (timeMatch) timeMs = parseInt(timeMatch[1], 10);
      if (pvMatch) pvFirstMove = pvMatch[1];
      const pvLineMatch = line.match(/\bpv\s+(.+)$/);
      if (pvLineMatch) {
        pvMoves = pvLineMatch[1]
          .trim()
          .split(/\s+/)
          .filter((m) => UCI_MOVE_REGEX.test(m));
      }
    } else if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const m = parts[1];
      bestMove =
        m && m !== '(none)' && m !== '0000' && UCI_MOVE_REGEX.test(m) ? m : null;
    }
  }

  return {
    bestMove: bestMove || pvFirstMove,
    scoreCp,
    mateIn,
    depth,
    nodes,
    nps,
    timeMs,
    pv: pvMoves,
    engineVersion: 'SparkFish',
  };
}

function computeMovetimeMs(payload, cleanMoves) {
  if (payload.unlimited) {
    return 900;
  }
  const sideToMove = cleanMoves.length % 2 === 0 ? 'w' : 'b';
  const wtime = Number.isFinite(Number(payload.wtime))
    ? Math.max(500, Math.min(86_400_000, Number(payload.wtime)))
    : 600_000;
  const btime = Number.isFinite(Number(payload.btime))
    ? Math.max(500, Math.min(86_400_000, Number(payload.btime)))
    : 600_000;
  const winc = Number.isFinite(Number(payload.winc))
    ? Math.max(0, Math.min(600_000, Number(payload.winc)))
    : 0;
  const binc = Number.isFinite(Number(payload.binc))
    ? Math.max(0, Math.min(600_000, Number(payload.binc)))
    : 0;

  const remMs = sideToMove === 'w' ? wtime : btime;
  const incMs = sideToMove === 'w' ? winc : binc;
  return Math.round(Math.max(250, Math.min(1200, remMs / 35 + incMs * 0.6)));
}

async function handleInit(nnueBuffer) {
  if (!mod) {
    const wasmBaseUrl = new URL('./', self.location.href).href;
    importScripts(`${wasmBaseUrl}sparkfish.js`);
    if (typeof createSparkFishModule !== 'function') {
      throw new Error('Failed to load SparkFish WASM glue module');
    }
    mod = await createSparkFishModule({
      locateFile: (file) => `${wasmBaseUrl}${file}`,
    });
    mod._sf_init();
  }

  if (!nnueReady) {
    const len = nnueBuffer ? nnueBuffer.byteLength : 0;
    if (len !== NNUE_RAW_BYTES && len !== NNUE_PADDED_BYTES) {
      throw new Error(`Invalid LiteFishnet NNUE size (${len} bytes)`);
    }
    const bytes = new Uint8Array(nnueBuffer);
    const ptr = mod._malloc(bytes.length);
    if (!ptr) {
      throw new Error('WASM out of memory while loading NNUE weights');
    }
    try {
      mod.HEAPU8.set(bytes, ptr);
      const ok = mod._sf_load_nnue(ptr, bytes.length);
      if (ok !== 1 || mod._sf_is_nnue_loaded() !== 1) {
        throw new Error('SparkFish NNUE verification failed');
      }
      nnueReady = true;
    } finally {
      mod._free(ptr);
    }
  }
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  const { type, id } = msg;

  try {
    if (type === 'init') {
      await handleInit(msg.nnueBuffer);
      self.postMessage({ type: 'init-ok', id });
      return;
    }

    if (!mod || !nnueReady) {
      throw new Error('SparkFish WASM engine is not ready');
    }

    if (type === 'play') {
      const payload = msg.payload || {};
      const cleanMoves = sanitizeMoves(payload.moves);
      const style = sanitizeStyle(payload.style);

      if (payload.newGame) {
        runUci('ucinewgame');
      }
      runUci(`setoption name Style value ${style}`);

      if (cleanMoves.length > 0) {
        runUci(`position startpos moves ${cleanMoves.join(' ')}`);
      } else if (typeof payload.fen === 'string' && payload.fen.trim()) {
        runUci(`position fen ${payload.fen.trim()}`);
      } else {
        runUci('position startpos');
      }

      const movetimeMs = computeMovetimeMs(payload, cleanMoves);
      const rawOutput = runUci(`go movetime ${movetimeMs}`);
      const result = parseSearchOutput(rawOutput);
      self.postMessage({ type: 'play-result', id, result });
      return;
    }

    if (type === 'draw-check') {
      const payload = msg.payload || {};
      const cleanMoves = sanitizeMoves(payload.moves);
      const effectivePlies = Math.max(
        cleanMoves.length,
        Number.isFinite(Number(payload.plyCount)) ? Number(payload.plyCount) : 0
      );

      if (effectivePlies < 30) {
        self.postMessage({
          type: 'draw-result',
          id,
          result: {
            accepted: false,
            reason: 'opening_rule',
            scoreCp: 0,
            mateIn: null,
          },
        });
        return;
      }

      const style = sanitizeStyle(payload.style);
      runUci(`setoption name Style value ${style}`);
      if (typeof payload.fen === 'string' && payload.fen.trim()) {
        runUci(`position fen ${payload.fen.trim()}`);
      } else if (cleanMoves.length > 0) {
        runUci(`position startpos moves ${cleanMoves.join(' ')}`);
      } else {
        runUci('position startpos');
      }

      const rawOutput = runUci('go movetime 280');
      const parsed = parseSearchOutput(rawOutput);
      const accepted =
        parsed.mateIn === null && Math.abs(parsed.scoreCp) <= 100;

      self.postMessage({
        type: 'draw-result',
        id,
        result: {
          accepted,
          reason: accepted ? 'within_eval_range' : 'outside_eval_range',
          scoreCp: parsed.scoreCp,
          mateIn: parsed.mateIn,
        },
      });
      return;
    }

    if (type === 'analyze-ply') {
      const payload = msg.payload || {};
      const cleanMoves = sanitizeMoves(payload.moves);
      const depth = Math.max(
        1,
        Math.min(22, Number.isFinite(Number(payload.depth)) ? Math.round(Number(payload.depth)) : 10)
      );

      if (payload.newGame) {
        runUci('ucinewgame');
      }
      runUci('setoption name Style value Normal');

      if (typeof payload.startFen === 'string' && payload.startFen.trim()) {
        if (cleanMoves.length > 0) {
          runUci(`position fen ${payload.startFen.trim()} moves ${cleanMoves.join(' ')}`);
        } else {
          runUci(`position fen ${payload.startFen.trim()}`);
        }
      } else if (cleanMoves.length > 0) {
        runUci(`position startpos moves ${cleanMoves.join(' ')}`);
      } else {
        runUci('position startpos');
      }

      const rawOutput = runUci(`go depth ${depth}`);
      const result = parseSearchOutput(rawOutput);
      self.postMessage({ type: 'analyze-result', id, result });
      return;
    }

    throw new Error(`Unknown worker message type: ${String(type)}`);
  } catch (err) {
    self.postMessage({
      type: 'error',
      id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
