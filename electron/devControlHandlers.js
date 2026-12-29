const {mkdir, writeFile} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {
  isPathInside,
  isShellTarget,
  isValidControlTarget,
  isWindowUsable,
  normalizeTargetMode
} = require('./multimodalConstants');
const {APP_TITLE, sanitizeAppTitle} = require('./pipWindow');

const MAX_EXPRESSION_LENGTH = 64 * 1024;
const MAX_INJECT_SCRIPT_LENGTH = 256 * 1024;
const MAX_INPUT_COORDINATE = 32768;
const MAX_INPUT_DELTA = 10000;
const MAX_INPUT_TEXT = 4096;
const MAX_INPUT_STRING = 128;
const MAX_INPUT_KEY_CODE = 65535;

const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;

const MOUSE_INPUT_TYPES = new Set(['mouseMoved', 'mousePressed', 'mouseReleased', 'mouseWheel']);
const KEYBOARD_INPUT_TYPES = new Set(['char', 'keyDown', 'keyUp', 'rawKeyDown']);
const MOUSE_BUTTONS = new Set(['none', 'left', 'middle', 'right', 'back', 'forward']);
const COMMON_INPUT_FIELDS = new Set(['type', 'modifiers']);
const MOUSE_FIELDS = new Set([
  ...COMMON_INPUT_FIELDS,
  'button',
  'clickCount',
  'deltaX',
  'deltaY',
  'x',
  'y'
]);
const KEYBOARD_FIELDS = new Set([
  ...COMMON_INPUT_FIELDS,
  'autoRepeat',
  'code',
  'isKeypad',
  'isSystemKey',
  'key',
  'location',
  'nativeVirtualKeyCode',
  'text',
  'unmodifiedText',
  'windowsVirtualKeyCode'
]);

function getUsableWindow(getWindow) {
  const window = typeof getWindow === 'function' ? getWindow() : null;

  if(!isWindowUsable(window)) {
    throw new Error('No application window is available');
  }

  return window;
}

function getWindowState(window) {
  return {
    bounds:    window.getBounds(),
    focused:   window.isFocused(),
    maximized: window.isMaximized(),
    minimized: window.isMinimized(),
    visible:   window.isVisible()
  };
}

function assertPlainObject(value, message) {
  if(!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(message);
  }
}

function assertAllowedFields(params, allowedFields) {
  for(const field of Object.keys(params)) {
    if(!allowedFields.has(field)) {
      throw new Error(`Unsupported renderer input parameter: ${field}`);
    }
  }
}

