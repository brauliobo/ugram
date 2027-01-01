import {afterEach, describe, expect, it, vi} from 'vitest';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe('setWorkerProxy', () => {
    it('loads when Worker and SharedWorker are unavailable', async () => {
        vi.stubGlobal('Worker', undefined);
        vi.stubGlobal('SharedWorker', undefined);

        await expect(import('@helpers/setWorkerProxy')).resolves.toBeDefined();
    });

    it('registers SharedWorker when Worker is unavailable', async () => {
        vi.stubGlobal('Worker', undefined);
        vi.stubGlobal('SharedWorker', class SharedWorker {
            constructor(url) {
                this.url = url;
            }
        });

        await import('@helpers/setWorkerProxy');

        const worker = new window.SharedWorker('/shared-worker.js');
        expect(worker.url).toBeInstanceOf(URL);
        expect(worker.url.pathname).toBe('/shared-worker.js');
    });

    it('registers Worker and SharedWorker through URL-rewriting proxies', async () => {
        vi.stubGlobal('Worker', class Worker {
            constructor(url, options) {
                this.url = url;
                this.options = options;
            }
        });
        vi.stubGlobal('SharedWorker', class SharedWorker {
            constructor(url, options) {
                this.url = url;
                this.options = options;
            }
        });

        await import('@helpers/setWorkerProxy');

        const worker = new window.Worker('/worker.js', {type: 'module'});
        const sharedWorker = new window.SharedWorker('/shared-worker.js', {name: 'test'});
        expect(worker.url).toBeInstanceOf(URL);
        expect(worker.url.pathname).toBe('/worker.js');
        expect(worker.options).toEqual({type: 'module'});
        expect(sharedWorker.url).toBeInstanceOf(URL);
        expect(sharedWorker.url.pathname).toBe('/shared-worker.js');
        expect(sharedWorker.options).toEqual({name: 'test'});
    });
});
