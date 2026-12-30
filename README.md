# Proxy Transports

A universal interface for designing "transports", i.e. ways of sending https+wss traffic from the browser through a proxy.

This package is only types. The interface, and what a transport must do, is in [`index.d.ts`](index.d.ts).

## Writing a transport

```ts
import type {
	ProxyTransport,
	RawHeaders,
	TransportRequest,
	TransportResponse,
	TransportSocket,
	TransportSocketRequest,
} from "@mercuryworkshop/proxy-transports";

/**
 * No proxy at all: the browser's own `fetch` and `WebSocket`. It shows the
 * shape and is no use beyond that: CORS applies, `fetch` hides redirects, and
 * a `WebSocket` takes no headers.
 */
export class DirectTransport implements ProxyTransport {
	async request(request: TransportRequest): Promise<TransportResponse> {
		const { url, method, headers, body, signal } = request;
		const response = await fetch(url, {
			method,
			headers,
			body,
			signal,
			redirect: "manual",
		});
		const { status, statusText } = response;
		const answered: RawHeaders = [];
		response.headers.forEach((value, name) => answered.push([name, value]));
		return { status, statusText, headers: answered, body: response.body };
	}

	connect(request: TransportSocketRequest): Promise<TransportSocket> {
		const { url, protocols, signal } = request;
		return new Promise((resolve, reject) => {
			signal?.throwIfAborted();
			const socket = new WebSocket(url, protocols);
			socket.binaryType = "arraybuffer";

			let messages!: ReadableStreamDefaultController<string | ArrayBuffer>;
			const readable = new ReadableStream<string | ArrayBuffer>({
				start: (controller) => void (messages = controller),
			});
			const closed = new Promise<{ code: number; reason: string }>((ended) => {
				socket.onclose = ({ code, reason }) => {
					messages.close();
					ended({ code, reason });
					// does nothing if it has opened
					reject(new Error("the socket never opened"));
				};
			});
			socket.onmessage = ({ data }) => messages.enqueue(data);
			socket.onopen = () => {
				signal?.removeEventListener("abort", giveUp);
				resolve({
					protocol: socket.protocol,
					extensions: socket.extensions,
					messages: readable,
					send: async (message) => {
						if (socket.readyState !== WebSocket.OPEN) {
							throw new Error("the socket is closed");
						}
						socket.send(message);
					},
					close: (code, reason) => socket.close(code, reason),
					closed,
				});
			};
			const giveUp = () => {
				reject(signal!.reason);
				socket.close();
			};
			signal?.addEventListener("abort", giveUp);
		});
	}
}
```

## Coming from 1.x

| 1.x | 2.0 |
| --- | --- |
| `request(url, method, body, headers, signal)` | `request({ url, method, headers, body, signal })` |
| `connect(url, protocols, headers, onopen, onmessage, onclose, onerror)` | `await connect({ url, protocols, headers, signal })` |
| `onopen(protocol, extensions)` | `connect` resolves with `protocol` and `extensions` |
| nothing | `headers` on the socket: the handshake's response headers, if the transport can see them |
| `onerror` or `onclose` before the socket opened | `connect` rejects |
| `onmessage(data)` | `messages`, a stream |
| `onclose(code, reason)` | `messages` ends and `closed` resolves |
| `onerror` once the socket was open | the same, with code `1006` |
| `const [send, close] = connect(…)` | `send` and `close` on the socket; `send` returns a promise |
| `init()`, `ready` | gone: `request` and `connect` wait until the transport has loaded |
| a body of any kind | a request's is an `ArrayBuffer` or `null`, a response's a `ReadableStream` or `null` |
| `TransferrableResponse` | `TransportResponse` |
| `BareCompatibleClient`, `BareResponse` | gone: call the transport |
| `BareCompatibleWebSocket` | gone: use what `connect` resolves with |

Successor to [bare-mux](https://github.com/MercuryWorkshop/bare-mux)