function assertFiniteNumber(value, name, min, max) {
  if(typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a finite number between ${min} and ${max}`);
  }
}

function assertInteger(value, name, min, max) {
  if(!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
}

function assertOptionalInteger(params, name, min, max) {
  if(params[name] !== undefined) {
    assertInteger(params[name], name, min, max);
  }
}

function assertOptionalString(params, name, maxLength) {
  if(params[name] !== undefined && (typeof params[name] !== 'string' || !params[name].length || params[name].length > maxLength)) {
    throw new Error(`${name} must be a non-empty string up to ${maxLength} characters`);
  }
}

function assertOptionalBoolean(params, name) {
  if(params[name] !== undefined && typeof params[name] !== 'boolean') {
    throw new Error(`${name} must be a boolean`);
  }
}

function normalizeMouseInput(params) {
  assertAllowedFields(params, MOUSE_FIELDS);
  if(!MOUSE_INPUT_TYPES.has(params.type)) {
    throw new Error('Renderer mouse input type is unsupported');
  }

  assertFiniteNumber(params.x, 'x', 0, MAX_INPUT_COORDINATE);
  assertFiniteNumber(params.y, 'y', 0, MAX_INPUT_COORDINATE);
  assertOptionalInteger(params, 'modifiers', 0, 15);

  const normalized = {
    type: params.type,
    x:    params.x,
    y:    params.y
  };

  if(params.modifiers !== undefined) normalized.modifiers = params.modifiers;

  if(params.type === 'mouseWheel') {
    assertFiniteNumber(params.deltaX, 'deltaX', -MAX_INPUT_DELTA, MAX_INPUT_DELTA);
    assertFiniteNumber(params.deltaY, 'deltaY', -MAX_INPUT_DELTA, MAX_INPUT_DELTA);
    if(params.deltaX === 0 && params.deltaY === 0) {
      throw new Error('mouseWheel requires a non-zero deltaX or deltaY');
    }
    normalized.deltaX = params.deltaX;
    normalized.deltaY = params.deltaY;
  } else {
    if(params.deltaX !== undefined || params.deltaY !== undefined) {
      throw new Error('Mouse wheel deltas are only valid for mouseWheel');
    }

    if(params.type === 'mousePressed' || params.type === 'mouseReleased') {
      if(typeof params.button !== 'string' || !MOUSE_BUTTONS.has(params.button) || params.button === 'none') {
        throw new Error('button must be one of left, middle, right, back, or forward');
      }
      assertOptionalInteger(params, 'clickCount', 1, 3);
      normalized.button = params.button;
      normalized.clickCount = params.clickCount === undefined ? 1 : params.clickCount;
    } else if(params.button !== undefined || params.clickCount !== undefined) {
      throw new Error('button and clickCount are only valid for mousePressed or mouseReleased');
    }
  }

  return normalized;
}

function normalizeKeyboardInput(params) {
  assertAllowedFields(params, KEYBOARD_FIELDS);
  if(!KEYBOARD_INPUT_TYPES.has(params.type)) {
    throw new Error('Renderer keyboard input type is unsupported');
  }

  assertOptionalInteger(params, 'modifiers', 0, 15);
  assertOptionalString(params, 'code', MAX_INPUT_STRING);
  assertOptionalString(params, 'key', MAX_INPUT_STRING);
  assertOptionalString(params, 'text', MAX_INPUT_TEXT);
  assertOptionalString(params, 'unmodifiedText', MAX_INPUT_TEXT);
  assertOptionalInteger(params, 'location', 0, 3);
  assertOptionalInteger(params, 'nativeVirtualKeyCode', 0, MAX_INPUT_KEY_CODE);
  assertOptionalInteger(params, 'windowsVirtualKeyCode', 0, MAX_INPUT_KEY_CODE);
  assertOptionalBoolean(params, 'autoRepeat');
  assertOptionalBoolean(params, 'isKeypad');
  assertOptionalBoolean(params, 'isSystemKey');

  if(params.type === 'char') {
    if(typeof params.text !== 'string' || !params.text.length) {
      throw new Error('char input requires a non-empty text value');
    }
  } else if(typeof params.key !== 'string' || !params.key.length) {
    throw new Error(`${params.type} input requires a non-empty key value`);
  }

  const normalized = {type: params.type};
  for(const field of KEYBOARD_FIELDS) {
    if(field !== 'type' && params[field] !== undefined) normalized[field] = params[field];
  }

  return normalized;
}

function normalizeRendererInput(params) {
  assertPlainObject(params, 'Renderer input parameters must be an object');
  if(typeof params.type !== 'string') {
    throw new Error('Renderer input requires an event type');
  }

  if(MOUSE_INPUT_TYPES.has(params.type)) {
    return {command: 'Input.dispatchMouseEvent', params: normalizeMouseInput(params)};
  }

  if(KEYBOARD_INPUT_TYPES.has(params.type)) {
    return {command: 'Input.dispatchKeyEvent', params: normalizeKeyboardInput(params)};
  }

  throw new Error('Renderer input event type is unsupported');
}

function resolveTargetWebContents(window, multimodal, target = 'telegram', accountId) {
  const normalizedTarget = normalizeTargetMode(target);

  if(!isValidControlTarget(normalizedTarget)) {
    throw new Error(`Unsupported target view: ${target}`);
  }

  if(isShellTarget(normalizedTarget)) {
    return {target: 'shell', webContents: window.webContents};
  }

  if(normalizedTarget === 'telegram') {
    if(multimodal && typeof multimodal.getWebContents === 'function') {
      const opts = accountId !== undefined && accountId !== null && accountId !== ''
        ? {createIfMissing: true, accountId}
        : {createIfMissing: true};
      const telegramWebContents = multimodal.getWebContents('telegram', opts);
      if(telegramWebContents) {
        return {target: 'telegram', webContents: telegramWebContents};
      }
    }
    return {target: 'telegram', webContents: window.webContents};
  }

  if(!multimodal) {
    throw new Error(`Multimodal shell is not available for target: ${normalizedTarget}`);
  }

  const opts = accountId ? {createIfMissing: true, accountId} : {createIfMissing: true};
  const webContents = multimodal.getWebContents(normalizedTarget, opts);
  if(!webContents) {
    throw new Error(`Target view is not available: ${normalizedTarget}`);
  }

  return {target: normalizedTarget, webContents};
}

function getDebuggerForWebContents(webContents, attachedDebuggers) {
  const debuggerApi = webContents?.debugger;
  if(!debuggerApi) {
    throw new Error('Target webContents does not expose a debugger');
  }

  if(!debuggerApi.isAttached()) {
    debuggerApi.attach('1.3');
    attachedDebuggers.add(debuggerApi);
  }

  return debuggerApi;
}

function runWindowCommand(window, method, params) {
  if(method === 'window.setBounds') {
    assertPlainObject(params, 'window.setBounds requires a bounds object');
    const current = window.getBounds();
    const next = {...current};

    for(const key of ['x', 'y', 'width', 'height']) {
      if(params[key] !== undefined) {
        const min = key === 'width' || key === 'height' ? 100 : -MAX_INPUT_COORDINATE;
        const max = MAX_INPUT_COORDINATE;
        assertFiniteNumber(params[key], key, min, max);
        next[key] = Math.round(params[key]);
      }
    }

    window.setBounds(next);
    return getWindowState(window);
  }

  const commands = {
    'window.close':          () => window.close(),
    'window.focus':          () => window.focus(),
    'window.getState':       () => getWindowState(window),
    'window.maximize':       () => window.maximize(),
    'window.minimize':       () => window.minimize(),
    'window.restore':        () => window.restore(),
    'window.show':           () => window.show?.(),
    'window.toggleMaximize': () => window.isMaximized() ? window.unmaximize() : window.maximize(),
    'window.unmaximize':     () => window.unmaximize()
  };
  const command = commands[method];

  if(!command) {
    throw new Error('Unsupported control method');
  }

  return command();
}

async function evaluateRenderer(window, multimodal, params, attachedDebuggers) {
  const expression = params?.expression;

  if(typeof expression !== 'string' || !expression.trim() || expression.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Renderer expression must be a non-empty string up to ${MAX_EXPRESSION_LENGTH} characters`);
  }

  const {webContents} = resolveTargetWebContents(window, multimodal, params?.target, params?.accountId);
  const debuggerApi = getDebuggerForWebContents(webContents, attachedDebuggers);

  const response = await debuggerApi.sendCommand('Runtime.evaluate', {
    expression,
    awaitPromise:  true,
    returnByValue: true,
    userGesture:   false
  });

  if(response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'Renderer evaluation failed');
  }

  return {
    type:        response.result.type,
    value:       response.result.value,
    description: response.result.description
  };
}

