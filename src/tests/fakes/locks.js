/** The Web Locks API: one holder per name at a time, in the order of the requests. */
export class LockManager {
  queues = new Map();

  request(name, options, callback = options) {
    const held = this.queues.get(name) ?? Promise.resolve();
    const result = held.then(() => callback({name, mode: options?.mode ?? 'exclusive'}));
    this.queues.set(name, result.catch(() => {}));
    return result;
  }
}
