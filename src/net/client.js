/** WebSocket link to server/server.mjs (same host, path /sb/ws). Tracks the round trip for time sync. */
export class NetClient {
  constructor(url = NetClient.defaultUrl()) {
    this.url = url;
    this.ws = null;
    this.handlers = {};
    this.rtt = 0; // ms, smoothed
    this.pingTimer = 0;
  }

  static defaultUrl() {
    const custom = new URLSearchParams(location.search).get('server');
    if (custom) return custom;
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/sb/ws`;
  }

  get open() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  connect(timeout = 6000) {
    if (this.open) return Promise.resolve();
    this.close();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('timeout'));
      }, timeout);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        // The server uses our round trip to pick the match's input delay
        this.pingTimer = setInterval(() => this.send({ t: 'ping', ts: performance.now(), rtt: Math.round(this.rtt) }), 1000);
        this.send({ t: 'ping', ts: performance.now() });
        resolve();
      });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('connect failed'));
      });
      ws.addEventListener('close', () => {
        clearInterval(this.pingTimer);
        if (this.ws === ws) this.emit({ t: 'closed' });
      });
      ws.addEventListener('message', (e) => {
        let msg;
        try {
          msg = JSON.parse(e.data);
        } catch {
          return;
        }
        if (msg.t === 'pong') {
          const sample = performance.now() - msg.ts;
          this.rtt = this.rtt ? this.rtt * 0.8 + sample * 0.2 : sample;
        }
        this.emit(msg);
      });
    });
  }

  on(type, fn) {
    this.handlers[type] = fn;
  }

  emit(msg) {
    this.handlers[msg.t]?.(msg);
  }

  send(msg) {
    if (this.open) this.ws.send(JSON.stringify(msg));
  }

  close() {
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close();
    } catch {}
  }
}
