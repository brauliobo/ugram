import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';

function applyFallback(host, fallbackText) {
  if(!host?.isConnected) {
    return;
  }
  host.textContent = fallbackText || '';
}

export function createStagedStickerSlot() {
  let generation = 0;
  let activeHost;
  let activeKey;
  let activeMiddleware;
  let pendingMiddleware;

  function disposePending() {
    pendingMiddleware?.destroy();
    pendingMiddleware = undefined;
  }

  function disposeActive() {
    activeMiddleware?.destroy();
    activeMiddleware = undefined;
    activeHost = undefined;
    activeKey = undefined;
  }

  function clear(host) {
    generation++;
    disposePending();
    disposeActive();
    host?.replaceChildren();
  }

  function setFallback(host, fallbackText) {
    const key = `fallback:${fallbackText || ''}`;
    if(host && host === activeHost && activeKey === key) {
      return;
    }
    generation++;
    disposePending();
    disposeActive();
    activeHost = host;
    activeKey = key;
    if(host) {
      host.textContent = fallbackText || '';
    }
  }

  async function render(host, doc, options) {
    if(!host) {
      return;
    }
    if(!doc) {
      if(options?.fallbackText !== undefined) {
        setFallback(host, options.fallbackText);
      } else {
        clear(host);
      }
      return;
    }
    const key = options?.key !== undefined ? String(options.key) : String(doc.id);
    if(host === activeHost && activeKey === key && host.childNodes.length) {
      return;
    }
    const currentGeneration = ++generation;
    disposePending();
    const nextMiddleware = getMiddleware();
    pendingMiddleware = nextMiddleware;
    const staged = document.createElement('span');
    staged.style.display = 'inline-flex';
    staged.style.alignItems = 'center';
    staged.style.justifyContent = 'center';
    staged.style.position = 'relative';
    staged.style.width = `${options.size}px`;
    staged.style.height = `${options.size}px`;
    try {
      const wrapped = await wrapSticker({
        doc,
        div: staged,
        width: options.size,
        height: options.size,
        play: !!options.play,
        loop: !!options.play,
        static: !options.play,
        ...(options.isCustomEmoji ? {isCustomEmoji: true} : {}),
        middleware: nextMiddleware.get()
      });
      if(wrapped?.render) {
        await wrapped.render;
      }
      if(currentGeneration !== generation || !host.isConnected) {
        if(pendingMiddleware === nextMiddleware) {
          pendingMiddleware = undefined;
        }
        nextMiddleware.destroy();
        return;
      }
      pendingMiddleware = undefined;
      const previousMiddleware = activeMiddleware;
      activeMiddleware = nextMiddleware;
      activeHost = host;
      activeKey = key;
      host.replaceChildren(staged);
      previousMiddleware?.destroy();
    } catch{
      if(pendingMiddleware === nextMiddleware) {
        pendingMiddleware = undefined;
      }
      nextMiddleware.destroy();
      if(currentGeneration === generation && host.isConnected) {
        disposeActive();
        activeHost = host;
        activeKey = `fallback:${options?.fallbackText || ''}`;
        applyFallback(host, options?.fallbackText);
      }
    }
  }

  function destroy() {
    generation++;
    disposePending();
    disposeActive();
  }

  return {
    clear,
    destroy,
    render,
    setFallback
  };
}

export function createStagedStickerPool() {
  const slots = new Map();

  function getSlot(host) {
    let slot = slots.get(host);
    if(!slot) {
      slot = createStagedStickerSlot();
      slots.set(host, slot);
    }
    return slot;
  }

  function render(host, doc, options) {
    return getSlot(host).render(host, doc, options);
  }

  function setFallback(host, fallbackText) {
    getSlot(host).setFallback(host, fallbackText);
  }

  function prune(activeHosts) {
    const activeSet = activeHosts instanceof Set ? activeHosts : new Set(activeHosts);
    for(const [host, slot] of slots) {
      if(!activeSet.has(host)) {
        slot.destroy();
        slots.delete(host);
      }
    }
  }

  function destroy() {
    for(const slot of slots.values()) {
      slot.destroy();
    }
    slots.clear();
  }

  return {
    destroy,
    prune,
    render,
    setFallback
  };
}
