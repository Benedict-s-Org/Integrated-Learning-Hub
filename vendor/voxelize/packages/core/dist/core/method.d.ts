import { MessageProtocol } from "@voxelize/protocol";
import { NetIntercept } from "./network";
/**
 * The reply a server sends when the world a call reached has no handler
 * under its name: `{ method, world, handledBy? }`, where `handledBy` names
 * the worlds on the same server that do handle it.
 */
export declare const UNHANDLED_METHOD_REPLY = "vox-builtin:unhandled-method";
/**
 * The reply a server sends when a call reached the world and did nothing:
 * the world's guard refused it, or its handler turned it down or panicked.
 * `{ method, world, reason }`.
 */
export declare const METHOD_REJECTED_REPLY = "vox-builtin:method-rejected";
export declare const DEFAULT_METHOD_CONFIRM_TIMEOUT_MS = 5000;
/**
 * What the server did with one call, as {@link Method.confirm} found out.
 *
 * - `ran`: a handler ran it and did not turn it down. Whatever the handler
 *   does later (a spawn, a remesh) is not covered.
 * - `unhandled`: the world has no handler under that name. `handledBy` lists
 *   the worlds on the same server that do, or is `null` when the server
 *   keeps no index of them.
 * - `rejected`: the world's guard refused it, or its handler turned it down
 *   or panicked; `reason` says which and why.
 * - `unanswered`: the server did not answer within the wait (a dropped
 *   socket, a stalled world). The call may or may not have run.
 */
export type MethodOutcome = {
    kind: "ran";
} | {
    kind: "unhandled";
    world: string;
    handledBy: string[] | null;
} | {
    kind: "rejected";
    world: string;
    reason: string;
} | {
    kind: "unanswered";
    waitedMs: number;
};
/**
 * A caller for a method on the server.
 *
 * TODO-DOC
 *
 * # Example
 * ```ts
 * const method = new VOXELIZE.Method();
 *
 * // Register the method caller with the network.
 * network.register(method);
 *
 * // Call a method on the server.
 * method.call("my-method", { hello: "world" });
 * ```
 */
export declare class Method implements NetIntercept {
    packets: MessageProtocol<any, any, any, any>[];
    private confirms;
    private confirmCount;
    /**
     * Create a method caller that can be used to call a method on the server.
     *
     * @hidden
     */
    constructor();
    /**
     * Call a defined method on the server.
     *
     * @param name The name of the method to call.
     * @param payload The JSON serializable payload to send to the server.
     * @returns The queued packet. Callers that must know whether the command
     *   actually left the client can flush the network and then check the
     *   packet's absence from both this intercept's `packets` queue and
     *   `Network.isPacketPendingSend`.
     */
    call: (name: string, payload?: any) => MessageProtocol<any, any, any, any>;
    /**
     * Call a method and find out what the server did with it. The call goes
     * out between two pings: the server handles one client's messages in
     * order, so a reply about the call ({@link UNHANDLED_METHOD_REPLY},
     * {@link METHOD_REJECTED_REPLY}) lands between the two pongs, and a call
     * that drew no reply by the second pong ran.
     *
     * Needs this caller registered with the network, and goes out on the next
     * flush like any call.
     */
    confirm: (name: string, payload?: any, options?: {
        timeoutMs?: number;
    }) => {
        packet: MessageProtocol<any, any, any, any>;
        outcome: Promise<MethodOutcome>;
    };
    onMessage: (message: MessageProtocol<any, any, any, any>) => void;
    private ping;
    private settle;
}
//# sourceMappingURL=method.d.ts.map