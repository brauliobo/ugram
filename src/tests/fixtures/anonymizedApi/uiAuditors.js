function describeElement(el) {
  if(!el || !el.tagName) return 'unknown';
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : '';
  const cls = typeof el.className === 'string' && el.className.trim()
    ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
    : '';
  return `${tag}${id}${cls}`;
}

function getComputed(el, pseudo) {
  if(!el || typeof getComputedStyle !== 'function') return null;
  if(pseudo && typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
    return null;
  }
  try {
    return getComputedStyle(el, pseudo);
  } catch(err) {
    return null;
  }
}

function isElementVisible(el) {
  if(!el || el.nodeType !== 1) return false;
  if(el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
  let current = el;
  while(current && current.nodeType === 1) {
    const style = getComputed(current);
    if(style) {
      if(style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
    }
    current = current.parentElement;
  }
  return true;
}

function hasNonZeroBox(rect) {
  return !!rect && rect.width > 0 && rect.height > 0;
}

export function auditNoSiblingOverlap(elements, tolerancePx = 1) {
  const list = Array.from(elements || []).filter((el) => {
    if(!isElementVisible(el)) return false;
    return hasNonZeroBox(el.getBoundingClientRect());
  });

  const violations = [];
  for(let i = 0; i < list.length; ++i) {
    const rectA = list[i].getBoundingClientRect();
    for(let j = i + 1; j < list.length; ++j) {
      const rectB = list[j].getBoundingClientRect();
      const overlapX = Math.min(rectA.right, rectB.right) - Math.max(rectA.left, rectB.left);
      const overlapY = Math.min(rectA.bottom, rectB.bottom) - Math.max(rectA.top, rectB.top);
      if(overlapX > tolerancePx && overlapY > tolerancePx) {
        violations.push({
          first: describeElement(list[i]),
          second: describeElement(list[j]),
          overlapX,
          overlapY
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations
  };
}

export function auditNoVisibleEmptyBadges(root = document) {
  const scope = root || document;
  const selector = '.badge, .dialog-subtitle-badge, .unread, [class*="badge"], [data-badge]';
  const candidates = Array.from(scope.querySelectorAll ? scope.querySelectorAll(selector) : []);
  const violations = [];

  for(const el of candidates) {
    if(!isElementVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    if(!hasNonZeroBox(rect)) continue;
    if(el.classList?.contains('is-dot') || el.classList?.contains('badge-dot') || el.dataset?.badgeDot === 'true') {
      continue;
    }

    const text = (el.textContent || '').replace(/\u200b/g, '').trim();
    const hasGraphic = !!el.querySelector('svg, img, canvas, .tgico, [class*="icon"]');
    if(!text && !hasGraphic) {
      violations.push({
        element: describeElement(el),
        width: rect.width,
        height: rect.height
      });
    }
  }

  return {
    ok: violations.length === 0,
    violations
  };
}

export function auditNoMissingGlyphs(root = document) {
  const scope = root || document;
  const container = scope.nodeType === 9 ? scope.body || scope.documentElement : scope;
  const violations = [];
  if(!container) {
    return {ok: true, violations};
  }

  const elements = container.nodeType === 1
    ? [container, ...Array.from(container.querySelectorAll('*'))]
    : [];

  const ignoredTags = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']);

  for(const el of elements) {
    if(ignoredTags.has(el.tagName)) continue;
    if(!isElementVisible(el)) continue;

    for(const node of Array.from(el.childNodes || [])) {
      if(node.nodeType === 3 && typeof node.nodeValue === 'string' && node.nodeValue.includes('\u0000')) {
        violations.push({
          element: describeElement(el),
          source: 'text',
          snippet: node.nodeValue.slice(0, 40)
        });
      }
    }

    for(const pseudo of ['::before', '::after']) {
      const style = getComputed(el, pseudo);
      const content = style?.content;
      if(typeof content === 'string' && (content.includes('\u0000') || content.includes('\\0'))) {
        violations.push({
          element: describeElement(el),
          source: pseudo,
          snippet: content.slice(0, 40)
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations
  };
}

export function auditNoHorizontalOverflow(root = document.documentElement, tolerancePx = 1) {
  const target = root || document.documentElement;
  const violations = [];
  if(!target) {
    return {ok: true, scrollWidth: 0, clientWidth: 0, overflowPx: 0, violations};
  }

  const scrollWidth = target.scrollWidth || 0;
  const clientWidth = target.clientWidth || 0;
  const overflowPx = Math.max(0, scrollWidth - clientWidth);

  if(overflowPx > tolerancePx) {
    violations.push({
      element: describeElement(target),
      overflowPx,
      scrollWidth,
      clientWidth
    });
  }

  const rootRect = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
  if(rootRect && rootRect.width > 0 && target.querySelectorAll) {
    const children = Array.from(target.querySelectorAll('*'));
    for(const child of children) {
      if(!isElementVisible(child)) continue;
      const rect = child.getBoundingClientRect();
      if(!hasNonZeroBox(rect)) continue;
      const rightOverflow = rect.right - rootRect.right;
      const leftOverflow = rootRect.left - rect.left;
      if(rightOverflow > tolerancePx || leftOverflow > tolerancePx) {
        violations.push({
          element: describeElement(child),
          overflowPx: Math.max(rightOverflow, leftOverflow),
          right: rect.right,
          rootRight: rootRect.right
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    scrollWidth,
    clientWidth,
    overflowPx,
    violations
  };
}

export function auditInputPlaceholderAlignment(inputContainer, maxVerticalDeltaPx = 4) {
  const violations = [];
  if(!inputContainer) {
    return {
      ok: false,
      verticalDeltaPx: null,
      iconOverlapPx: 0,
      violations: [{reason: 'missing-container'}]
    };
  }

  const inputEl = inputContainer.querySelector('input, textarea, [contenteditable="true"]') || inputContainer;
  const placeholderEl = inputContainer.querySelector(
    '.input-field-placeholder, .input-search-placeholder, [class*="placeholder"]'
  );
  const iconEl = inputContainer.querySelector(
    '.input-search-icon, .tgico-search, [class*="search-icon"], [class*="icon-left"], svg'
  );

  if(!placeholderEl) {
    return {
      ok: false,
      verticalDeltaPx: null,
      iconOverlapPx: 0,
      violations: [{reason: 'missing-placeholder', container: describeElement(inputContainer)}]
    };
  }

  const refRect = hasNonZeroBox(inputEl.getBoundingClientRect())
    ? inputEl.getBoundingClientRect()
    : inputContainer.getBoundingClientRect();
  const placeholderRect = placeholderEl.getBoundingClientRect();

  const refCenterY = refRect.top + refRect.height / 2;
  const placeholderCenterY = placeholderRect.top + placeholderRect.height / 2;
  const verticalDeltaPx = Math.abs(placeholderCenterY - refCenterY);

  if(verticalDeltaPx > maxVerticalDeltaPx) {
    violations.push({
      reason: 'vertical-misalignment',
      verticalDeltaPx,
      maxVerticalDeltaPx,
      placeholder: describeElement(placeholderEl)
    });
  }

  let iconOverlapPx = 0;
  if(iconEl && isElementVisible(iconEl)) {
    const iconRect = iconEl.getBoundingClientRect();
    if(hasNonZeroBox(iconRect)) {
      const overlapX = Math.min(iconRect.right, placeholderRect.right) - Math.max(iconRect.left, placeholderRect.left);
      const overlapY = Math.min(iconRect.bottom, placeholderRect.bottom) - Math.max(iconRect.top, placeholderRect.top);
      if(overlapX > 0 && overlapY > 0) {
        iconOverlapPx = overlapX;
        violations.push({
          reason: 'icon-overlap',
          overlapX,
          overlapY,
          icon: describeElement(iconEl),
          placeholder: describeElement(placeholderEl)
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    verticalDeltaPx,
    iconOverlapPx,
    violations
  };
}

export function auditAvatarTitleSpacing(avatarEl, titleEl, minGapPx = 8) {
  const violations = [];
  if(!avatarEl || !titleEl) {
    return {
      ok: false,
      gapPx: null,
      minGapPx,
      violations: [{reason: 'missing-element'}]
    };
  }

  const avatarRect = avatarEl.getBoundingClientRect();
  const titleRect = titleEl.getBoundingClientRect();
  const avatarCenterX = avatarRect.left + avatarRect.width / 2;
  const avatarCenterY = avatarRect.top + avatarRect.height / 2;
  const titleCenterX = titleRect.left + titleRect.width / 2;
  const titleCenterY = titleRect.top + titleRect.height / 2;
  const isVertical = Math.abs(avatarCenterY - titleCenterY) > Math.abs(avatarCenterX - titleCenterX);
  let gapPx;
  if(isVertical) {
    gapPx = titleCenterY >= avatarCenterY
      ? titleRect.top - avatarRect.bottom
      : avatarRect.top - titleRect.bottom;
  } else {
    const isRtl = avatarRect.left > titleRect.left;
    gapPx = isRtl
      ? avatarRect.left - titleRect.right
      : titleRect.left - avatarRect.right;
  }

  if(gapPx < minGapPx) {
    violations.push({
      reason: gapPx < 0 ? 'overlap' : 'insufficient-gap',
      gapPx,
      minGapPx,
      avatar: describeElement(avatarEl),
      title: describeElement(titleEl)
    });
  }

  return {
    ok: violations.length === 0,
    gapPx,
    minGapPx,
    violations
  };
}

export function auditInlineIconVerticalAlignment(iconEl, textEl, maxDeltaPx = 3) {
  const violations = [];
  if(!iconEl || !textEl) {
    return {
      ok: false,
      deltaPx: null,
      maxDeltaPx,
      violations: [{reason: 'missing-element'}]
    };
  }

  const iconRect = iconEl.getBoundingClientRect();
  const textRect = textEl.getBoundingClientRect();
  const iconCenterY = iconRect.top + iconRect.height / 2;
  const textCenterY = textRect.top + textRect.height / 2;
  const deltaPx = Math.abs(iconCenterY - textCenterY);

  if(deltaPx > maxDeltaPx) {
    violations.push({
      reason: 'vertical-misalignment',
      deltaPx,
      maxDeltaPx,
      icon: describeElement(iconEl),
      text: describeElement(textEl)
    });
  }

  return {
    ok: violations.length === 0,
    deltaPx,
    maxDeltaPx,
    violations
  };
}

export function auditReadableFontSizes(root = document, selectors = ['body', 'button', 'input', 'a', 'p', 'span'], minPx = 11) {
  const scope = root || document;
  const selectorList = Array.isArray(selectors) ? selectors : [selectors];
  const selector = selectorList.filter(Boolean).join(', ');
  const elements = selector && scope.querySelectorAll ? Array.from(scope.querySelectorAll(selector)) : [];
  const violations = [];
  let checkedCount = 0;

  for(const el of elements) {
    if(!isElementVisible(el)) continue;
    const style = getComputed(el);
    const fontSize = parseFloat(style?.fontSize || '');
    if(!Number.isFinite(fontSize) || fontSize <= 0) continue;
    checkedCount++;
    if(fontSize < minPx) {
      violations.push({
        element: describeElement(el),
        fontSize,
        minPx
      });
    }
  }

  return {
    ok: violations.length === 0,
    minPx,
    checkedCount,
    violations
  };
}
