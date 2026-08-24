import {expect, test as base, type ConsoleMessage, type Page, type Worker} from '@playwright/test';

type RuntimeErrorSource = 'console' | 'pageerror';

export type RuntimeError = {
  source:  RuntimeErrorSource,
  message: string
};

function formatConsoleMessage(message: ConsoleMessage) {
  return message.location().url ?
    `${message.text()} (${message.location().url}:${message.location().lineNumber})` :
    message.text();
}

async function installWorkerErrorTrap(worker: Worker) {
  await worker.evaluate(() => {
    const global = self as any;
    if(global.__ugramE2EErrorTrapInstalled) {
      return;
    }

    global.__ugramE2EErrorTrapInstalled = true;
    self.addEventListener('error', (event) => {
      console.error(`[worker-error] ${event.message}`);
    });
    self.addEventListener('unhandledrejection', (event) => {
      console.error(`[worker-unhandledrejection] ${event.reason?.stack || event.reason}`);
    });
  }).catch(() => {
    // A worker can fail during module evaluation before Playwright can inject the trap.
    // Browser console/pageerror listeners still catch those fatal startup failures.
  });
}

function attachRuntimeErrorListeners(page: Page, errors: RuntimeError[]) {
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

function formatRuntimeErrors(errors: RuntimeError[]) {
  return errors.map((error, index) => `${index + 1}. [${error.source}] ${error.message}`).join('\n');
}

export const test = base.extend<{runtimeErrors: RuntimeError[]}>({
  runtimeErrors: async({page}, use) => {
    const errors: RuntimeError[] = [];
    attachRuntimeErrorListeners(page, errors);

    await use(errors);

    expect(errors, formatRuntimeErrors(errors)).toEqual([]);
  }
});

export {expect};
