export function webSocket(connect) {
  return class extends EventTarget {
    static open = new Set();

    /** The page goes away: its connections end and no event reaches it any more. */
    static unload() {
      for(const socket of this.open) {
        socket.readyState = 3;
        socket.peer.close();
      }
      this.open.clear();
    }

    readyState = 0;

    constructor(url, protocol) {
      super();
      this.url = url;
      this.protocol = protocol;
      this.constructor.open.add(this);
      this.peer = connect((bytes) => {
        const data = Uint8Array.from(bytes).buffer;
        queueMicrotask(() => {
          if(this.readyState === 1) this.dispatchEvent(new MessageEvent('message', {data}));
        });
      });
      queueMicrotask(() => {
        if(this.readyState !== 0) return;
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
      });
    }

    send(data) {
      if(!this.readyState) throw new DOMException('Connecting', 'InvalidStateError');
      if(this.readyState === 1) this.peer.receive(new Uint8Array(data));
    }

    close() {
      if(this.readyState >= 2) return;
      this.readyState = 2;
      this.peer.close();
      queueMicrotask(() => {
        if(!this.constructor.open.delete(this)) return;
        this.readyState = 3;
        this.dispatchEvent(new CloseEvent('close'));
      });
    }
  };
}