async function dispatchRendererInput(window, multimodal, params, attachedDebuggers) {
  assertPlainObject(params, 'Renderer input parameters must be an object');
  const {target, accountId, ...inputParams} = params;
  const {command, params: normalizedParams} = normalizeRendererInput(inputParams);
  const {webContents} = resolveTargetWebContents(window, multimodal, target, accountId);
  const debuggerApi = getDebuggerForWebContents(webContents, attachedDebuggers);
  await debuggerApi.sendCommand(command, normalizedParams);

  return {command, type: normalizedParams.type};
}

function resolveScreenshotPath(savePath, target, rootDir, screenshotsDirOverride = null) {
  if(!savePath) {
    return null;
  }

  const screenshotsDir = screenshotsDirOverride || path.join(rootDir, 'tmp', 'screenshots');

  if(savePath === true) {
    return path.join(screenshotsDir, `${target}-${Date.now()}.png`);
  }

  if(typeof savePath !== 'string' || !savePath.trim()) {
    throw new Error('savePath must be a non-empty string or boolean');
  }

  const trimmed = savePath.trim();
  const hasSeparator = trimmed.includes('/') || trimmed.includes('\\');
  const resolved = path.isAbsolute(trimmed)
    ? path.normalize(trimmed)
    : (hasSeparator ? path.resolve(rootDir, trimmed) : path.join(screenshotsDir, trimmed));

  if(!isPathInside(resolved, rootDir) && !isPathInside(resolved, tmpdir()) && !isPathInside(resolved, screenshotsDir)) {
    throw new Error('savePath must stay within the workspace or system temp directory');
  }

  return resolved;
}

