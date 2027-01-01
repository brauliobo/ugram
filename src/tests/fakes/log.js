/** What arrived, in order, with a promise for the first item that matches, past or future. */
export class Log {
  items = [];
  waiters = [];

  push(item) {
    this.items.push(item);
    this.waiters = this.waiters.filter((waiter) => !waiter(item));
  }

  next(matches = () => true) {
    const past = this.items.find(matches);
    return past !== undefined ? Promise.resolve(past) : new Promise((resolve) => {
      this.waiters.push((item) => matches(item) && (resolve(item), true));
    });
  }
}
