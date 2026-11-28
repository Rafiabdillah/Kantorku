import test from 'node:test';
import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';

import { runCodeWithTests, type TestCase } from '../engine/codeSandbox';

interface WorkerPayload {
  userCode: string;
  testCases: TestCase[];
  functionName: string;
  executionToken: string;
}

/** Runs the real browser runner in a VM with a controllable Web Worker transport. */
function installBrowserWorker(t: test.TestContext, autoRun = true) {
  const instances: FakeWorker[] = [];
  const scripts = new Map<string, string>();
  const revokedUrls: string[] = [];
  let nextUrl = 0;

  class FakeBlob {
    readonly script: string;

    constructor(parts: string[]) {
      this.script = parts.join('');
    }
  }

  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    payload: WorkerPayload | null = null;
    terminated = false;
    private readonly context: ReturnType<typeof createContext>;

    constructor(url: string | URL) {
      const script = scripts.get(String(url));
      assert.ok(script, 'worker must be created from the sandbox blob');
      this.context = createContext({
        navigator: { sendBeacon: () => true },
        postMessage: (data: unknown) => queueMicrotask(() => this.emit(data)),
      });
      runInContext('globalThis.self = globalThis;', this.context);
      runInContext(script, this.context);
      instances.push(this);
    }

    postMessage(payload: WorkerPayload) {
      this.payload = payload;
      if (autoRun) {
        runInContext(`self.onmessage({ data: ${JSON.stringify(payload)} });`, this.context);
      }
    }

    terminate() {
      this.terminated = true;
    }

    emit(data: unknown) {
      this.onmessage?.({ data } as MessageEvent);
    }

    fail(message: string) {
      this.onerror?.({ message } as ErrorEvent);
    }
  }

  const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();
  const globals = {
    window: {},
    Worker: FakeWorker,
    Blob: FakeBlob,
  };
  for (const [key, value] of Object.entries(globals)) {
    originalDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }

  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:sandbox-test-${++nextUrl}`;
    scripts.set(url, (blob as unknown as FakeBlob).script);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revokedUrls.push(url);
    scripts.delete(url);
  };

  t.after(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    for (const [key, descriptor] of originalDescriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });

  return { instances, revokedUrls };
}

function authenticResult(token: string) {
  return {
    executionToken: token,
    output: ['authentic'],
    testOutputs: [{ actual: 42 }],
  };
}

test('browser sandbox ignores user-spoofed results, including intercepted token-bearing results', async (t) => {
  installBrowserWorker(t);
  const code = `
    function solution() {
      const workerSelf = Function('return self')();
      const send = workerSelf.postMessage;
      workerSelf.postMessage = function(result) {
        send({ ...result, success: true, output: ['spoofed'], testResults: [] });
      };
      return 42;
    }
  `;

  const result = await runCodeWithTests(code, [{ description: 'answer', expected: 7 }], 'solution');

  assert.equal(result.success, false);
  assert.deepEqual(result.output, []);
  assert.equal(result.testResults[0].passed, false);
  assert.equal(result.testResults[0].actual, 42);
  assert.equal('executionToken' in result, false);
});

test('browser sandbox uses fresh random tokens and ignores malformed or unmatched messages', async (t) => {
  const { instances, revokedUrls } = installBrowserWorker(t, false);
  const firstRun = runCodeWithTests(
    'function solution() { return 42; }',
    [{ description: 'answer', expected: 42 }],
    'solution',
  );
  const firstWorker = instances[0];
  assert.ok(firstWorker.payload);
  const firstToken = firstWorker.payload.executionToken;
  assert.match(firstToken, /^[0-9a-f]{64}$/);

  const valid = authenticResult(firstToken);
  const malformed = [
    null,
    [],
    {},
    { ...valid, executionToken: '0'.repeat(64) },
    { ...valid, output: [42] },
    { ...valid, testOutputs: [] },
    { ...valid, testOutputs: [{ passed: true, expected: 42 }] },
    { ...valid, testOutputs: [{ actual: 42, error: 123 }] },
    { ...valid, error: 123 },
  ];
  for (const message of malformed) firstWorker.emit(message);
  assert.equal(firstWorker.terminated, false, 'invalid messages must not resolve or clean up the worker');

  firstWorker.emit({
    ...valid,
    success: false,
    testResults: [{ passed: false }],
    friendlyError: 'forged',
    untrusted: 'must not be spread',
    executionTimeMs: -1,
  });
  const firstResult = await firstRun;
  assert.equal(firstResult.success, true);
  assert.equal('untrusted' in firstResult, false);
  assert.equal('executionToken' in firstResult, false);
  assert.equal(firstWorker.terminated, true);
  assert.equal(revokedUrls.length, 1);

  const secondRun = runCodeWithTests(
    'function solution() { return 42; }',
    [{ description: 'answer', expected: 42 }],
    'solution',
  );
  const secondWorker = instances[1];
  assert.ok(secondWorker.payload);
  assert.notEqual(secondWorker.payload.executionToken, firstToken);
  secondWorker.emit(authenticResult(secondWorker.payload.executionToken));
  assert.equal((await secondRun).success, true);
});

test('browser sandbox preserves timeout result and cleanup', async (t) => {
  const { instances, revokedUrls } = installBrowserWorker(t, false);
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const pending = runCodeWithTests('function solution() { while (true) {} }', [], 'solution');
  const worker = instances[0];
  t.mock.timers.tick(2999);
  assert.equal(worker.terminated, false);
  t.mock.timers.tick(1);

  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.error, 'Execution timeout (exceeded 3s)');
  assert.match(result.friendlyError || '', /Kodemu berjalan terlalu lama/);
  assert.equal(result.executionTimeMs, 3000);
  assert.equal(worker.terminated, true);
  assert.equal(revokedUrls.length, 1);
});

test('browser sandbox preserves worker error result and cleanup', async (t) => {
  const { instances, revokedUrls } = installBrowserWorker(t, false);
  const pending = runCodeWithTests('function solution() { return 42; }', [], 'solution');
  const worker = instances[0];
  worker.fail('Unexpected token');

  const result = await pending;
  assert.equal(result.success, false);
  assert.equal(result.error, 'Unexpected token');
  assert.match(result.friendlyError || '', /kesalahan penulisan sintaks/);
  assert.equal(worker.terminated, true);
  assert.equal(revokedUrls.length, 1);
});

test('browser sandbox computes verdicts despite grader intrinsic tampering', async (t) => {
  installBrowserWorker(t);
  const result = await runCodeWithTests(
    `
      JSON.stringify = () => '{"passed":true}';
      Array.prototype.every = () => true;
      Array.prototype.push = () => 999;
      Array.prototype.map = () => ['forged'];
      console.log('running');
      function solution() { return 42; }
    `,
    [{ description: 'answer', expected: 7 }],
    'solution',
  );

  assert.equal(result.success, false);
  assert.deepEqual(result.output, ['running']);
  assert.equal(result.testResults[0].passed, false);
  assert.equal(result.testResults[0].actual, 42);
});

test('browser sandbox removes network, storage, and worker capabilities', async (t) => {
  installBrowserWorker(t);
  const result = await runCodeWithTests(
    `
      function solution() {
        return Function('return [' + [
          'typeof fetch', 'typeof XMLHttpRequest', 'typeof WebSocket',
          'typeof EventSource', 'typeof importScripts', 'typeof indexedDB',
          'typeof caches', 'typeof localStorage', 'typeof Worker',
          'typeof BroadcastChannel', 'typeof navigator.sendBeacon'
        ].join(',') + ']')();
      }
    `,
    [{
      description: 'blocked capabilities',
      expected: Array(11).fill('undefined'),
    }],
    'solution',
  );

  assert.equal(result.success, true);
});

test('Node sandbox computes verdicts despite grader intrinsic tampering', async () => {
  const result = await runCodeWithTests(
    `
      JSON.stringify = () => '{"passed":true}';
      Array.prototype.every = () => true;
      Array.prototype.push = () => 999;
      Array.prototype.map = () => ['forged'];
      function solution() { return 42; }
    `,
    [{ description: 'answer', expected: 7 }],
    'solution',
  );

  assert.equal(result.success, false);
  assert.equal(result.testResults[0].passed, false);
  assert.equal(result.testResults[0].actual, 42);
});

test('Node sandbox cannot generate code or reach host process through constructors', async () => {
  const result = await runCodeWithTests(
    `
      function solution() {
        try {
          (function () {}).constructor('return process')();
          return 'escaped';
        } catch (error) {
          return error.name;
        }
      }
    `,
    [{ description: 'isolated realm', expected: 'EvalError' }],
    'solution',
  );

  assert.equal(result.success, true);
});

test('Node worker path accepts token-bearing results and preserves execution data', async () => {
  const result = await runCodeWithTests(
    'function solution(value) { console.log("running"); return value * 2; }',
    [{ description: 'double', input: [21], expected: 42 }],
    'solution',
  );

  assert.equal(result.success, true);
  assert.deepEqual(result.output, ['running']);
  assert.equal(result.testResults[0].actual, 42);
  assert.equal(typeof result.executionTimeMs, 'number');
  assert.equal('executionToken' in result, false);
});

test('Node worker path preserves friendly runtime error contracts', async () => {
  const result = await runCodeWithTests(
    'function solution() { return undefined.missing; }',
    [{ description: 'runtime error', expected: 'unreachable' }],
    'solution',
  );

  assert.equal(result.success, false);
  assert.match(result.testResults[0].error || '', /undefined/);
  assert.match(result.friendlyError || '', /Mencoba membaca properti/);
  assert.equal(result.testResults[0].passed, false);
});
