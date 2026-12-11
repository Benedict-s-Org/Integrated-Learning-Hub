import { ChatProtocol, MessageProtocol } from "@voxelize/protocol";
type PerfField = string | number | boolean | null;
export declare function configurePerfLogging(isEnabled: boolean): void;
export declare function setPerfWorld(world: string): void;
export declare function isPerfLogging(): boolean;
export declare function createPerfTraceId(): string;
export declare function logPerf(event: string, fields?: Record<string, PerfField>): void;
export declare function stampChatPerf(chat: ChatProtocol): void;
export declare function logChatWireSend(message: MessageProtocol, byteSize: number): void;
export declare function annotateIncomingMessages(messages: MessageProtocol[], byteSizes: number[]): void;
export declare function logIncomingMessage(message: MessageProtocol): void;
export declare function logChatRendered(chat: ChatProtocol): void;
export {};
//# sourceMappingURL=perf.d.ts.map