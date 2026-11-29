/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * KantorKu - Secure Code Sandbox Engine
 * Executes JavaScript in an isolated Worker (Web Worker in browser, vm context in Node)
 * Enforces 3s execution timeout, DOM / network / storage isolation, and console caps.
 */

import { parse } from 'acorn';

export interface TestCase {
  description: string;
  input?: any[];
  expected: any;
  hidden?: boolean;
}

export interface TestResult {
  description: string;
  passed: boolean;
  actual: any;
  expected: any;
  hidden?: boolean;
  error?: string;
}

export interface CodeExecutionResult {
  success: boolean;
  output: string[];
  testResults: TestResult[];
  error?: string;
  friendlyError?: string;
  executionTimeMs: number;
}

export interface CodeExecutionOptions {
  allowUngraded?: boolean;
  timeoutMs?: number;
}

const VALID_IDENTIFIER_REGEX = /^[A-Za-z_$][\w$]*$/;
const EXECUTION_TIMEOUT_MS = 3000;
const TIMEOUT_FRIENDLY_ERROR = 'Kodemu berjalan terlalu lama, cek apakah ada loop yang tidak berhenti';

// These references never share a realm with submitted code.
const trustedStringify = JSON.stringify;
const trustedArrayIsArray = Array.isArray;
const trustedHasOwn = Object.prototype.hasOwnProperty;

type CodeExecutionResultData = Omit<CodeExecutionResult, 'executionTimeMs'>;

type WorkerTestOutput = {
  actual?: unknown;
  error?: string;
};

type WorkerResultData = {
  output: string[];
  testOutputs: WorkerTestOutput[];
  error?: string;
};

function createExecutionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function containsDynamicImport(code: string): boolean {
  try {
    const ast = parse(code, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      allowReturnOutsideFunction: true,
      allowAwaitOutsideFunction: true,
    });
    const pending: any[] = [ast];
    while (pending.length > 0) {
      const node = pending.pop();
      if (node?.type === 'ImportExpression') return true;
      if (node && typeof node === 'object') {
        for (const value of Object.values(node)) {
          if (value && typeof value === 'object') pending.push(value);
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

function errorMessage(error: unknown): string {
  try {
    if ((typeof error === 'object' && error !== null) || typeof error === 'function') {
      const message = (error as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
  } catch {}
  try {
    return String(error);
  } catch {
    return 'Unknown error';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !trustedArrayIsArray(value);
}

/**
 * Workers return raw outputs, never verdicts. Only this parent-realm parser accepts
 * a token-bearing message, and only runCodeWithTests computes passed/success.
 */
function parseWorkerResult(
  value: unknown,
  executionToken: string,
  expectedTestCount: number,
): WorkerResultData | null {
  try {
    if (!isRecord(value) || value.executionToken !== executionToken) return null;
    if (!trustedArrayIsArray(value.output) || !trustedArrayIsArray(value.testOutputs)) return null;
    if (value.error !== undefined && typeof value.error !== 'string') return null;
    if (
      value.testOutputs.length !== expectedTestCount
      && !(value.error && value.testOutputs.length === 0)
    ) return null;

    const output: string[] = [];
    for (const line of value.output) {
      if (typeof line !== 'string') return null;
      output.push(line);
    }

    const testOutputs: WorkerTestOutput[] = [];
    for (const item of value.testOutputs) {
      if (!isRecord(item) || !trustedHasOwn.call(item, 'actual')) return null;
      if (item.error !== undefined && typeof item.error !== 'string') return null;
      testOutputs.push({
        actual: item.actual,
        ...(item.error !== undefined ? { error: item.error } : {}),
      });
    }

    return {
      output,
      testOutputs,
      ...(value.error !== undefined ? { error: value.error } : {}),
    };
  } catch {
    return null;
  }
}

function gradeWorkerResult(
  workerResult: WorkerResultData,
  testCases: TestCase[],
  allowUngraded = false,
): CodeExecutionResultData {
  const testResults: TestResult[] = [];
  let allPassed = testCases.length > 0 || allowUngraded;

  for (let i = 0; i < workerResult.testOutputs.length; i++) {
    const testOutput = workerResult.testOutputs[i];
    const testCase = testCases[i];
    let passed = false;
    let actual: unknown = testOutput.actual;
    let testError = testOutput.error;

    if (!testError) {
      try {
        // Both values have crossed structured clone into this trusted realm.
        passed = trustedStringify(actual) === trustedStringify(testCase.expected);
      } catch (error) {
        // BigInt and other non-JSON values followed the old grader's failure path.
        actual = null;
        testError = errorMessage(error);
      }
    } else {
      actual = null;
    }

    if (!passed) allPassed = false;
    testResults.push({
      description: testCase.description,
      passed,
      actual,
      expected: testCase.expected,
      ...(testCase.hidden !== undefined ? { hidden: testCase.hidden } : {}),
      ...(testError !== undefined ? { error: testError } : {}),
    });
  }

  const firstFailed = testResults.find((testResult) => testResult.error);
  const noTestCases = !workerResult.error && testCases.length === 0 && !allowUngraded;
  const missingFunction = workerResult.error?.startsWith('Fungsi "') === true;

  return {
    success: !workerResult.error && !noTestCases && allPassed && testResults.length === testCases.length,
    output: workerResult.output,
    testResults,
    ...(workerResult.error !== undefined ? { error: workerResult.error } : {}),
    ...(noTestCases
      ? { friendlyError: 'Level ini belum punya kasus uji, jadi jawabanmu tidak bisa dinilai.' }
      : missingFunction
        ? { friendlyError: `Pastikan kamu membuat fungsi dengan nama "${workerResult.error?.match(/^Fungsi "([^"]+)"/)?.[1] || 'solution'}" yang mengembalikan (return) nilai jawaban.` }
        : workerResult.error
          ? { friendlyError: translateJsError(workerResult.error) }
          : firstFailed
            ? { friendlyError: translateJsError(firstFailed.error || 'Runtime error') }
            : {}),
  };
}

export function translateJsError(err: Error | string): string {
  const msg = errorMessage(err);

  if (msg.includes('is not defined')) {
    const varName = msg.split(' ')[0];
    return `Variabel atau fungsi "${varName}" belum dibuat atau salah ketik. Periksa deklarasi (let/const/function).`;
  }
  if (msg.includes('Cannot read properties of undefined') || msg.includes('Cannot read property')) {
    return 'Mencoba membaca properti dari data yang bernilai undefined/kosong. Pastikan objek sudah memiliki nilai.';
  }
  if (msg.includes('is not a function')) {
    return 'Mencoba memanggil sesuatu yang bukan fungsi. Pastikan nama fungsi dan method sudah benar (misal: array.map).';
  }
  if (msg.includes('Unexpected token') || msg.includes('SyntaxError')) {
    return 'Ada kesalahan penulisan sintaks (tanda kurung, titik koma, atau kurung kurawal yang kurang/berlebih).';
  }
  if (msg.includes('Maximum call stack') || msg.includes('timeout') || msg.includes('timed out') || msg.includes('terlalu lama')) {
    return TIMEOUT_FRIENDLY_ERROR;
  }
  return `Error eksekusi: ${msg}`;
}

/**
 * Worker runner script executed inside an isolated thread/worker.
 * Sandboxes global scope by overriding window, document, localStorage to undefined.
 * Caps console logs to 200 items and 20 KB cumulative bytes.
 */
const WORKER_RUNNER_CORE = `
var apply = Reflect.apply;
var arrayIsArray = Array.isArray;
var arraySlice = Array.prototype.slice;
var arrayMap = Array.prototype.map;
var arrayPush = Array.prototype.push;
var objectJoin = Array.prototype.join;
var stringFn = String;
var objectStringify = JSON.stringify;
var jsonParse = JSON.parse;

function runSandboxed(payload, factory) {
  var testCases = payload.testCases || [];
  var functionName = payload.functionName || 'solution';
  var logs = [];
  var logBytes = 0;
  var MAX_LOGS = 200;
  var MAX_LOG_BYTES = 20 * 1024;

  function appendLog(prefix, args) {
    if (logs.length >= MAX_LOGS || logBytes >= MAX_LOG_BYTES) return;
    var parts = apply(arrayMap, args, [function(a) {
      try {
        return typeof a === 'object' ? objectStringify(a) : stringFn(a);
      } catch (e) {
        try { return stringFn(a); } catch (_) { return '[Objek tidak dapat ditampilkan]'; }
      }
    }]);
    var str = prefix + apply(objectJoin, parts, [' ']);

    if (logBytes + str.length > MAX_LOG_BYTES) {
      apply(arrayPush, logs, ['[Keluaran log dipotong karena melebihi batas 20 KB]']);
      logBytes = MAX_LOG_BYTES;
      return;
    }
    logBytes += str.length;
    apply(arrayPush, logs, [str]);
  }

  var capturedConsole = {
    log: function() { appendLog('', apply(arraySlice, arguments, [])); },
    warn: function() { appendLog('[WARN] ', apply(arraySlice, arguments, [])); },
    error: function() { appendLog('[ERROR] ', apply(arraySlice, arguments, [])); },
    info: function() { appendLog('[INFO] ', apply(arraySlice, arguments, [])); }
  };

  try {
    var targetFn = apply(factory, undefined, [
      capturedConsole, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined
    ]);

    if (typeof targetFn !== 'function' && !payload.allowUngraded) {
      return {
        executionToken: payload.executionToken,
        output: logs,
        testOutputs: [],
        error: 'Fungsi "' + functionName + '" tidak ditemukan di kodemu.'
      };
    }

    if (testCases.length === 0) {
      return { executionToken: payload.executionToken, output: logs, testOutputs: [] };
    }

    var testOutputs = [];
    for (var i = 0; i < testCases.length; i++) {
      var tc = testCases[i];
      try {
        var inputArgs = arrayIsArray(tc.input) ? tc.input : (tc.input !== undefined ? [tc.input] : []);
        var clonedArgs = jsonParse(objectStringify(inputArgs));
        var actual = apply(targetFn, undefined, clonedArgs);
        apply(arrayPush, testOutputs, [{ actual: actual }]);
      } catch (testErr) {
        var testErrMsg = testErr && testErr.message ? testErr.message : String(testErr);
        apply(arrayPush, testOutputs, [{ actual: null, error: testErrMsg }]);
      }
    }

    return { executionToken: payload.executionToken, output: logs, testOutputs: testOutputs };
  } catch (err) {
    var errMsg = err && err.message ? err.message : String(err);
    return {
      executionToken: payload.executionToken,
      output: logs,
      testOutputs: [],
      error: errMsg
    };
  }
}
`;

const BROWSER_WORKER_SCRIPT = `
(function() {
  var workerGlobal = self;
  var factoryCtor = Function;
  var postSandboxResult = workerGlobal.postMessage.bind(workerGlobal);
  var blockedGlobals = [
    'Function', 'eval', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport',
    'RTCPeerConnection', 'Worker', 'SharedWorker', 'BroadcastChannel',
    'importScripts', 'caches', 'indexedDB', 'localStorage', 'sessionStorage',
    'window', 'document', 'parent', 'top', 'opener', 'frames', 'process',
    'require', 'module'
  ];
  for (var i = 0; i < blockedGlobals.length; i++) {
    try {
      Object.defineProperty(workerGlobal, blockedGlobals[i], {
        value: undefined, writable: false, configurable: false
      });
    } catch (_) {}
  }
  var constructorPrototypes = [
    factoryCtor.prototype,
    Object.getPrototypeOf(async function() {}),
    Object.getPrototypeOf(function* () {}),
    Object.getPrototypeOf(async function* () {})
  ];
  for (var c = 0; c < constructorPrototypes.length; c++) {
    try {
      Object.defineProperty(constructorPrototypes[c], 'constructor', {
        value: undefined, writable: false, configurable: false
      });
    } catch (_) {}
  }
  try {
    Object.defineProperty(WorkerGlobalScope.prototype, 'fetch', {
      value: undefined, writable: false, configurable: false
    });
    Object.defineProperty(WorkerGlobalScope.prototype, 'importScripts', {
      value: undefined, writable: false, configurable: false
    });
  } catch (_) {}
  try {
    var navigatorPrototype = Object.getPrototypeOf(workerGlobal.navigator);
    Object.defineProperty(navigatorPrototype, 'sendBeacon', {
      value: undefined, writable: false, configurable: false
    });
  } catch (_) {}
  ${WORKER_RUNNER_CORE}
  workerGlobal.onmessage = function(e) {
    var wrappedCode =
      '"use strict";\\n' +
      'return (function(console, window, document, localStorage, sessionStorage, XMLHttpRequest, fetch, self, globalThis, parent, top, opener, frames, importScripts, WebSocket, EventSource) {\\n' +
      e.data.userCode + '\\n' +
      '  return ' + (e.data.allowUngraded
        ? '(typeof ' + e.data.functionName + ' !== "undefined" ? ' + e.data.functionName + ' : function() {})'
        : '(typeof ' + e.data.functionName + ' !== "undefined" ? ' + e.data.functionName + ' : null)') + ';\\n' +
      '});';
    var factory = factoryCtor(wrappedCode)();
    postSandboxResult(runSandboxed(e.data, factory));
  };
})();
`;

const NODE_WORKER_SCRIPT = `
const { workerData, parentPort } = require('node:worker_threads');
const vm = require('node:vm');
try {
  var context = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false }
  });
  var wrappedCode =
    '(function(console, window, document, localStorage, sessionStorage, XMLHttpRequest, fetch, self, globalThis, parent, top, opener, frames, importScripts, WebSocket, EventSource) {\\n' +
    '  "use strict";\\n' +
    workerData.userCode + '\\n' +
    '  return ' + (workerData.allowUngraded
      ? '(typeof ' + workerData.functionName + ' !== "undefined" ? ' + workerData.functionName + ' : function() {})'
      : '(typeof ' + workerData.functionName + ' !== "undefined" ? ' + workerData.functionName + ' : null)') + ';\\n' +
    '})';
  var source = ${JSON.stringify(WORKER_RUNNER_CORE)} + '\\n' +
    'var payload = ' + JSON.stringify(workerData) + ';\\n' +
    'var factory = ' + wrappedCode + ';\\n' +
    'runSandboxed(payload, factory);';
  var result = new vm.Script(source, { filename: 'kantorku-sandbox.js' })
    .runInContext(context, { timeout: Math.max(100, workerData.timeoutMs - 100) });
  parentPort.postMessage(result);
} catch (e) {
  parentPort.postMessage({
    executionToken: workerData.executionToken,
    output: [],
    testOutputs: [],
    error: e.message || String(e)
  });
}
`;

export function extractFunctionName(code: string): string | undefined {
  const match = code.match(/function\s+([a-zA-Z0-9_$]+)\s*\(/);
  return match ? match[1] : undefined;
}

export async function runCodeWithTests(
  userCode: string,
  testCases: TestCase[],
  functionNameToTest?: string,
  options: CodeExecutionOptions = {},
): Promise<CodeExecutionResult> {
  const targetFunctionName = functionNameToTest ? functionNameToTest.trim() : 'solution';
  const timeoutMs = Math.min(5000, Math.max(1000, Number(options.timeoutMs) || EXECUTION_TIMEOUT_MS));

  // 1. Strict function name validation to prevent code injection
  if (!VALID_IDENTIFIER_REGEX.test(targetFunctionName)) {
    return {
      success: false,
      output: [],
      testResults: [],
      error: 'Nama fungsi tidak valid.',
      friendlyError: 'Nama fungsi tidak valid. Hanya gunakan huruf, angka, underscore (_), atau dollar ($).',
      executionTimeMs: 0,
    };
  }

  if (containsDynamicImport(userCode)) {
    return {
      success: false,
      output: [],
      testResults: [],
      error: 'Dynamic import tidak diizinkan di sandbox.',
      friendlyError: 'Dynamic import tidak diizinkan karena dapat mengakses jaringan. Gunakan data yang tersedia di dalam kodemu.',
      executionTimeMs: 0,
    };
  }

  const startTime = performance.now();
  const payload = {
    userCode,
    testCases,
    functionName: targetFunctionName,
    executionToken: createExecutionToken(),
    allowUngraded: options.allowUngraded === true,
    timeoutMs,
  };

  // Determine environment: Browser Web Worker vs Node.js worker_threads
  const isBrowser = typeof window !== 'undefined' && typeof Worker !== 'undefined' && typeof Blob !== 'undefined';

  if (isBrowser) {
    return new Promise<CodeExecutionResult>((resolve) => {
      let blobUrl = '';
      let worker: Worker | null = null;
      let timer: any = null;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (worker) {
          try {
            worker.terminate();
          } catch {}
          worker = null;
        }
        if (blobUrl) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {}
          blobUrl = '';
        }
      };

      try {
        const blob = new Blob([BROWSER_WORKER_SCRIPT], { type: 'application/javascript' });
        blobUrl = URL.createObjectURL(blob);
        worker = new Worker(blobUrl);

        timer = setTimeout(() => {
          cleanup();
          resolve({
            success: false,
            output: [],
            testResults: [],
            error: `Execution timeout (exceeded ${timeoutMs}ms)`,
            friendlyError: TIMEOUT_FRIENDLY_ERROR,
            executionTimeMs: timeoutMs,
          });
        }, timeoutMs);

        worker.onmessage = (event) => {
          const res = parseWorkerResult(event.data, payload.executionToken, testCases.length);
          if (!res) return;
          cleanup();
          resolve({
            ...gradeWorkerResult(res, testCases, options.allowUngraded),
            executionTimeMs: Math.round(performance.now() - startTime),
          });
        };

        worker.onerror = (err) => {
          cleanup();
          resolve({
            success: false,
            output: [],
            testResults: [],
            error: err.message || 'Worker runtime error',
            friendlyError: translateJsError(err.message || 'Runtime error'),
            executionTimeMs: Math.round(performance.now() - startTime),
          });
        };

        worker.postMessage(payload);
      } catch (e: any) {
        cleanup();
        resolve({
          success: false,
          output: [],
          testResults: [],
          error: e?.message || String(e),
          friendlyError: translateJsError(e?.message || 'Inisialisasi worker gagal'),
          executionTimeMs: Math.round(performance.now() - startTime),
        });
      }
    });
  }

  // Node.js environment (e.g. tsx / node:test runner)
  return new Promise<CodeExecutionResult>(async (resolve) => {
    let worker: any = null;
    let timer: any = null;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (worker) {
        try {
          worker.terminate();
        } catch {}
        worker = null;
      }
    };

    try {
      // Dynamic import to prevent bundler errors in browser build
      const nodeWorkerModuleName = 'node:worker_threads';
      const { Worker } = await import(/* @vite-ignore */ nodeWorkerModuleName);

      worker = new Worker(NODE_WORKER_SCRIPT, {
        eval: true,
        workerData: payload,
      });

      timer = setTimeout(() => {
        cleanup();
        resolve({
          success: false,
          output: [],
          testResults: [],
          error: `Execution timeout (exceeded ${timeoutMs}ms)`,
          friendlyError: TIMEOUT_FRIENDLY_ERROR,
          executionTimeMs: timeoutMs,
        });
      }, timeoutMs);

      worker.on('message', (message: unknown) => {
        const res = parseWorkerResult(message, payload.executionToken, testCases.length);
        if (!res) return;
        cleanup();
        resolve({
          ...gradeWorkerResult(res, testCases, options.allowUngraded),
          executionTimeMs: Math.round(performance.now() - startTime),
        });
      });

      worker.on('error', (err: any) => {
        cleanup();
        resolve({
          success: false,
          output: [],
          testResults: [],
          error: err?.message || 'Worker thread error',
          friendlyError: translateJsError(err?.message || 'Thread error'),
          executionTimeMs: Math.round(performance.now() - startTime),
        });
      });
    } catch (e: any) {
      cleanup();
      resolve({
        success: false,
        output: [],
        testResults: [],
        error: e?.message || String(e),
        friendlyError: translateJsError(e?.message || 'Gagal menjalankan thread'),
        executionTimeMs: Math.round(performance.now() - startTime),
      });
    }
  });
}
