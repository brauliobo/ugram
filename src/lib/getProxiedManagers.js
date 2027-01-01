import {requireTelegramProxy} from '@/backends/telegram/transport';
import DEBUG, { MOUNT_CLASS_TO } from '@config/debug';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
// let stats: {
//   [manager: string]: {
//     [method: string]: {
//       times: number[],
//       byArgs: {
//         [args: string]: number[]
//       }
//     }
//   }
// } = {};
// let sentCount = 0;
// let sentMethods: {[key: string]: number} = {};
// let sentMethods2: {[key: string]: number} = {};
// function collectStats(manager: string, method: string, args: any[], promise: Promise<any>) {
//   ++sentCount;
//   const key = [manager, method].join('-');
//   if(!sentMethods[key]) sentMethods[key] = 0;
//   ++sentMethods[key];
//   const key2 = [('00000' + sentCount).slice(-5), key].join('-');
//   const byManager = stats[manager] ??= {};
//   const byMethod = byManager[method] ??= {times: [], byArgs: {}};
//   const perf = performance.now();
//   promise.catch(noop).finally(() => {
//     const time = performance.now() - perf;
//     byMethod.times.push(time);
//     sentMethods2[key2] = time;
//     try {
//       const argsString = JSON.stringify(args);
//       byMethod.byArgs[argsString].push(time);
//     } catch(err) {}
//   });
// }
// setInterval(() => {
//   console.log(
//     dT(),
//     '[PROXY] stats',
//     ...[
//       stats,
//       sentCount,
//       sentMethods,
//       sentMethods2
//     ].map(copy),
//     Object.entries(sentMethods).sort((a, b) => b[1] - a[1])
//   );
//   sentCount = 0;
//   stats = {};
//   sentMethods = {};
//   sentMethods2 = {};
// }, 2000);
const DEBUG_MANAGER_REQUESTS = {
// appProfileManager: new Set(['getProfile', 'getProfileByPeerId'])
// appPeersManager: new Set(['getPeer'])
// appChatsManager: new Set(['getChat'])
// appMessagesManager: new Set(['getMessageByPeer', 'getGroupsFirstMessage'])
};
function createProxy(
/* source: T,  */
name, accountNumber, ack) {
    const proxy = new Proxy({}, {
        get: (target, p, receiver) => {
            // console.log('get', target, p, receiver);
            // @ts-ignore
            // const value = source[p];
            // if(typeof(value) !== 'function') {
            //   return value;
            // }
            return (...args) => {
                var _a;
                const promise = requireTelegramProxy('manager').invoke('manager', {
                    name,
                    method: p,
                    args,
                    accountNumber
                }, ack);
                if (DEBUG) {
                    if ((_a = DEBUG_MANAGER_REQUESTS[name]) === null || _a === void 0 ? void 0 : _a.has(p)) {
                        console.warn('manager request', name, p, args, ack);
                    }
                }
                // collectStats(name, p as string, args, promise);
                return promise;
                // @ts-ignore
                // return Promise.resolve(value.call(source, ...args));
            };
        }
    });
    return proxy;
}
function createProxyProxy(proxied, accountNumber, ack) {
    return new Proxy(proxied, {
        get: (target, p, receiver) => {
            var _a;
            // @ts-ignore
            return (_a = target[p]) !== null && _a !== void 0 ? _a : (target[p] = createProxy(p, accountNumber, ack));
        }
    });
}
export function createProxiedManagersForAccount(accountNumber) {
    return createProxyProxy({}, accountNumber);
}
MOUNT_CLASS_TO.createProxiedManagersForAccount = createProxiedManagersForAccount;
let proxied;
export default function getProxiedManagers() {
    if (proxied) {
        return proxied;
    }
    proxied = createProxyProxy({}, getCurrentAccount(), false);
    proxied.acknowledged = createProxyProxy({}, getCurrentAccount(), true);
    proxied.all = createProxyProxy({}, undefined, false);
    return proxied;
}
