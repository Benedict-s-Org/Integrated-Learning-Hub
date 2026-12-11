/**
 * A worker pool job is queued to a worker pool and is executed by a worker.
 */
export type WorkerPoolJob = {
    /**
     * A JSON serializable object that is passed to the worker.
     */
    message: any;
    /**
     * Any array buffers (transferable) that are passed to the worker.
     */
    buffers?: Transferable[];
    /**
     * A callback that is called when the worker has finished executing the job.
     *
     * @param value The result of the job.
     */
    resolve: (value: any) => void;
    /**
     * Milliseconds this job may run before its worker is presumed dead. A
     * worker that OOMs mid-job dies without any error event, which used to
     * leave the slot occupied and the job unresolved forever (frozen
     * lighting/meshing). On timeout the worker is replaced and the job
     * resolves `null`.
     */
    timeoutMs?: number;
};
/**
 * Parameters to create a worker pool.
 */
export type WorkerPoolOptions = {
    /**
     * The maximum number of workers to create. Defaults to `8`.
     */
    maxWorker: number;
    /**
     * The name prefix for workers in this pool. Workers will be named
     * `{name}-0`, `{name}-1`, etc. Shows up in DevTools for debugging.
     */
    name?: string;
    /**
     * Jobs allowed to wait for a free worker before the oldest are shed
     * (resolved `null`, exactly like a dead worker). Left undefined the queue
     * is unbounded, which is only safe when the caller gates dispatch on
     * {@link WorkerPool.availableCount}: every queued job holds its serialized
     * payload alive, so a caller that enqueues faster than workers drain turns
     * the queue into an unbounded allocation. Opt in only from callers that
     * treat a `null` result as a retryable failure.
     */
    maxQueuedJobs?: number;
    /**
     * The `type` of the message a worker posts once its start-up has finished,
     * for workers whose start-up is asynchronous (a wasm module instantiating
     * on `init`). Until a worker has posted it the pool hands it no job, a
     * replacement included, and a job's reply is never mistaken for it.
     * Without it a worker takes jobs as soon as it exists.
     */
    readyMessageType?: string;
};
/**
 * A pool of web workers that can be used to execute jobs. The pool will create
 * workers up to the maximum number of workers specified in the options.
 * When a job is queued, the pool will find the first available worker and
 * execute the job. If no workers are available, the job will be queued until
 * a worker becomes available.
 */
export declare class WorkerPool {
    Proto: new (options?: WorkerOptions) => Worker;
    options: WorkerPoolOptions;
    /**
     * The queue of jobs that are waiting to be executed.
     */
    queue: WorkerPoolJob[];
    /**
     * Total bytes of transferable payloads sitting in the queue, waiting for
     * a free worker. A sustained climb here means jobs are being enqueued
     * (with their serialized copies) faster than workers drain them.
     */
    get queuedBytes(): number;
    /**
     * A static count of working web workers across all worker pools.
     */
    static WORKING_COUNT: number;
    /**
     * The list of workers in the pool.
     */
    private workers;
    /**
     * The list of available workers' indices, the one released last first.
     */
    private available;
    /**
     * How to drop each job a worker is running now, for {@link terminate}:
     * its watchdog is a timer, and a timer left armed past the pool's end
     * kept the job's caller (and everything it closes over) alive until it
     * fired.
     */
    private inFlight;
    /**
     * Whether each slot's worker has finished starting (see
     * {@link WorkerPoolOptions.readyMessageType}); one still starting is in
     * neither `available` nor flight.
     */
    private isReady;
    /**
     * Broadcast messages (worker init/registry state), replayed onto
     * replacement workers so a swapped-in worker is indistinguishable from
     * the original.
     */
    private broadcastMessages;
    /**
     * Create a new worker pool.
     *
     * @param Proto The worker class to create.
     * @param options The options to create the worker pool.
     */
    constructor(Proto: new (options?: WorkerOptions) => Worker, options?: WorkerPoolOptions);
    /**
     * Puts a slot's worker into `available` once it posts the ready message.
     * The slot is out of flight by then: a replacement is swapped in by a job's
     * own settling, whose cleanup leaves a starting worker's slot alone.
     */
    private joinWhenReady;
    /**
     * Append a new job to be executed by a worker.
     *
     * @param job The job to queue.
     */
    addJob: (job: WorkerPoolJob) => void;
    /**
     * Drop every job still waiting for a worker, resolving each `null`. Used to
     * release the serialized payloads parked in the queue when the renderer is
     * under memory pressure; in-flight jobs are left alone.
     *
     * @returns The number of jobs dropped.
     */
    drainQueue: () => number;
    private shedJobs;
    postMessage: (message: any, buffers?: Transferable[]) => void;
    terminate: () => void;
    /**
     * Process the queue of jobs. This is called when a worker becomes available or
     * when a new job is added to the queue.
     */
    private process;
    private replaceWorker;
    /**
     * Whether or not are there no available workers.
     */
    get isBusy(): boolean;
    /**
     * The number of workers that are simultaneously working.
     */
    get workingCount(): number;
    /**
     * The number of workers that are available to take jobs.
     */
    get availableCount(): number;
}
//# sourceMappingURL=worker-pool.d.ts.map