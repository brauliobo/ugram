import {CONTROL_TARGETS, VIEW_TARGETS} from '../lib/electronControlClient.mjs';
import {parseArgs, parsePositiveInt, truncateText} from './format.mjs';

function assertTarget(target, allowed = VIEW_TARGETS) {
  const normalized = target === 'wa' ? 'whatsapp' : (target === 'tg' ? 'telegram' : target);
  if(!normalized || !allowed.includes(normalized)) {
    throw new Error(`Invalid target "${target}". Expected one of: ${allowed.join(', ')}`);
  }
  return normalized;
}

export async function runEvalCommand(send, argv) {
  const {flags, positional} = parseArgs(argv, {
    valueFlags: ['account', 'timeout']
  });
  const rawTarget = positional[0];
  const expression = positional.slice(1).join(' ');
  if(!rawTarget || !expression.trim()) {
    throw new Error('Usage: ugram eval <telegram|x|whatsapp|reddit|shell|main> <js-expression>');
  }

  const target = assertTarget(rawTarget, CONTROL_TARGETS);
  const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 30000);

  if(target === 'main') {
    const res = await send('main.evaluate', {expression}, {timeoutMs});
    return {
      data:  res,
      human: (d) => typeof d?.value === 'string' ? d.value : JSON.stringify(d?.value ?? null, null, 2)
    };
  }

  const res = await send('renderer.evaluate', {
    target,
    expression,
    ...(flags.account ? {accountId: flags.account} : {})
  }, {timeoutMs});

  return {
    data:  res,
    human: (d) => typeof d?.value === 'string' ? d.value : JSON.stringify(d?.value ?? null, null, 2)
  };
}

