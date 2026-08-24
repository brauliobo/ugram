/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import findUpClassName from '@helpers/dom/findUpClassName';
// Resolve a click/mousedown target to the code block it acts on (the `.code-code` of a fenced block,
// or a bare `.monospace-text`), or null if it isn't a code-block control. Shared by the chat bubbles
// handler and the Instant View onClick delegator so the detection lives in one place.
export function getCodeBlockClickTarget(target) {
    const container = findUpClassName(target, 'code-header') && findUpClassName(target, 'code');
    const code = (container === null || container === void 0 ? void 0 : container.querySelector('.code-code')) || findUpClassName(target, 'monospace-text');
    if (!code) {
        return null;
    }
    return { code, container: container || null, isWrapToggle: !!findUpClassName(target, 'code-header-toggle-wrap') };
}
// Toggle the code block between horizontal-scroll and wrap.
export function toggleCodeBlockWrap({ code, container }) {
    if (!container) {
        return;
    }
    const present = container.classList.toggle('is-scrollable');
    code.classList.toggle('no-scrollbar', present);
}
