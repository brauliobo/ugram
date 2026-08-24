var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onCleanup } from 'solid-js';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { logger, LogTypes } from '@lib/logger';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE } from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
export const log = logger('AddToFolderDropdownMenu', LogTypes.Debug);
export function fetchDialogFilters() {
    return __awaiter(this, void 0, void 0, function* () {
        const filters = yield rootScope.managers.filtersStorage.getDialogFilters();
        return filters
            .filter(filter => filter.id !== FOLDER_ID_ARCHIVE && filter.id !== FOLDER_ID_ALL)
            .sort((a, b) => {
            if (!a.id || !b.id)
                return 0;
            return (a === null || a === void 0 ? void 0 : a.localId) - (b === null || b === void 0 ? void 0 : b.localId);
        });
    });
}
const p = (p) => Math.abs(p);
export function addToFilter(filter, peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        log.debug('addToFilter before', filter);
        filter = Object.assign({}, filter);
        if (filter._ === 'dialogFilter') {
            filter.excludePeerIds = (_a = filter.excludePeerIds) === null || _a === void 0 ? void 0 : _a.filter(excludedPeerId => p(excludedPeerId) !== p(peerId));
            filter.exclude_peers = (_b = filter.exclude_peers) === null || _b === void 0 ? void 0 : _b.filter(inputPeer => p(getPeerId(inputPeer)) !== p(peerId));
        }
        const hasPinned = filter.pinnedPeerIds.find(pinnedPeerId => p(pinnedPeerId) === p(peerId));
        if (!hasPinned) {
            filter.includePeerIds = [...(filter.includePeerIds || []).filter(includedPeerId => p(includedPeerId) !== p(peerId)), peerId];
            filter.include_peers = [...(filter.include_peers || []).filter(inputPeer => p(getPeerId(inputPeer)) !== p(peerId)), yield rootScope.managers.appPeersManager.getInputPeerById(peerId)];
        }
        log.debug('addToFilter after', filter);
        yield rootScope.managers.filtersStorage.updateDialogFilter(filter);
    });
}
export function removeFromFilter(filter, peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        log.debug('removeFromFilter before', filter);
        filter = Object.assign({}, filter);
        filter.includePeerIds = (_a = filter.includePeerIds) === null || _a === void 0 ? void 0 : _a.filter(includedPeerId => p(peerId) !== p(includedPeerId));
        filter.include_peers = (_b = filter.include_peers) === null || _b === void 0 ? void 0 : _b.filter(inputPeer => p(getPeerId(inputPeer)) !== p(peerId));
        filter.pinnedPeerIds = (_c = filter.pinnedPeerIds) === null || _c === void 0 ? void 0 : _c.filter(pinnedPeerId => p(peerId) !== p(pinnedPeerId));
        filter.pinned_peers = (_d = filter.pinned_peers) === null || _d === void 0 ? void 0 : _d.filter(inputPeer => p(getPeerId(inputPeer)) !== p(peerId));
        if (filter._ === 'dialogFilter') {
            filter.excludePeerIds = [...(filter.excludePeerIds || []).filter(excludedPeerId => p(excludedPeerId) !== p(peerId)), peerId];
            filter.exclude_peers = [...(filter.exclude_peers || []).filter(inputPeer => p(getPeerId(inputPeer)) !== p(peerId)), yield rootScope.managers.appPeersManager.getInputPeerById(peerId)];
        }
        log.debug('removeFromFilter after', filter);
        yield rootScope.managers.filtersStorage.updateDialogFilter(filter);
    });
}
export function wrapFolderTitleInSpan(title, middleware) {
    const span = document.createElement('span');
    const fragment = wrapFolderTitle(title, middleware, true);
    span.append(fragment);
    const renderer = span.querySelector('custom-emoji-renderer-element');
    renderer === null || renderer === void 0 ? void 0 : renderer.setTextColor('primary-text-color');
    const treeWalker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
    const nodes = [];
    const charSpansGroups = [];
    while (treeWalker.nextNode()) {
        nodes.push(treeWalker.currentNode);
    }
    for (const node of nodes) {
        const fragment = document.createDocumentFragment();
        const charSpans = node.nodeValue.split('').map(char => {
            const charSpan = document.createElement('span');
            charSpan.innerText = char;
            return charSpan;
        });
        charSpansGroups.push(charSpans);
        fragment.append(...charSpans);
        node.parentNode.replaceChild(fragment, node);
    }
    return {
        span,
        charSpansGroups
    };
}
export function highlightTextNodes(nodeGroups, indicies) {
    let acc = 0;
    const toCleanup = [];
    for (const nodeGroup of nodeGroups) {
        const n = nodeGroup.length;
        const localIndicies = indicies.filter(i => i >= acc && i < acc + n).map(i => i - acc);
        const m = localIndicies.length;
        acc += n;
        for (let i = 0; i < m; i++) {
            let j = i;
            while (j < m - 1 && localIndicies[j + 1] - 1 === localIndicies[j])
                j++;
            if (j === i) {
                const li = localIndicies[i];
                const nodeSingle = nodeGroup[li];
                nodeSingle.classList.add(styles.Char, styles.single);
                toCleanup.push(nodeSingle);
                continue;
            }
            const nodeStart = nodeGroup[localIndicies[i]];
            const nodeEnd = nodeGroup[localIndicies[j]];
            nodeStart.classList.add(styles.Char, styles.start);
            nodeEnd.classList.add(styles.Char, styles.end);
            toCleanup.push(nodeStart, nodeEnd);
            for (let k = i + 1; k < j; k++) {
                const nodeMiddle = nodeGroup[localIndicies[k]];
                nodeMiddle.classList.add(styles.Char, styles.middle);
                toCleanup.push(nodeMiddle);
            }
            i = j;
        }
    }
    onCleanup(() => {
        toCleanup.forEach(el => {
            el.className = '';
        });
    });
}
