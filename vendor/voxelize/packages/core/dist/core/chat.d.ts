import { ChatHistoryPage, ChatProtocol, MessageProtocol } from "@voxelize/protocol";
import { z, ZodObject, ZodTypeAny } from "zod";
import { NetIntercept } from "./network";
/**
 * Options for adding a command.
 */
export type TabCompleteContext = {
    args: Record<string, string>;
};
export type CommandOptions<T extends ZodObject<Record<string, ZodTypeAny>> = ZodObject<Record<string, never>>> = {
    description: string;
    category?: string;
    aliases?: string[];
    flags?: string[];
    args?: T;
    tabComplete?: Partial<Record<keyof z.infer<T>, (currentValue: string, context: TabCompleteContext) => string[]>>;
    isHidden?: boolean;
    isTabCompletePreFiltered?: boolean;
};
/**
 * Information about a command including its processor and documentation.
 */
export type CommandInfo<T extends ZodObject<Record<string, ZodTypeAny>> = ZodObject<Record<string, never>>> = {
    process: (args: z.infer<T>) => void;
    description: string;
    category?: string;
    aliases: string[];
    flags: string[];
    args: T;
    tabComplete: Partial<Record<string, (currentValue: string, context: TabCompleteContext) => string[]>>;
    isHidden: boolean;
    isTabCompletePreFiltered: boolean;
};
/**
 * Metadata extracted from a Zod schema for UI purposes.
 */
export type ArgMetadata = {
    name: string;
    type: "string" | "number" | "enum" | "boolean";
    required: boolean;
    options?: string[];
    defaultValue?: string | number | boolean;
    tabComplete?: (currentValue: string, context: TabCompleteContext) => string[];
};
/** Method a client calls for an older page of the world's chat history. */
export declare const CHAT_HISTORY_METHOD = "vox-builtin:chat-history";
/** Lines one history page asks for by default (the server caps it at 100). */
export declare const CHAT_HISTORY_PAGE_SIZE = 50;
/**
 * A page of the world's chat history as the chat hands it to `onHistory`.
 * `isJoin` marks the replay that came with a (re)join; the rest answer
 * `requestHistory`.
 */
export type ChatHistoryUpdate = ChatHistoryPage & {
    isJoin: boolean;
    /** The line the page was asked to end before; absent on a join replay. */
    before?: number;
};
/**
 * Schema for commands that take a free-form string input.
 * Use this for commands that need the raw rest string.
 */
export declare const restArgsSchema: z.ZodObject<{
    rest: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    rest?: string;
}, {
    rest?: string;
}>;
/**
 * A network interceptor that gives flexible control over the chat feature of
 * the game. This also allows for custom commands to be added.
 *
 * # Example
 * ```ts
 * const chat = new VOXELIZE.Chat();
 *
 * // Listen to incoming chat messages.
 * chat.onChat = (chat: ChatMessage) => {
 *   console.log(chat);
 * };
 *
 * // Sending a chat message.
 * chat.send({
 *   type: "CLIENT",
 *   sender: "Mr. Robot",
 *   body: "Hello world!",
 * });
 *
 * // Register to the network.
 * network.register(chat);
 * ```
 *
 * ![Chat](/img/docs/chat.png)
 *
 * @category Core
 */
export declare class Chat<T extends ChatProtocol = ChatProtocol> implements NetIntercept {
    /**
     * A list of commands added by `addCommand`.
     */
    private commands;
    /**
     * An array of network packets that will be sent on `network.flush` calls.
     *
     * @hidden
     */
    packets: MessageProtocol[];
    /**
     * The symbol that is used to trigger commands.
     */
    private _commandSymbol;
    private _commandSymbolCode;
    private fallbackCommand;
    /**
     * The history replay of the latest (re)join, kept so a listener attached
     * after the INIT arrived can still read it.
     */
    joinHistory: ChatHistoryUpdate | null;
    /** The `before` of the page request in flight, if any, and when it left. */
    private pendingHistoryBefore;
    private pendingHistoryAt;
    /**
     * Called with every page of the world's chat history: the replay a
     * (re)join brings, then each page `requestHistory` asks for. Those lines
     * never pass through `onChat`, so nothing a live line triggers (speech
     * bubbles, client actions in its metadata) runs again for them.
     */
    onHistory?: (update: ChatHistoryUpdate) => void;
    /**
     * Ask the server for up to `limit` lines older than `before` (a line's
     * `seq`). One request is in flight at a time; returns whether this one was
     * queued.
     */
    requestHistory(before: number, limit?: number): boolean;
    /** Whether a history page request is waiting for its answer. */
    get isHistoryPending(): boolean;
    /**
     * Send a chat to the server.
     *
     * @param chat The chat message to send.
     */
    send(chat: T): void;
    private splitQuotedTokens;
    private parseArgs;
    private formatCommandError;
    onChat: (chat: T) => void;
    private static readonly emptySchema;
    /**
     * Add a command to the chat system. Commands are case sensitive.
     *
     * @param trigger - The text to trigger the command, needs to be one single word without spaces.
     * @param process - The process run when this command is triggered, receives parsed typed args.
     * @param options - Configuration for the command including Zod schema for args.
     */
    addCommand<T extends ZodObject<Record<string, ZodTypeAny>> = ZodObject<Record<string, never>>>(trigger: string, process: (args: z.infer<T>) => void, options: CommandOptions<T>): () => void;
    /**
     * Remove a command from the chat system. Case sensitive.
     *
     * @param trigger - The trigger to remove.
     */
    removeCommand(trigger: string): boolean;
    /**
     * The network intercept implementation for chats.
     *
     * DO NOT CALL THIS METHOD OR CHANGE IT UNLESS YOU KNOW WHAT YOU ARE DOING.
     *
     * @hidden
     * @param message The message to intercept.
     */
    onMessage: (message: MessageProtocol) => void;
    /**
     * The symbol that is used to trigger commands.
     */
    get commandSymbol(): string;
    get commandSymbolCode(): string;
    /**
     * Set a fallback command to be executed when no matching command is found.
     *
     * @param fallback - The fallback command processor.
     */
    setFallbackCommand(fallback: (rest: string) => void): void;
    private isOptionalSchema;
    private isEnumSchema;
    private isNumberSchema;
    private isBooleanSchema;
    private hasDefault;
    private getDefaultValue;
    private extractArgMetadata;
    /**
     * Get all registered commands with their documentation.
     * This filters out aliases and returns only the primary command triggers.
     *
     * @returns An array of command triggers with their descriptions, categories, aliases, and arg schemas.
     */
    getAllCommands(): Array<{
        trigger: string;
        description: string;
        category?: string;
        aliases: string[];
        flags: string[];
        args: ArgMetadata[];
        isTabCompletePreFiltered: boolean;
    }>;
}
//# sourceMappingURL=chat.d.ts.map