async function captureViewScreenshot(window, multimodal, params, rootDir, screenshotsDirOverride = null) {
  const {target, webContents} = resolveTargetWebContents(window, multimodal, params?.target, params?.accountId);
  if(typeof webContents.capturePage !== 'function') {
    throw new Error(`capturePage is not available on target: ${target}`);
  }

  const image = await webContents.capturePage();
  const png = image.toPNG();
  const size = typeof image.getSize === 'function' ? image.getSize() : {width: 0, height: 0};
  const includeBase64 = params?.includeBase64 !== false;
  const outputPath = resolveScreenshotPath(params?.savePath, target, rootDir, screenshotsDirOverride);

  if(outputPath) {
    await mkdir(path.dirname(outputPath), {recursive: true});
    await writeFile(outputPath, png);
  }

  const result = {
    target,
    path:   outputPath,
    width:  size.width,
    height: size.height,
    bytes:  png.length
  };

  if(includeBase64) {
    result.dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  }

  return result;
}

function requireMultimodal(multimodal) {
  if(!multimodal) {
    throw new Error('Multimodal shell is not available');
  }

  return multimodal;
}

function requireBridge(bridge) {
  if(!bridge) {
    throw new Error('Share bridge is not available');
  }

  return bridge;
}

function requireTray(tray) {
  if(!tray) {
    throw new Error('System tray manager is not available');
  }

  return tray;
}

function requireAutomation(automation) {
  if(!automation) {
    throw new Error('Automation engine is not available');
  }

  return automation;
}

async function waitForWebContentsReady(webContents, timeoutMs = 15000) {
  if(!webContents || typeof webContents.isLoading !== 'function' || !webContents.isLoading()) {
    return {
      ready:   true,
      loading: false,
      url:     webContents?.getURL?.() || '',
      title:   webContents?.getTitle?.() || ''
    };
  }

  const numericTimeout = Number(timeoutMs);
  const clampedTimeout = Number.isFinite(numericTimeout) && numericTimeout >= 100
    ? Math.min(Math.round(numericTimeout), 60000)
    : 15000;

  await new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      webContents.removeListener?.('did-finish-load', onDone);
      webContents.removeListener?.('did-stop-loading', onDone);
      webContents.removeListener?.('did-fail-load', onFail);
    };
    const onDone = () => {
      if(settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };
    const onFail = (_event, errorCode, errorDescription) => {
      if(settled) {
        return;
      }
      // -3 is ERR_ABORTED (common on SPA redirects)
      if(errorCode === -3) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error(`View failed to load: ${errorDescription || errorCode}`));
    };
    const timer = setTimeout(() => {
      if(settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    }, clampedTimeout);

    webContents.once?.('did-finish-load', onDone);
    webContents.once?.('did-stop-loading', onDone);
    webContents.once?.('did-fail-load', onFail);
    if(!webContents.isLoading()) {
      onDone();
    }
  });

  return {
    ready:   !webContents.isLoading?.(),
    loading: Boolean(webContents.isLoading?.()),
    url:     webContents.getURL?.() || '',
    title:   webContents.getTitle?.() || ''
  };
}

