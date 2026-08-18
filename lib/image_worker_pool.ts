import assert from 'assert'
import {EventEmitter} from 'events';
import {setTimeout} from "timers";
import {assertTypeNever, followEvents} from './util';
import {Worker} from 'worker_threads';
import {WorkerRequest, WorkerResult, ResizeResult, ResizeRequest, isDetached} from './types';
import {Transferable} from "node:worker_threads";

type Timeout = ReturnType<typeof setTimeout>;

interface Task extends WorkerRequest {
  transferBuffer?: boolean;
  resolve: (resp: ResizeResult) => void;
  reject: (err: Error) => void;
}

export class ImageWorkerPool extends EventEmitter {
  protected readonly available: Worker[] = [];
  protected readonly taskMap = new Map<Worker, Task>();
  protected readonly timers = new Map<Worker, Timeout>();

  protected taskCounter = 0;
  protected workQueue: Task[] = [];

  constructor(
    protected workerCount: number,
    protected timeLimit = 3000,
    protected path = `${__dirname}/worker.js`,
  ) {
    super();
    assert(workerCount > 0);
    assert(timeLimit > 0);
    assert(this.runPool());
  }

  async convert(req: ResizeRequest, transferBuffer?: boolean): Promise<ResizeResult> {
    return new Promise((resolve, reject) => {
      this.workQueue.push({taskId: this.taskCounter++, resolve, reject, req, transferBuffer});
      this.emit('task-added');
    });
  }

  protected async runPool() {
    let workersStarted = 0;

    for await (const [name] of followEvents(this,'worker-died', 'worker-free', 'task-added')) {
      switch (name) {
        case 'worker-died':
          assert(this.runWorker());
          break;

        case 'worker-free':
        case 'task-added':
          // lazy start workers
          if (!this.available.length && workersStarted < this.workerCount) {
            workersStarted++;
            assert(this.runWorker());
          }

          while (this.available.length && this.workQueue.length) {
            const task = this.workQueue.shift()!;
            const {taskId, req} = task;
            if (isDetached(req.input)) {
              // Reject if the request input is unreadable because the underlying storage was
              // previously transferred to a worker. This might happen if a caller re-tries a
              // request that used the transferBuffer option.
              // TODO: consider using an internal class hierarchy in a future release.
              task.reject(new Error('Request input is detached (previously transferred)'));
              continue;
            }

            const transferList: Transferable[] = [];
            if (task.transferBuffer) {
              const {input} = task.req;
              if (input instanceof ArrayBuffer) {
                transferList.push(input);
              } else if (input instanceof Uint8Array && input.buffer instanceof ArrayBuffer) {
                if (input.length === input.buffer.byteLength) {
                  transferList.push(input.buffer);
                } else {
                  // Skip transfer for Uint8Array with a buffer of anything other than an exactly sized ArrayBuffer.
                }
              } else {
                task.reject(new Error(`When using transferBuffer, input must be ArrayBuffer or ArrayBuffer-backed Uint8Array (got ${input?.constructor?.name})`));
                continue;
              }
            }

            const worker = this.available.pop()!;
            try {
              worker.postMessage({taskId, req}, transferList);
            } catch (postMsgError) {
              task.reject(postMsgError instanceof Error ? postMsgError : new Error(String(postMsgError)));
              this.available.push(worker);
              this.emit('worker-free');
              continue;
            }
            this.taskMap.set(worker, task);

            if (Number.isFinite(this.timeLimit))
              this.timers.set(worker, setTimeout(() => {
                task.reject(new Error(`Task took too long`));
                this.taskMap.delete(worker);
                worker.terminate();
              }, this.timeLimit));
          }
          break;

        default:
          assertTypeNever(name); // unreachable
      }
    }
  }

  protected async runWorker() {
    const worker = new Worker(this.path);
    for await (const [name, ...args] of followEvents(worker,'error', 'message', 'online', 'exit')) {
      const task = this.taskMap.get(worker);
      const timer = this.timers.get(worker);
      if (timer)
        clearTimeout(timer);

      this.timers.delete(worker);

      switch (name) {
        case 'online':
          this.available.push(worker);
          this.emit('worker-free');
          break;

        case 'message':
          const [result] = args as [WorkerResult];
          if (!task || result.taskId !== task.taskId) {
            // This could theoretically happen due to a race with the task timeout.
            break;
          }

          this.taskMap.delete(worker);
          assert.strictEqual(result.taskId, task.taskId);
          assert(result.err || result.res);

          if (result.err)
            task.reject(result.err);
          else
            task.resolve(result.res!);

          if (result.fatal) {
            await worker.terminate();
            break;
          } else {
            this.available.push(worker);
            this.emit('worker-free');
          }
          break;

        case 'error':
          const [err] = args as [Error];
          if (task) {
            this.taskMap.delete(worker);
            task.reject(err);
          } else {
            // A worker error without a task is theoretically possible due to a race with the task timeout.
            // It should be safe to ignore the error since it won't affect a result, and we're terminating the worker anyway.
          }

          const i = this.available.indexOf(worker);
          if (i >= 0) this.available.splice(i, 1);

          await worker.terminate();
          break;

        case 'exit':
          this.emit('worker-died');
          break;

        default:
          assertTypeNever(name); // unreachable
      }
    }
  }
}
