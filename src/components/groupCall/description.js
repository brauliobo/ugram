import Icon from '@components/icon';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import I18n from '@lib/langPack';
export default class GroupCallDescriptionElement {
    constructor(appendTo, useIcon) {
        this.appendTo = appendTo;
        this.useIcon = useIcon;
        this.descriptionIntl = new I18n.IntlElement({
            key: 'VoiceChat.Status.Connecting'
        });
        this.descriptionIntl.element.classList.add('group-call-description');
    }
    detach() {
        this.mounted.remove();
    }
    update(instance) {
        var _a, _b;
        const { state } = instance;
        const groupCall = instance.groupCall;
        const isConnecting = state === GROUP_CALL_STATE.CONNECTING;
        // Only use the compact "icon + count" form while connected — `Connecting`
        // is text, no count to show, so fall back to the i18n element.
        const useShort = this.useIcon && !isConnecting;
        let mount;
        if (useShort) {
            if (!this.shortDescription) {
                this.shortDescription = document.createElement('span');
                this.shortDescription.classList.add('group-call-description');
            }
            this.shortDescription.replaceChildren(Icon('newprivate_filled', 'inline-icon'), '' + ((_a = groupCall === null || groupCall === void 0 ? void 0 : groupCall.participants_count) !== null && _a !== void 0 ? _a : 1));
            mount = this.shortDescription;
        }
        else {
            let key, args;
            if (isConnecting) {
                key = 'VoiceChat.Status.Connecting';
            }
            else {
                key = 'VoiceChat.Status.Members';
                args = [(_b = groupCall === null || groupCall === void 0 ? void 0 : groupCall.participants_count) !== null && _b !== void 0 ? _b : 1];
            }
            this.descriptionIntl.compareAndUpdate({ key, args });
            mount = this.descriptionIntl.element;
        }
        // The host (`appendTo`) is sometimes cleared externally — e.g. topbarCall's
        // `clearCurrentInstance` does `statusEl.replaceChildren()`. After such a
        // clear, `this.mounted` keeps pointing at a detached node, so a plain
        // `replaceWith` silently no-ops. Re-mount unconditionally when needed.
        if (this.mounted && this.mounted !== mount) {
            this.mounted.remove();
        }
        if (!mount.parentElement) {
            this.appendTo.append(mount);
        }
        this.mounted = mount;
    }
}