async function runViewCommand(window, multimodal, method, params, rootDir, screenshotsDir = null) {
  if(method === 'view.screenshot') {
    return await captureViewScreenshot(window, multimodal, params, rootDir, screenshotsDir);
  }

  if(method === 'view.list') {
    if(!multimodal) {
      return {
        activeMode:     'telegram',
        overlayVisible: false,
        bounds:         window.getBounds(),
        views:          [{
          target:       'telegram',
          mode:         'telegram',
          title:        sanitizeAppTitle(window.webContents?.getTitle?.(), APP_TITLE),
          url:          window.webContents?.getURL?.() || '',
          active:       true,
          mounted:      true,
          created:      true,
          unreadCount:  0,
          bounds:       window.getBounds(),
          canGoBack:    false,
          canGoForward: false
        }]
      };
    }

    const state = multimodal.getState();
    return {
      activeMode:     state.activeMode,
      overlayVisible: state.overlayVisible,
      bounds:         state.bounds,
      views:          multimodal.listViews()
    };
  }

  if(method === 'view.switch') {
    const mode = params?.mode;
    return await requireMultimodal(multimodal).switchMode(mode);
  }

  if(method === 'view.navigate') {
    const target = params?.target || 'telegram';
    const url = params?.url;
    if(multimodal) {
      return await (params?.accountId
        ? multimodal.navigate(target, url, {accountId: params.accountId})
        : multimodal.navigate(target, url));
    }

    const {webContents} = resolveTargetWebContents(window, null, target);
    await webContents.loadURL(url);
    return {target: 'telegram', url};
  }

  if(method === 'view.reload') {
    const target = params?.target || 'telegram';
    if(multimodal) {
      return multimodal.reload(target, {
        ignoreCache: !!params?.ignoreCache,
        ...(params?.accountId ? {accountId: params.accountId} : {})
      });
    }

    const {webContents} = resolveTargetWebContents(window, null, target);
    if(params?.ignoreCache && typeof webContents.reloadIgnoringCache === 'function') {
      webContents.reloadIgnoringCache();
    } else {
      webContents.reload?.();
    }
    return {target: 'telegram', reloaded: true};
  }

  if(method === 'view.goBack') {
    return requireMultimodal(multimodal).goBack(params?.target || 'telegram');
  }

  if(method === 'view.goForward') {
    return requireMultimodal(multimodal).goForward(params?.target || 'telegram');
  }

  if(method === 'view.console') {
    return requireMultimodal(multimodal).getConsoleLogs(params?.target, {
      limit: params?.limit,
      clear: !!params?.clear
    });
  }

  if(method === 'view.injectScript') {
    const code = params?.code;
    if(typeof code !== 'string' || !code.trim() || code.length > MAX_INJECT_SCRIPT_LENGTH) {
      throw new Error(`Script code must be a non-empty string up to ${MAX_INJECT_SCRIPT_LENGTH} characters`);
    }

    const target = params?.target || 'telegram';
    if(multimodal) {
      const value = await multimodal.injectScript(target, code);
      return {target, value: toSerializableValue(value)};
    }

    const {webContents} = resolveTargetWebContents(window, null, target);
    const value = await webContents.executeJavaScript(code, true);
    return {target: 'telegram', value: toSerializableValue(value)};
  }

  if(method === 'view.openDevTools') {
    const target = params?.target || 'telegram';
    if(multimodal) {
      return multimodal.openDevTools(target, {mode: params?.mode});
    }

    const {webContents} = resolveTargetWebContents(window, null, target);
    webContents.openDevTools?.({mode: params?.mode || 'detach'});
    return {target: 'telegram', opened: true};
  }

  if(method === 'view.waitReady') {
    const {target, webContents} = resolveTargetWebContents(window, multimodal, params?.target, params?.accountId);
    const status = await waitForWebContentsReady(webContents, params?.timeoutMs);
    return {target, ...status};
  }

  throw new Error('Unsupported control method');
}

async function runAccountCommand(multimodal, method, params) {
  const activeMultimodal = requireMultimodal(multimodal);

  if(method === 'account.list') {
    return activeMultimodal.listAccounts(params?.mode);
  }

  if(method === 'account.add') {
    const opts = {};
    if(params?.label !== undefined) opts.label = params.label;
    if(params?.switchMode !== undefined) opts.switchMode = !!params.switchMode;
    return await activeMultimodal.addAccount(params?.mode, opts);
  }

  if(method === 'account.switch') {
    const opts = params?.switchMode !== undefined ? {switchMode: !!params.switchMode} : undefined;
    return await activeMultimodal.switchAccount(params?.mode, params?.accountId, opts);
  }

  if(method === 'account.rename') {
    return await activeMultimodal.renameAccount(params?.mode, params?.accountId, params?.label);
  }

  if(method === 'account.remove') {
    return await activeMultimodal.removeAccount(params?.mode, params?.accountId);
  }

  throw new Error('Unsupported control method');
}

