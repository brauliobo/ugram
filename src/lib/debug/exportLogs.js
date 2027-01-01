/*
 * Main-thread-only: collects the log ring buffers from every context (this
 * window + the MTProto SharedWorker), merges them chronologically and downloads
 * an NDJSON file. Loaded lazily (dynamic import from logsBuffer) so none of this
 * — nor the message-port import — is paid for unless logs are actually exported.
 *
 * Offline symbolication of the captured stacks: src/scripts/symbolicate-logs.js
 */
import {getPlatformShell} from '@/ugram/platform';
import host from '@/host';
import {getLogEntries} from './logsBuffer';
const WORKER_TIMEOUT = 5000;
/** Merge this window's buffer with the MTProto worker's, oldest-first. */
export async function collectLogs() {
    const all = getLogEntries();
    all.push(...await host.workers.collectLogs(WORKER_TIMEOUT));
    all.sort((a, b) => a.t - b.t);
    return all;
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
export async function serializeLogs() {
    const entries = await collectLogs();
    const lines = [JSON.stringify(buildMeta(entries.length))];
    for(const e of entries) {
        lines.push(JSON.stringify(e));
    }
    return lines.join('\n');
}
export async function downloadLogs(filename) {
    const payload = await serializeLogs();
    const fileName = filename || `tweb-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.ndjson`;
    const blob = new Blob([payload], {type: 'application/x-ndjson'});
    return getPlatformShell().saveFile?.({
        blob,
        fileName,
        mimeType: 'application/x-ndjson',
        revokeDelayMs: 10000
    });
}
