export declare class WebRTCConnection {
    private pc;
    private dc;
    private fragments;
    private nextMessageId;
    onMessage: ((data: ArrayBuffer) => void) | null;
    onOpen: (() => void) | null;
    onClose: (() => void) | null;
    get isConnected(): boolean;
    /**
     * Open the data channel for an already-registered session. `ticket` is the
     * same signed session credential the WebSocket upgrade carried; the server
     * derives the acting client id from it, so without one the offer is only
     * accepted on servers that trust client-chosen ids. `world` names which of
     * the client id's sockets the channel belongs to: one id may be in
     * several worlds at once, each socket with its own channel.
     */
    connect(serverUrl: string, clientId: string, ticket?: string | null, world?: string): Promise<void>;
    close(): void;
    private handleMessage;
}
//# sourceMappingURL=webrtc.d.ts.map