async function runBridgeCommand(bridge, method, params) {
  const activeBridge = requireBridge(bridge);

  if(method === 'bridge.share') {
    assertPlainObject(params, 'bridge.share requires a payload object');
    return await activeBridge.share(params);
  }

  if(method === 'bridge.list') {
    return {
      items: activeBridge.getHistory({limit: params?.limit})
    };
  }

  if(method === 'bridge.clear') {
    return activeBridge.clearHistory();
  }

  throw new Error('Unsupported control method');
}

function runTrayCommand(tray, method, params) {
  const activeTray = requireTray(tray);

  if(method === 'tray.getState') {
    return activeTray.getState();
  }

  if(method === 'tray.setCloseToTray') {
    assertPlainObject(params, 'tray.setCloseToTray requires a parameters object');
    if(typeof params.enabled !== 'boolean') {
      throw new Error('enabled must be a boolean');
    }
    return activeTray.setCloseToTray(params.enabled);
  }

  throw new Error('Unsupported control method');
}

async function runAutomationCommand(automation, method, params) {
  const activeAutomation = requireAutomation(automation);

  if(method === 'automation.getState') {
    return activeAutomation.getState();
  }

  if(method === 'automation.setMasterEnabled') {
    assertPlainObject(params, 'automation.setMasterEnabled requires a parameters object');
    if(typeof params.enabled !== 'boolean') {
      throw new Error('enabled must be a boolean');
    }
    return activeAutomation.setMasterEnabled(params.enabled);
  }

  if(method === 'automation.saveRule') {
    assertPlainObject(params, 'automation.saveRule requires a rule object');
    return activeAutomation.saveRule(params);
  }

  if(method === 'automation.deleteRule') {
    const ruleId = typeof params === 'string' ? params : (params?.ruleId ?? params?.id);
    if(typeof ruleId !== 'string' || !ruleId.trim()) {
      throw new Error('automation.deleteRule requires a ruleId');
    }
    return activeAutomation.deleteRule(ruleId.trim());
  }

  if(method === 'automation.toggleRule') {
    assertPlainObject(params, 'automation.toggleRule requires a parameters object');
    const ruleId = params.ruleId ?? params.id;
    if(typeof ruleId !== 'string' || !ruleId.trim()) {
      throw new Error('automation.toggleRule requires a ruleId');
    }
    if(params.enabled !== undefined && typeof params.enabled !== 'boolean') {
      throw new Error('enabled must be a boolean');
    }
    return activeAutomation.toggleRule(ruleId.trim(), params.enabled);
  }

  if(method === 'automation.testRule') {
    const ruleId = typeof params === 'string' ? params : (params?.ruleId ?? params?.id);
    if(typeof ruleId !== 'string' || !ruleId.trim()) {
      throw new Error('automation.testRule requires a ruleId');
    }
    return await activeAutomation.testRule(ruleId.trim(), params?.sampleEvent ?? null);
  }

  if(method === 'automation.clearRuns') {
    return activeAutomation.clearRuns();
  }

  if(method === 'automation.clearSeen') {
    const ruleId = typeof params === 'string' ? params : (params?.ruleId ?? null);
    return activeAutomation.clearSeen(ruleId);
  }

  if(method === 'automation.listTelegramPeers') {
    return await activeAutomation.listTelegramPeers();
  }

  if(method === 'automation.triggerManual') {
    return await activeAutomation.triggerManual(params && typeof params === 'object' ? params : {});
  }

  throw new Error('Unsupported control method');
}

