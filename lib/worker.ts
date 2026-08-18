import assert from 'assert';
import {isMainThread, parentPort} from 'worker_threads';
import {eachEvent} from "./util";
import type {ResizeResult, WorkerRequest} from './types';

function isRequest(value: unknown): value is WorkerRequest {
  return Boolean(value && typeof value === 'object' && 'taskId' in value && 'req' in value);
}

async function workerMain() {
  assert(parentPort && !isMainThread);
  const tasks = eachEvent(parentPort, 'message');
  const {convert} = await import('../wasm/nail_salon.js');

  for await (const [task] of tasks) {
    assert(isRequest(task));

    const {taskId, req} = task;

    let res: ResizeResult | undefined;
    try {
      res = convert(req);
      assert(res && res.output.buffer instanceof ArrayBuffer);
      parentPort.postMessage({taskId, res}, [res.output.buffer]);
    } catch (err) {
      // Notify the parent of errors which should trigger a worker restart
      const fatal = err instanceof WebAssembly.RuntimeError;
      parentPort.postMessage({taskId, err: new Error(String(err)), fatal});
    }
  }
}

if (!isMainThread && require.main === module)
  workerMain();
