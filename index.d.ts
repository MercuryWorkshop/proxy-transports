/** In the order they are sent, names as written. Values are bytes, one character each, as `fetch` gives them. */
export type RawHeaders = [name: string, value: string][];

/** Loading (wasm, a connection to the proxy) is the transport's own business: both calls wait for it. */
export interface ProxyTransport {
	/** Resolves once the headers are here, whatever the status. Never follows a redirect. Rejects if there is no answer. */
	request(request: TransportRequest): Promise<TransportResponse>;
	/** Resolves once the WebSocket is open. Rejects if it never opens. */
	connect(request: TransportSocketRequest): Promise<TransportSocket>;
}

export interface TransportRequest {
	url: URL;
	method: string;
	/** Sent as they are. What is missing here and needed on the wire, like `Host`, is the transport's to add. */
	headers: RawHeaders;
	body: ArrayBuffer | null;
	/** Aborted: reject, or error the body if it has begun, and stop the transfer. */
	signal?: AbortSignal;
}

export interface TransportResponse {
	status: number;
	statusText: string;
	/** A repeated header is repeated here. */
	headers: RawHeaders;
	/** Decoded, whatever `content-encoding` says. Errors if the connection is cut before the end. Cancelling it stops the transfer. */
	body: ReadableStream<Uint8Array> | null;
}

export interface TransportSocketRequest {
	url: URL;
	protocols: string[];
	headers: RawHeaders;
	/** Aborted before the socket is open: reject, and give up on it. Nothing after that. */
	signal?: AbortSignal;
}

export interface TransportSocket {
	/** The subprotocol and the extensions the server chose, or "". */
	protocol: string;
	extensions: string;
	/** The headers the server answered the handshake with, if the transport can see them. `Set-Cookie` is one. */
	headers?: RawHeaders;
	/** Every message from the first on. Ends when the socket does, and never errors: that would drop the messages not read yet. */
	messages: ReadableStream<string | ArrayBuffer>;
	/** Resolves once the message has left, in the order of the calls. Rejects if it can't any more. */
	send(message: string | ArrayBuffer): Promise<void>;
	/** Starts the closing handshake, after everything sent so far. */
	close(code: number, reason: string): void;
	/**
	 * Resolves once, when the socket has ended, and never rejects:
	 * - the code and reason of the server's close frame;
	 * - 1005 if it had none, or the transport can't tell;
	 * - 1006 if the connection was lost.
	 *
	 * Read `messages` to the end first: there can still be some.
	 */
	closed: Promise<{ code: number; reason: string }>;
}
