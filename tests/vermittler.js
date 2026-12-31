// Vermittler im Speicher für die Tests: spricht genug MQTT, um Nachrichten zu verteilen. drop(n) verschluckt Nachrichten.
export class Broker {
  constructor() { this.links = new Set(); this.log = []; this.lose = () => false; this.down = false; }
  // send und close gehören zur Gegenstelle. Zurück kommt, was mit jedem Paket des Clients zu tun ist.
  link(send, close) {
    const link = { send, close, topic: null };
    this.links.add(link);
    return {
      data: (raw) => {
        const b = Buffer.from(raw);
        const type = b[0] >> 4;
        let at = 1;
        while (b[at++] > 127);
        if (type === 1) send(Buffer.from([0x20, 2, 0, 0]));
        if (type === 8) { const n = b.readUInt16BE(at + 2); link.topic = b.toString('utf8', at + 4, at + 4 + n); send(Buffer.from([0x90, 3, b[at], b[at + 1], 0])); }
        if (type === 12) send(Buffer.from([0xd0, 0]));
        if (type === 3) {
          const topic = b.toString('utf8', at + 2, at + 2 + b.readUInt16BE(at));
          this.log.push({ topic, data: b });
          if (!this.lose(topic)) for (const l of this.links) if (l.topic === topic) l.send(b);
        }
      },
      gone: () => this.links.delete(link),
    };
  }
  cut() { for (const l of [...this.links]) l.close(); }
}
// Ersetzt WebSocket in Node.
export const socketFor = (brokers) => class {
  constructor(url) {
    const broker = brokers[url];
    setTimeout(() => {
      if (!broker || broker.down) { this.onclose?.(); return; }
      this.wire = broker.link((b) => setTimeout(() => this.onmessage?.({ data: new Uint8Array(b).buffer }), 1), () => { this.wire.gone(); this.onclose?.(); });
      this.onopen?.();
    }, 1);
  }
  send(data) { if (!this.wire) throw new Error('zu'); this.wire.data(data); }
  close() { this.wire?.gone(); }
};
