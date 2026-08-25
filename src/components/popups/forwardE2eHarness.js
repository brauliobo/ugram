import {createForwardShareSelectionController, getForwardUseTopics} from '@components/popups/forwardShareSelection';

const FORUM_PEER_ID = -100100;
const CHAT_PEER_ID = -100200;
const TOPIC_ONE_ID = 101;
const TOPIC_TWO_ID = 202;

const recipients = [
    {peerId: FORUM_PEER_ID, title: 'Design Forum', initials: 'DF', isForum: true},
    {peerId: CHAT_PEER_ID, title: 'Release Team', initials: 'RT'}
];

const topicsByPeerId = {
    [FORUM_PEER_ID]: [
        {threadId: TOPIC_ONE_ID, title: 'Interface review'},
        {threadId: TOPIC_TWO_ID, title: 'Desktop parity'}
    ]
};

function makeSelectionMark(selected) {
    const mark = document.createElement('span');
    mark.className = 'selector-recipient-grid-selection checkbox-field';
    mark.dataset.testid = 'forward-share-selection-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓';
    Object.assign(mark.style, {
        alignItems: 'center',
        background: 'var(--primary-color, #8774e1)',
        borderRadius: '50%',
        bottom: '-4px',
        color: '#fff',
        display: selected ? 'flex' : 'none',
        height: '22px',
        justifyContent: 'center',
        position: 'absolute',
        right: '-4px',
        width: '22px'
    });
    return mark;
}

function makeRecipientCard(recipient, selected, onActivate) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'selector-recipient-grid-card row';
    card.dataset.peerId = `${recipient.peerId}`;
    card.dataset.testid = `forward-recipient-${recipient.peerId}`;
    card.setAttribute('aria-pressed', `${selected}`);
    Object.assign(card.style, {
        alignItems: 'center',
        background: selected ? 'var(--background-color)' : 'transparent',
        border: '0',
        color: 'inherit',
        display: 'flex',
        flexDirection: 'column',
        minHeight: '120px',
        padding: '8px'
    });
    const avatarContainer = document.createElement('span');
    avatarContainer.className = 'selector-recipient-grid-avatar-container';
    avatarContainer.dataset.testid = `forward-recipient-avatar-${recipient.peerId}`;
    const avatar = document.createElement('span');
    avatar.className = 'selector-recipient-grid-avatar';
    avatar.textContent = recipient.initials;
    Object.assign(avatar.style, {
        alignItems: 'center',
        background: 'var(--primary-color, #8774e1)',
        display: 'flex',
        justifyContent: 'center'
    });
    avatarContainer.append(avatar, makeSelectionMark(selected));
    const title = document.createElement('span');
    title.className = 'selector-recipient-grid-title';
    title.textContent = recipient.title;
    card.append(avatarContainer, title);
    card.addEventListener('click', onActivate);
    return card;
}

function makeTopicRow(topic, selected, onActivate) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'row selector-forum-topic';
    row.dataset.testid = `forward-topic-${topic.threadId}`;
    row.setAttribute('aria-pressed', `${selected}`);
    Object.assign(row.style, {
        alignItems: 'center',
        background: selected ? 'var(--background-color)' : 'transparent',
        border: '0',
        color: 'inherit',
        display: 'flex',
        gap: '12px',
        minHeight: '56px',
        padding: '8px 16px',
        textAlign: 'start',
        width: '100%'
    });
    const icon = document.createElement('span');
    icon.textContent = '#';
    const title = document.createElement('span');
    title.textContent = topic.title;
    row.append(icon, title, makeSelectionMark(selected));
    row.addEventListener('click', onActivate);
    return row;
}

