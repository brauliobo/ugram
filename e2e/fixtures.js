import {expect, test as base} from '@playwright/test';
function formatConsoleMessage(message) {
    return message.location().url ?
        `${message.text()} (${message.location().url}:${message.location().lineNumber})` :
        message.text();
}
async function installWorkerErrorTrap(worker) {
    await worker.evaluate(() => {
        const global = self;
        if(global.__ugramE2EErrorTrapInstalled) {
            return;
        }
        global.__ugramE2EErrorTrapInstalled = true;
        self.addEventListener('error', (event) => {
            console.error(`[worker-error] ${event.message}`);
        });
        self.addEventListener('unhandledrejection', (event) => {
            var _a;
            console.error(`[worker-unhandledrejection] ${((_a = event.reason) === null || _a === void 0 ? void 0 : _a.stack) || event.reason}`);
        });
    }).catch(() => {
        // A worker can fail during module evaluation before Playwright can inject the trap.
        // Browser console/pageerror listeners still catch those fatal startup failures.
    });
}
function attachRuntimeErrorListeners(page, errors) {
    page.on('console', (message) => {
        if(message.type() === 'error') {
            errors.push({source: 'console', message: formatConsoleMessage(message)});
        }
    });
    page.on('pageerror', (error) => {
        errors.push({source: 'pageerror', message: error.stack || error.message});
    });
    page.on('worker', (worker) => {
        installWorkerErrorTrap(worker);
    });
}
function formatRuntimeErrors(errors) {
    return errors.map((error, index) => `${index + 1}. [${error.source}] ${error.message}`).join('\n');
}
export async function initializeE2ELocale(page) {
    await page.evaluate(async() => {
        const {I18n} = await import('/src/lib/langPack.js');
        await I18n.getCacheLangPackAndApply();
        I18n.setTimeFormat('h23');
    });
}
export const test = base.extend({
    runtimeErrors: async({page}, use) => {
        const errors = [];
        attachRuntimeErrorListeners(page, errors);
        await use(errors);
        expect(errors, formatRuntimeErrors(errors)).toEqual([]);
    }
});
export {expect};
