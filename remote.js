/* Remote control link between kumanda.html and every screen.
 * A tiny MQTT 3.1.1-over-WebSocket client (no dependencies) talking to free public brokers.
 * The remote publishes the wanted state as a *retained* message, so a screen that opens later
 * still gets the current style. Screens use the first broker that answers; the remote publishes
 * to all of them, so the two never miss each other. */
(function (root) {
  'use strict';
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
  ];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(type, body) {
    const len = [];
    let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
    return new Uint8Array([type, ...len, ...body]);
  }

  class Link {
    // opts: { topic, brokers?, onState(obj), onStatus(connected, url) }
    constructor(opts) {
      this.topic = opts.topic;
      this.brokers = opts.brokers || BROKERS;
      this.onState = opts.onState || (() => {});
      this.onStatus = opts.onStatus || (() => {});
      this.bi = 0; this.fails = 0; this.ok = false; this.url = '';
      this.connect();
    }
    connect() {
      const url = this.brokers[this.bi % this.brokers.length];
      this.url = url;
      let ws;
      try { ws = new root.WebSocket(url, ['mqtt']); } catch (e) { this.bi++; return this.retry(); }
      ws.binaryType = 'arraybuffer';
      this.ws = ws; this.buf = new Uint8Array(0); this.ok = false;
      const guard = setTimeout(() => { if (!this.ok) try { ws.close(); } catch (e) { /* */ } }, 8000);
      ws.onopen = () => {
        const id = 'dpt-' + Math.random().toString(36).slice(2, 12);
        ws.send(packet(0x10, [...str('MQTT'), 4, 0x02, 0, 60, ...str(id)]));    // CONNECT, clean session, keepalive 60 s
      };
      ws.onmessage = ev => this.feed(new Uint8Array(ev.data));
      ws.onerror = () => {};
      ws.onclose = () => {
        clearTimeout(guard); clearInterval(this.ping);
        const was = this.ok; this.ok = false; this.onStatus(false, url);
        if (!was) this.bi++;                       // never got in: try the next broker
        this.retry();
      };
    }
    retry() {
      clearTimeout(this.rt);
      this.rt = setTimeout(() => this.connect(), Math.min(15000, 1000 * (1 + this.fails++)));
    }
    feed(chunk) {
      const b = new Uint8Array(this.buf.length + chunk.length);
      b.set(this.buf); b.set(chunk, this.buf.length);
      this.buf = b;
      for (;;) {
        if (this.buf.length < 2) return;
        let len = 0, mul = 1, i = 1, byte;
        do {
          if (i >= this.buf.length) return;
          byte = this.buf[i++]; len += (byte & 127) * mul; mul *= 128;
        } while (byte & 128);
        if (this.buf.length < i + len) return;
        this.handle(this.buf[0], this.buf.subarray(i, i + len));
        this.buf = this.buf.slice(i + len);
      }
    }
    handle(type, body) {
      const t = type & 0xF0;
      if (t === 0x20) {                                         // CONNACK
        if (body[1] !== 0) { try { this.ws.close(); } catch (e) { /* */ } return; }
        this.ok = true; this.fails = 0;
        this.ws.send(packet(0x82, [0, 1, ...str(this.topic), 0]));   // SUBSCRIBE qos 0
        this.ping = setInterval(() => { if (this.ws.readyState === 1) this.ws.send(new Uint8Array([0xC0, 0])); }, 30000);
        this.onStatus(true, this.url);
      } else if (t === 0x30) {                                  // PUBLISH
        const qos = (type >> 1) & 3;
        let i = 2 + ((body[0] << 8) | body[1]);
        if (qos) i += 2;
        if (i >= body.length) return;
        try { this.onState(JSON.parse(dec.decode(body.subarray(i)))); } catch (e) { /* not ours */ }
      }
    }
    publish(obj) {                                              // retained, qos 0
      if (!this.ok || this.ws.readyState !== 1) return false;
      this.ws.send(packet(0x31, [...str(this.topic), ...enc.encode(JSON.stringify(obj))]));
      return true;
    }
  }

  root.DPTRemote = { Link, BROKERS, topicFor: id => `dantatsu-party-tunnel/${id}/state` };
})(typeof window !== 'undefined' ? window : globalThis);