export function mountForwardShareModalE2E(options = {}) {
    const existing = window.__forwardShareE2E;
    existing === null || existing === void 0 ? void 0 : existing.destroy();
    const sentPayloads = [];
    const sentCaptions = [];
    let closeCount = 0;
    let cancelCount = 0;
    let copyCount = 0;
    let caption = '';
    const root = document.createElement('section');
    root.className = 'popup popup-forward active';
    root.dataset.testid = 'forward-share-e2e';
    Object.assign(root.style, {
        alignItems: 'center',
        background: 'rgba(0, 0, 0, .45)',
        display: 'flex',
        inset: '0',
        justifyContent: 'center',
        position: 'fixed',
        zIndex: '10000'
    });
    const modal = document.createElement('div');
    modal.className = 'popup-container';
    modal.setAttribute('aria-label', 'Share to');
    modal.setAttribute('role', 'dialog');
    Object.assign(modal.style, {
        background: 'var(--surface-color, #212121)',
        borderRadius: '20px',
        color: 'var(--primary-text-color, #fff)',
        display: 'flex',
        flexDirection: 'column',
        height: '620px',
        maxHeight: 'calc(100vh - 32px)',
        overflow: 'hidden',
        width: '496px'
    });
    root.append(modal);
    document.body.append(root);

    let controller;
    const render = () => {
        const snapshot = controller.getSnapshot();
        modal.replaceChildren();
        const header = document.createElement('header');
        header.className = 'popup-header';
        const navigation = document.createElement('button');
        navigation.type = 'button';
        navigation.dataset.testid = snapshot.view === 'topics' ? 'forward-topics-back' : 'forward-share-close';
        navigation.setAttribute('aria-label', snapshot.view === 'topics' ? 'Back' : 'Close');
        navigation.textContent = snapshot.view === 'topics' ? '←' : '×';
        navigation.addEventListener('click', () => {
            if(snapshot.view === 'topics') {
                controller.back();
            }
            else {
                cancelCount++;
                root.remove();
            }
        });
        const title = document.createElement('h2');
        title.className = 'popup-title';
        title.textContent = snapshot.view === 'topics' ? 'Choose a topic' : 'Share to';
        header.append(navigation, title);

        const body = document.createElement('div');
        body.className = 'popup-body';
        body.style.overflow = 'auto';
        if(snapshot.view === 'recipients') {
            const search = document.createElement('input');
            search.dataset.testid = 'forward-share-search';
            search.placeholder = 'Search';
            search.setAttribute('aria-label', 'Search');
            const grid = document.createElement('div');
            grid.className = 'selector recipient-grid';
            grid.dataset.testid = 'forward-share-recipient-list';
            Object.assign(grid.style, {
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                padding: '16px'
            });
            snapshot.recipients.forEach((recipient) => {
                const selected = snapshot.selected.some(({peerId}) => peerId === recipient.peerId);
                grid.append(makeRecipientCard(recipient, selected, () => controller.activateRecipient(recipient.peerId)));
            });
            body.append(search, grid);
        }
        else {
            const topicList = document.createElement('div');
            topicList.dataset.testid = 'forward-topic-list';
            snapshot.topics.forEach((topic) => {
                const selected = snapshot.selected.some(({peerId, threadId}) => peerId === snapshot.activeForumPeerId && threadId === topic.threadId);
                topicList.append(makeTopicRow(topic, selected, () => controller.activateTopic(topic.threadId)));
            });
            body.append(topicList);
        }

        const footer = document.createElement('footer');
        footer.className = 'popup-footer popup-forward-footer';
        if(options.canCopyLink && !snapshot.selected.length && !caption) {
            const copy = document.createElement('button');
            copy.type = 'button';
            copy.dataset.testid = 'forward-share-copy-link';
            copy.textContent = 'Copy Share Link';
            copy.addEventListener('click', () => {
                copyCount++;
                root.remove();
            });
            footer.append(copy);
        }
        if(snapshot.selected.length) {
            const composer = document.createElement('textarea');
            composer.dataset.testid = 'forward-share-caption';
            composer.setAttribute('aria-label', 'Caption');
            composer.placeholder = 'Add a caption';
            composer.value = caption;
            composer.addEventListener('input', () => caption = composer.value);
            footer.append(composer);
        }
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-primary popup-footer-button';
        send.dataset.testid = 'forward-share-send';
        send.disabled = !snapshot.selected.length || snapshot.sending;
        send.textContent = 'Send';
        send.addEventListener('click', () => controller.send());
        if(snapshot.selected.length || !options.canCopyLink) {
            footer.append(send);
        }
        modal.append(header, body, footer);
    };

    controller = createForwardShareSelectionController({
        useTopics: getForwardUseTopics(options.noTopics),
        recipients,
        topicsByPeerId,
        onChange: render,
        onSend: async(payload) => {
            sentPayloads.push(payload);
            sentCaptions.push(caption);
        },
        onClose: () => {
            closeCount++;
            root.remove();
        }
    });
    render();

    window.__forwardShareE2E = {
        destroy() {
            root.remove();
            delete window.__forwardShareE2E;
        },
        getState() {
            return {
                closeCount,
                cancelCount,
                copyCount,
                controller: controller.getSnapshot(),
                sentCaptions,
                sentPayloads
            };
        }
    };
    return window.__forwardShareE2E;
}

export async function showForwardShareModalE2E() {
    const [{default: rootScope}, {default: showPickUserPopup}] = await Promise.all([
        import('@lib/rootScope'),
        import('@components/popups/pickUser')
    ]);
    return showPickUserPopup({
        titleLangKey: 'ShareTo',
        peerType: ['custom'],
        multiSelect: 'enabled',
        useTopics: true,
        showSelectedChips: false,
        recipientGrid: true,
        footerButtonProps: {langKey: 'Send'},
        getMoreCustom: async() => ({result: [rootScope.myId], isEnd: true}),
        onSelect: () => undefined
    });
}

export async function showNativeForwardShareModalE2E() {
    const [{default: rootScope}, {default: showNativeSharingPickerPopup}] = await Promise.all([
        import('@lib/rootScope'),
        import('@components/popups/nativeSharePicker')
    ]);
    const sentPayloads = [];
    let closeCount = 0;
    const popup = showNativeSharingPickerPopup({
        footerButtonProps: {langKey: 'Send'},
        getMoreCustom: async() => ({result: [rootScope.myId], isEnd: true}),
        multiSelect: 'enabled',
        onClose: () => closeCount++,
        onSelect: async(selected) => sentPayloads.push(selected),
        peerType: ['custom'],
        testId: 'native-forward-share-e2e',
        useTopics: false
    });
    window.__nativeForwardShareE2E = {
        getState() {
            return {
                closeCount,
                selected: popup.getSelected(),
                sentPayloads
            };
        },
        destroy() {
            popup.forceHide();
            delete window.__nativeForwardShareE2E;
        }
    };
    return window.__nativeForwardShareE2E;
}
