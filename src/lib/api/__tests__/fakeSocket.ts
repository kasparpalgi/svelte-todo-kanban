/** @file src/lib/api/__tests__/fakeSocket.ts */
// A WebSocket stand-in for the live socket tests: records every socket the code opens.
export class FakeSocket {
	static all: FakeSocket[] = [];
	static last = () => FakeSocket.all[FakeSocket.all.length - 1];
	/** Answer "ping" with "pong", as the Hub's auto-response does. */
	static pong = false;

	onopen: (() => void) | null = null;
	onmessage: ((event: { data: string }) => void) | null = null;
	onclose: (() => void) | null = null;
	sent: string[] = [];
	closed = false;
	readonly url: string;

	constructor(url: string | URL) {
		this.url = String(url);
		FakeSocket.all.push(this);
	}
	send(message: string) {
		this.sent.push(message);
		if (message === 'ping' && FakeSocket.pong) this.push('pong');
	}
	close() {
		this.closed = true;
	}

	// What the server or the network does to it.
	accept() {
		this.onopen?.();
	}
	push(data: string) {
		this.onmessage?.({ data });
	}
	drop() {
		this.closed = true;
		this.onclose?.();
	}
}
