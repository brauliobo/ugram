import {API, LAYER, MT, constructorOf} from './schema';
import {CONTAINER_ID, GZIP_ID, Reader, Writer, decodeMessage, encode} from './codec';
import {TelegramRpcError, createRpcError} from './errors';
import {World, peerUser} from './world/world';
import {namespaces} from './namespaces';
import {HOME_DC} from './world/login';

const PUBLIC_METHODS = /^(upload\.getCdnFile$|auth\.|langpack\.|account\.(getPassword|deleteAccount)$|help\.(getConfig|getNearestDc|getCountriesList|getAppConfig)$)/;

function buildHandlers(namespaceList) {
  const handlers = {};
  for(const namespace of namespaceList) {
    for(const [method, handler] of Object.entries(namespace)) {
      if(method in handlers) {
        throw new Error(`Duplicate Telegram mock handler for "${method}"`);
      }
      handlers[method] = handler;
    }
  }
  return handlers;
}

/**
 * A Telegram server for tests. It speaks the schema on the wire: connections hand it the
 * unencrypted MTProto message bodies the app serialized, and get message bodies back.
 */
export class TelegramServer {
  world = new World();
  sessions = new Map();
  requests = [];
  failures = [];
  codes = new Map();
  online = true;
  refusedDcs = new Set();
  refusedConnections = new Set();
  handlers = buildHandlers(namespaces);
  holds = [];
  failQueue = [];
  watchers = new Set();
  connectivity = new Set();
  lastTakeoutId = 0;
  nextServerMessageId = BigInt(Math.floor(Date.now() / 1000)) << 32n;

  constructor() {
    this.world.publish = (userId, update) => this.deliver(userId, update);
  }

  session(authKey) {
    let session = this.sessions.get(authKey);
    if(!session) {
      session = {authKey, userId: undefined, seq: 0, connections: new Set(), answers: new Map(), pending: new Set()};
      this.sessions.set(authKey, session);
    }
    return session;
  }

  /** A logged in session that exists before the app starts. */
  authorize(authKey, user) {
    this.session(authKey).userId = user.id;
  }

  /** The code Telegram would send to the phone. */
  loginCode(phone) {
    return this.codes.get(phone.replace(/\D/g, ''))?.code;
  }

  connect(connection) {
    this.session(connection.authKey).connections.add(connection);
    const {promise, resolve} = Promise.withResolvers();
    connection.closed = promise;
    return () => {
      this.session(connection.authKey).connections.delete(connection);
      resolve();
    };
  }

  receive(connection, msgId, body) {
    if(!this.online) {
      return;
    }

    const reader = new Reader(body);
    const id = reader.uint('message');
    if(id === CONTAINER_ID) {
      for(let count = reader.int('container'); count > 0; --count) {
        const innerId = String(reader.long('container.msg_id'));
        reader.int('container.seqno');
        this.receive(connection, innerId, reader.raw(reader.int('container.bytes'), 'container.body'));
      }
    } else if(id !== GZIP_ID && MT.byId.has(id) && !API.byId.has(id)) {
      const {method} = MT.byId.get(id);
      if(method === 'ping' || method === 'ping_delay_disconnect') {
        const ping_id = reader.long('ping_id');
        this.send(connection, encode('Object', {_: 'pong', msg_id: msgId, ping_id}));
      }
    } else {
      this.accept(connection, msgId, body);
    }
  }

  accept(connection, msgId, body) {
    const session = this.session(connection.authKey);
    if(session.answers.has(msgId)) {
      return this.send(connection, session.answers.get(msgId));
    }
    if(session.pending.has(msgId)) {
      return;
    }

    let call;
    let takeoutId;
    try {
      call = decodeMessage(body);
      while(call.params?.query?.method) {
        if(call.method === 'invokeWithLayer' && call.params.layer !== LAYER) {
          throw new Error(`The app invoked layer ${call.params.layer}, the schema is layer ${LAYER}`);
        }
        if(call.method === 'invokeWithTakeout') {
          takeoutId = call.params.takeout_id;
          if(takeoutId !== session.takeout?.id) throw new Error('Unknown takeout session');
        }
        call = call.params.query;
      }
    } catch(error) {
      this.fail(error);
      return this.send(connection, this.errorResult(msgId, 400, 'MOCK_SERVER_FAILURE'));
    }

    const request = {
      method: call.method,
      takeoutId,
      params: call.params,
      resultType: call.resultType,
      userId: session.userId,
      dcId: connection.dcId,
      connectionType: connection.connectionType,
      msgId,
      session,
      connection,
      respond: () => this.respond(request)
    };
    session.pending.add(msgId);
    this.requests.push(request);
    this.watchers.forEach((watcher) => watcher(request));

    const hold = this.holds.find((hold) => hold.matches(request));
    hold ? hold.add(request) : this.respond(request);
  }

  respond(request) {
    const {method, params, resultType, msgId, session, connection} = request;
    if(!session.pending.delete(msgId)) {
      return;
    }

    const error = (type) => createRpcError(method, type);
    let answer;
    try {
      const injected = this.failQueue.findIndex((failure) => failure.method === method && failure.predicate(params));
      if(injected !== -1) {
        throw this.failQueue.splice(injected, 1)[0].error;
      }

      const handler = this.handlers[method];
      if(!handler) {
        throw new Error(`Unanswered Telegram method ${method} ${JSON.stringify(params)}`);
      }
      const loginPayment = (method === 'payments.getPaymentForm' || method === 'payments.sendPaymentForm') &&
        params.invoice._ === 'inputInvoicePremiumAuthCode';
      if(!session.userId && !loginPayment && !PUBLIC_METHODS.test(method)) {
        throw new TelegramRpcError(401, 'AUTH_KEY_UNREGISTERED');
      }

      this.origin = session;
      const result = handler(params, {server: this, world: this.world, me: session.userId, session, request, error});
      answer = this.result(msgId, encode(resultType, result, method));
    } catch(err) {
      if(!(err instanceof TelegramRpcError)) {
        this.fail(err);
      }

      request.error = err instanceof TelegramRpcError ? err : new TelegramRpcError(400, 'MOCK_SERVER_FAILURE');
      answer = this.errorResult(msgId, request.error.code, request.error.type);
    } finally {
      this.origin = undefined;
    }

    session.answers.set(msgId, answer);
    this.send(connection, answer);
  }