async function runFileCommand(context, method, params) {
  assertPlainObject(params, `${method} requires a parameters object`);

  if(method === 'file.stage') {
    if(typeof context.stageFile !== 'function') {
      throw new Error('File staging is not available');
    }
    return await context.stageFile({
      filePath: params.path,
      name:     params.name,
      mime:     params.mime,
      ttlMs:    params.ttlMs
    });
  }

  if(method === 'file.stageUpload') {
    if(typeof context.stageUpload !== 'function') {
      throw new Error('File upload staging is not available');
    }
    return await context.stageUpload({
      filePath: params.path,
      ttlMs:    params.ttlMs
    });
  }

  if(method === 'file.save') {
    if(typeof params.path !== 'string' || !params.path.trim()) {
      throw new Error('file.save requires a non-empty path');
    }
    if(typeof params.base64 !== 'string') {
      throw new Error('file.save requires a base64 string');
    }
    const resolvedPath = path.resolve(params.path.trim());
    const buffer = Buffer.from(params.base64, 'base64');
    await mkdir(path.dirname(resolvedPath), {recursive: true});
    await writeFile(resolvedPath, buffer);
    return {
      path: resolvedPath,
      size: buffer.length
    };
  }

  throw new Error('Unsupported control method');
}

function toSerializableValue(value) {
  if(value === undefined) {
    return null;
  }

  if(value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return value;
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch(error) {
    return String(value);
  }
}

async function evaluateMain(context, window, params) {
  const expression = params?.expression;
  if(typeof expression !== 'string' || !expression.trim() || expression.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Main expression must be a non-empty string up to ${MAX_EXPRESSION_LENGTH} characters`);
  }

  const evalScope = {
    app:            context.getApp?.() ?? null,
    mainWindow:     window,
    multimodal:     context.getMultimodal?.() ?? null,
    bridge:         context.getBridge?.() ?? null,
    automation:     context.getAutomation?.() ?? null,
    tray:           context.getTray?.() ?? null,
    reloadHandlers: context.reloadHandlers
  };

  let fn;
  try {
    fn = new AsyncFunction('__ctx', `const {app, mainWindow, multimodal, bridge, automation, tray, reloadHandlers} = __ctx;\nreturn (${expression});`);
  } catch(syntaxError) {
    fn = new AsyncFunction('__ctx', `const {app, mainWindow, multimodal, bridge, automation, tray, reloadHandlers} = __ctx;\n${expression}`);
  }

  const rawValue = await fn(evalScope);
  return {
    type:  typeof rawValue,
    value: toSerializableValue(rawValue)
  };
}

async function dispatchControlMessage(message, context) {
  assertPlainObject(message, 'Control message must be an object');

  const method = message.method;
  if(typeof method !== 'string' || !method) {
    throw new Error('Unsupported control method');
  }

  if(method === 'control.reloadModules') {
    if(typeof context.reloadHandlers !== 'function') {
      throw new Error('Handler hot reload is not available');
    }
    const result = context.reloadHandlers();
    const multimodal = context.getMultimodal?.() ?? null;
    if(typeof multimodal?.refreshConfig === 'function') {
      const multimodalConfig = multimodal.refreshConfig();
      return {
        ...result,
        multimodal: multimodalConfig
      };
    }
    return result;
  }

  const window = getUsableWindow(context.getWindow);
  const multimodal = context.getMultimodal?.() ?? null;
  const bridge = context.getBridge?.() ?? null;
  const automation = context.getAutomation?.() ?? null;
  const tray = context.getTray?.() ?? null;
  const rootDir = context.rootDir || path.resolve(__dirname, '..');

  if(method === 'renderer.evaluate') {
    return await evaluateRenderer(window, multimodal, message.params, context.attachedDebuggers);
  }

  if(method === 'renderer.input') {
    return await dispatchRendererInput(window, multimodal, message.params, context.attachedDebuggers);
  }

  if(method === 'main.evaluate') {
    return await evaluateMain(context, window, message.params);
  }

  if(method.startsWith('view.')) {
    return await runViewCommand(window, multimodal, method, message.params, rootDir, context.screenshotsDir || null);
  }

  if(method.startsWith('account.')) {
    return await runAccountCommand(multimodal, method, message.params);
  }

  if(method.startsWith('bridge.')) {
    return await runBridgeCommand(bridge, method, message.params);
  }

  if(method.startsWith('automation.')) {
    return await runAutomationCommand(automation, method, message.params);
  }

  if(method.startsWith('file.')) {
    return await runFileCommand(context, method, message.params);
  }

  if(method.startsWith('tray.')) {
    return runTrayCommand(tray, method, message.params);
  }

  return runWindowCommand(window, method, message.params);
}

module.exports = {
  dispatchControlMessage,
  normalizeRendererInput
};
