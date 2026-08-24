/*
 * Main-thread-only: collects the log ring buffers from every context (this
 * window + the MTProto SharedWorker), merges them chronologically and downloads
 * an NDJSON file. Loaded lazily (dynamic import from logsBuffer) so none of this
 * — nor the message-port import — is paid for unless logs are actually exported.
 *
 * Offline symbolication of the captured stacks: src/scripts/symbolicate-logs.js
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Modes from '@config/modes';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import apiManagerProxy from '@lib/apiManagerProxy';
import { getLogEntries } from './logsBuffer';
const WORKER_TIMEOUT = 5000;
/** Merge this window's buffer with the MTProto worker's, oldest-first. */
export function collectLogs() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const all = getLogEntries();
        // In noWorker mode the worker shares this realm (and this very buffer), so
        // pulling it back would only duplicate entries.
        if (!Modes.noWorker) {
            try {
                const master = MTProtoMessagePort.getMasterInstance();
                const workerLogs = yield (master === null || master === void 0 ? void 0 : master.invoke('getLogs', undefined, undefined, undefined, undefined, WORKER_TIMEOUT));
                if (workerLogs === null || workerLogs === void 0 ? void 0 : workerLogs.length) {
                    all.push(...workerLogs);
                }
            }
            catch (err) {
                // Worker unreachable / no listener — export what we have from the window.
                console.error('[logs] failed to collect worker logs:', err);
            }
        }
        // ServiceWorker buffer (downloads, push notifications, stream interception,
        // cache). Its own context, so it has a separate ring buffer.
        if (!Modes.noServiceWorker) {
            try {
                const swLogs = yield ((_a = apiManagerProxy.serviceMessagePort) === null || _a === void 0 ? void 0 : _a.invoke('getLogs', undefined, undefined, undefined, undefined, WORKER_TIMEOUT));
                if (swLogs === null || swLogs === void 0 ? void 0 : swLogs.length) {
                    all.push(...swLogs);
                }
            }
            catch (err) {
                // SW asleep / unregistered — export the rest.
                console.error('[logs] failed to collect service worker logs:', err);
            }
        }
        all.sort((a, b) => a.t - b.t);
        return all;
    });
}
function buildMeta(count) {
    return {
        __meta: true,
        version: import.meta.env.VITE_VERSION,
        versionFull: import.meta.env.VITE_VERSION_FULL,
        mode: import.meta.env.MODE,
        ua: navigator.userAgent,
        href: location.href,
        exportedAt: new Date().toISOString(),
        count
    };
}
/** Build the NDJSON payload (meta line first, then one entry per line). */
export function serializeLogs() {
    return __awaiter(this, void 0, void 0, function* () {
        const entries = yield collectLogs();
        const lines = [JSON.stringify(buildMeta(entries.length))];
        for (const e of entries) {
            lines.push(JSON.stringify(e));
        }
        return lines.join('\n');
    });
}
export function downloadLogs(filename) {
    return __awaiter(this, void 0, void 0, function* () {
        const payload = yield serializeLogs();
        const blob = new Blob([payload], { type: 'application/x-ndjson' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || `tweb-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.ndjson`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
}
