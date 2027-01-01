/** `contentEditable`, `Selection.prototype.modify` and `document.execCommand('insertHTML')` for jsdom. */
export function installContentEditable() {
  Object.defineProperties(HTMLElement.prototype, {
    contentEditable: {
      configurable: true,
      get() {
        return this.getAttribute('contenteditable') ?? 'inherit';
      },
      set(value) {
        value === 'inherit' ? this.removeAttribute('contenteditable') : this.setAttribute('contenteditable', value);
      }
    },
    isContentEditable: {
      configurable: true,
      get() {
        const host = this.closest('[contenteditable]');
        return !!host && host.getAttribute('contenteditable') !== 'false';
      }
    }
  });

  const previousTextNode = (root, node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let prev = null;
    while(walker.nextNode()) {
      if(walker.currentNode === node) {
        return prev;
      }
      prev = walker.currentNode;
    }
    return prev;
  };

  const nextTextNode = (root, node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      if(walker.currentNode === node) {
        return walker.nextNode();
      }
    }
    return null;
  };

  if(!Selection.prototype.modify) {
    Selection.prototype.modify = function(alter, direction, granularity) {
      if(!this.rangeCount || granularity !== 'character') {
        return;
      }
      const range = this.getRangeAt(0);
      let node = direction === 'backward' ? range.startContainer : range.endContainer;
      let offset = direction === 'backward' ? range.startOffset : range.endOffset;
      const host = (node?.nodeType === 3 ? node.parentElement : node)?.closest?.('[contenteditable]') || document.body;

      if(direction === 'backward') {
        if(node.nodeType === 3 && offset > 0) {
          offset -= 1;
        } else {
          const prev = previousTextNode(host, node);
          if(prev && prev.textContent.length > 0) {
            node = prev;
            offset = prev.textContent.length - 1;
          }
        }
        if(alter === 'extend') {
          range.setStart(node, offset);
        } else {
          range.setStart(node, offset);
          range.collapse(true);
        }
      } else if(direction === 'forward') {
        if(node.nodeType === 3 && offset < node.textContent.length) {
          offset += 1;
        } else {
          const next = nextTextNode(host, node);
          if(next) {
            node = next;
            offset = Math.min(1, next.textContent.length);
          }
        }
        if(alter === 'extend') {
          range.setEnd(node, offset);
        } else {
          range.setStart(node, offset);
          range.collapse(true);
        }
      }
      this.removeAllRanges();
      this.addRange(range);
    };
  }

  if(!document.execCommand) {
    document.execCommand = function(commandId, _showUI, value) {
      if(commandId === 'copy') {
        const active = this.activeElement;
        const text = active && ('value' in active) ? String(active.value) : (this.getSelection()?.toString() || '');
        void navigator.clipboard?.writeText?.(text);
        return true;
      }
      if(commandId !== 'insertHTML') {
        return false;
      }
      const selection = this.getSelection();
      if(!selection || !selection.rangeCount) {
        return false;
      }
      const range = selection.getRangeAt(0);
      const target = this.activeElement || (range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer.parentElement : range.commonAncestorContainer);
      range.deleteContents();
      const fragment = range.createContextualFragment(String(value ?? ''));
      const lastChild = fragment.lastChild;
      range.insertNode(fragment);
      if(lastChild) {
        range.setStartAfter(lastChild);
        range.collapse(true);
      }
      selection.removeAllRanges();
      selection.addRange(range);
      target?.dispatchEvent(new InputEvent('input', {bubbles: true, cancelable: true, inputType: 'insertFromPaste'}));
      return true;
    };
  }
}
