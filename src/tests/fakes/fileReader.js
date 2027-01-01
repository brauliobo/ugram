/** `FileReader` of the File API for Node's blobs, which jsdom's own reader refuses. */
export class FileReader extends EventTarget {
  readyState = 0;
  result = null;

  readAsArrayBuffer(blob) {
    this.read(blob, (buffer) => buffer);
  }

  readAsText(blob) {
    this.read(blob, (buffer) => new TextDecoder().decode(buffer));
  }

  readAsDataURL(blob) {
    this.read(blob, (buffer) => `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`);
  }

  async read(blob, convert) {
    this.readyState = 1;
    this.result = convert(await blob.arrayBuffer());
    this.readyState = 2;
    for(const type of ['load', 'loadend']) {
      const event = new Event(type);
      this.dispatchEvent(event);
      this[`on${type}`]?.(event);
    }
  }
}