export async function runBrowserCommand(send, argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  if(!sub || sub === '--help' || sub === '-h') {
    throw new Error([
      'Usage: ugram browser <subcommand> <target> [args...]',
      'Subcommands:',
      '  goto <target> <url>',
      '  click <target> <selector>',
      '  type <target> <selector> <text...> [--submit] [--clear]',
      '  wait <target> <selector> [--timeout 10000]',
      '  text <target> [selector]',
      '  html <target> [selector]',
      '  snapshot <target>'
    ].join('\n'));
  }

  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['submit', 'clear', 'switch'],
    valueFlags:   ['account', 'timeout']
  });

  const target = assertTarget(positional[0], VIEW_TARGETS);
  const accountOpts = flags.account ? {accountId: flags.account} : {};
  const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 15000);

  const evalTarget = async(expression, evalTimeout = Math.max(timeoutMs + 5000, 20000)) => {
    const res = await send('renderer.evaluate', {
      target,
      expression,
      ...accountOpts
    }, {timeoutMs: evalTimeout});
    return res?.value;
  };

  if(sub === 'goto') {
    const url = positional[1];
    if(!url) {
      throw new Error('Usage: ugram browser goto <target> <url>');
    }
    if(flags.switch && target !== 'shell') {
      await send('view.switch', {mode: target});
    }
    const nav = await send('view.navigate', {target, url, ...accountOpts});
    const ready = await send('view.waitReady', {target, timeoutMs, ...accountOpts}).catch(() => ({ready: true, url}));
    return {
      data:  {target, url: ready?.url || nav?.url || url, title: ready?.title || ''},
      human: (d) => `Navigated ${d.target} -> ${d.url}${d.title ? ` (${d.title})` : ''}`
    };
  }

  if(sub === 'click') {
    const selector = positional[1];
    if(!selector) {
      throw new Error('Usage: ugram browser click <target> <selector>');
    }
    const result = await evalTarget(`(() => {
      const sel = ${JSON.stringify(selector)};
      const el = document.querySelector(sel);
      if(!el) throw new Error('Element not found: ' + sel);
      el.scrollIntoView?.({block: 'center', inline: 'center'});
      el.click();
      return {
        clicked: true,
        selector: sel,
        tag: (el.tagName || '').toLowerCase(),
        text: (el.innerText || el.textContent || '').trim().slice(0, 120)
      };
    })()`);
    return {
      data:  {target, ...result},
      human: (d) => `Clicked <${d.tag}> (${d.selector})${d.text ? `: ${truncateText(d.text, 60)}` : ''}`
    };
  }

  if(sub === 'type') {
    const selector = positional[1];
    const text = positional.slice(2).join(' ');
    if(!selector || !text) {
      throw new Error('Usage: ugram browser type <target> <selector> <text...> [--submit] [--clear]');
    }
    const result = await evalTarget(`(() => {
      const sel = ${JSON.stringify(selector)};
      const value = ${JSON.stringify(text)};
      const shouldClear = ${JSON.stringify(Boolean(flags.clear))};
      const shouldSubmit = ${JSON.stringify(Boolean(flags.submit))};
      const el = document.querySelector(sel);
      if(!el) throw new Error('Element not found: ' + sel);
      el.focus?.();
      if(el.isContentEditable) {
        if(shouldClear) {
          document.execCommand?.('selectAll', false);
          document.execCommand?.('delete', false);
        }
        const inserted = document.execCommand?.('insertText', false, value);
        if(!inserted) {
          el.textContent = shouldClear ? value : (el.textContent || '') + value;
          el.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: value}));
        }
      } else if('value' in el) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        const nextVal = shouldClear ? value : String(el.value || '') + value;
        if(setter) setter.call(el, nextVal);
        else el.value = nextVal;
        el.dispatchEvent(new Event('input', {bubbles: true}));
        el.dispatchEvent(new Event('change', {bubbles: true}));
      } else {
        throw new Error('Element is not editable: ' + sel);
      }
      if(shouldSubmit) {
        el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true}));
        el.dispatchEvent(new KeyboardEvent('keyup', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true}));
        if(el.form && typeof el.form.requestSubmit === 'function') {
          el.form.requestSubmit();
        }
      }
      return {typed: true, selector: sel, length: value.length, submitted: shouldSubmit};
    })()`);
    return {
      data:  {target, ...result},
      human: (d) => `Typed ${d.length} chars into ${d.selector}${d.submitted ? ' (submitted)' : ''}`
    };
  }

  if(sub === 'wait') {
    const selector = positional[1];
    if(!selector) {
      throw new Error('Usage: ugram browser wait <target> <selector> [--timeout 10000]');
    }
    const waitTimeout = parsePositiveInt(flags.timeout, '--timeout', 10000);
    const result = await evalTarget(`(async () => {
      const sel = ${JSON.stringify(selector)};
      const deadline = Date.now() + ${waitTimeout};
      while(Date.now() < deadline) {
        const el = document.querySelector(sel);
        if(el) {
          return {
            found: true,
            selector: sel,
            tag: (el.tagName || '').toLowerCase(),
            text: (el.innerText || el.textContent || '').trim().slice(0, 120)
          };
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      throw new Error('Timed out waiting for selector: ' + sel);
    })()`, waitTimeout + 5000);
    return {
      data:  {target, ...result},
      human: (d) => `Found <${d.tag}> (${d.selector})`
    };
  }

  if(sub === 'text') {
    const selector = positional[1] || 'body';
    const result = await evalTarget(`(() => {
      const sel = ${JSON.stringify(selector)};
      const el = document.querySelector(sel);
      if(!el) throw new Error('Element not found: ' + sel);
      return {
        selector: sel,
        text: (el.innerText || el.textContent || '').trim()
      };
    })()`);
    return {
      data:  {target, ...result},
      human: (d) => d.text
    };
  }

  if(sub === 'html') {
    const selector = positional[1] || 'html';
    const result = await evalTarget(`(() => {
      const sel = ${JSON.stringify(selector)};
      const el = document.querySelector(sel);
      if(!el) throw new Error('Element not found: ' + sel);
      return {
        selector: sel,
        html: el.outerHTML
      };
    })()`);
    return {
      data:  {target, ...result},
      human: (d) => d.html
    };
  }

  if(sub === 'snapshot') {
    const result = await evalTarget(`(() => {
      const isVisible = (el) => {
        if(!el || typeof el.getBoundingClientRect !== 'function') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const buttons = Array.from(document.querySelectorAll('button, [role="button"]'))
        .filter(isVisible)
        .slice(0, 60)
        .map((el) => ({
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 80),
          ariaLabel: el.getAttribute('aria-label') || '',
          testId: el.getAttribute('data-testid') || ''
        }))
        .filter((b) => b.text || b.ariaLabel || b.testId);
      const links = Array.from(document.querySelectorAll('a[href]'))
        .filter(isVisible)
        .slice(0, 60)
        .map((el) => ({
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 80),
          href: el.href
        }))
        .filter((l) => l.href);
      const inputs = Array.from(document.querySelectorAll('input, textarea, [contenteditable="true"]'))
        .filter(isVisible)
        .slice(0, 40)
        .map((el) => ({
          tag: (el.tagName || '').toLowerCase(),
          type: el.getAttribute('type') || (el.isContentEditable ? 'contenteditable' : ''),
          name: el.getAttribute('name') || '',
          placeholder: el.getAttribute('placeholder') || el.getAttribute('aria-label') || '',
          testId: el.getAttribute('data-testid') || ''
        }));
      return {
        url: location.href,
        title: document.title,
        buttons,
        links,
        inputs
      };
    })()`);
    return {
      data:  {target, ...result},
      human: (d) => [
        `${d.target}: ${d.title || '(untitled)'}`,
        `URL: ${d.url}`,
        `Buttons: ${d.buttons.length}, Links: ${d.links.length}, Inputs: ${d.inputs.length}`
      ].join('\n')
    };
  }

  throw new Error(`Unknown browser subcommand: ${sub}`);
}