  result(msgId, bytes) {
    const writer = new Writer();
    writer.uint(constructorOf('rpc_result').id);
    writer.long(msgId);
    writer.raw(bytes);
    return writer.result;
  }

  errorResult(msgId, code, type) {
    return this.result(msgId, encode('RpcError', {_: 'rpc_error', error_code: code, error_message: type}));
  }

  send(connection, bytes) {
    this.online && connection.send(String(this.nextServerMessageId += 4n) , bytes);
  }

  /** The `updates` container `userId` receives, with every peer it mentions. */
  updates(userId, updates, seq = 0) {
    const rendered = updates.map((update) => update.message && typeof update.message === 'object' && !update.message._ ?
      {...update, message: this.world.messageView(userId, update.message)} :
      update);
    const channels = rendered.filter((update) => update.channel_id)
    .map((update) => ({_: 'peerChannel', channel_id: update.channel_id}));
    const users = rendered.filter((update) => update.user_id)
    .map((update) => ({_: 'peerUser', user_id: update.user_id}));
    return {_: 'updates', updates: rendered, ...this.world.peersIn(userId, rendered, channels, users), date: this.world.now, seq};
  }

  /** Pushes to every session of the account except the one whose request caused it. */
  deliver(userId, update) {
    if(!this.online) {
      return;
    }
    const sequenced = !update.pts && !update.channel_id && !update._?.endsWith('Typing');
    for(const session of this.sessions.values()) {
      if(session.userId !== userId || session === this.origin) {
        continue;
      }

      const connection = [...session.connections].findLast((connection) => {
        return connection.connectionType === 'client' && connection.dcId === (this.world.users.get(userId).dcId ?? HOME_DC);
      });
      if(!connection) {
        continue;
      }

      try {
        const seq = sequenced ? ++session.seq : 0;
        this.send(connection, encode('Updates', this.updates(userId, [update], seq), `push ${update._}`));
      } catch(err) {
        this.fail(err);
      }
    }
  }

  fail(error) {
    this.failures.push(error);
    this.watchers.forEach((watcher) => watcher(undefined, error));
  }

  assertClean() {
    if(this.failures.length) {
      throw new AggregateError(this.failures, this.failures.map((error) => error.message).join('\n'));
    }
  }

  // Test controls

  /** Resolves with the first request of `method` matching `predicate`, past or future. */
  request(method, predicate = () => true) {
    const matches = (request) => request.method === method && predicate(request.params, request);
    const past = this.requests.find(matches);
    if(past) {
      return Promise.resolve(past);
    }

    return new Promise((resolve, reject) => {
      const watcher = (request, error) => {
        if(error || matches(request)) {
          this.watchers.delete(watcher);
          error ? reject(error) : resolve(request);
        }
      };
      this.watchers.add(watcher);
    });
  }

  requestsOf(method) {
    return this.requests.filter((request) => request.method === method);
  }

  clearRequests() {
    this.requests = [];
  }

  /** Stops answering `method` until the test answers each request, in the order it likes. */
  hold(method, predicate = () => true) {
    const requests = [];
    const waiters = [];
    const hold = {
      requests,
      matches: (request) => request.method === method && predicate(request.params, request),
      add: (request) => {
        requests.push(request);
        waiters.shift()?.(request);
      },
      next: () => {
        const request = requests.find((request) => !request.taken);
        const take = (request) => (request.taken = true, request);
        return request ? Promise.resolve(take(request)) : new Promise((resolve) => waiters.push((request) => resolve(take(request))));
      },
      release: () => {
        this.holds.splice(this.holds.indexOf(hold), 1);
        requests.forEach((request) => this.respond(request));
      }
    };
    this.holds.push(hold);
    return hold;
  }

  /** The next matching request of `method` gets this documented error. */
  failNext(method, type, predicate = () => true) {
    this.failQueue.push({method, predicate, error: createRpcError(method, type)});
  }

  disconnect() {
    this.online = false;
    this.connectivity.forEach((listener) => listener(false));
  }

  reconnect() {
    this.online = true;
    this.connectivity.forEach((listener) => listener(true));
    for(const session of this.sessions.values()) {
      const connection = [...session.connections].findLast((connection) => connection.connectionType === 'client');
      connection && session.userId && this.send(connection, encode('Object', {
        _: 'new_session_created',
        first_msg_id: '0',
        unique_id: '1',
        server_salt: '1'
      }));
    }
  }

  /** Another device of `user`, or the other side of a chat. Every change is pushed to the app. */
  device(user) {
    const {world} = this;
    const peerOf = (target) => target.peer ?? peerUser(target.id);
    return {
      send: (target, text, options) => world.send(user.id, peerOf(target), {text, ...options}).message,
      edit: (target, id, text) => world.edit(user.id, peerOf(target), id, {text}),
      delete: (ids, revoke = true) => world.delete(user.id, ids, revoke),
      read: (target, maxId) => world.read(user.id, peerOf(target), maxId)
    };
  }
}
