import { render } from 'solid-js/web';
import PopupElement from '@components/popups';
import '@components/rtmp/adminPopup.css';
import { Show, createRoot, createSignal } from 'solid-js';
import { toastNew } from '@components/toast';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { Ripple } from '@components/rippleTsx';
import { RtmpData } from '@components/rtmp/rtmpData';
import { i18n } from '@lib/langPack';
import appImManager from '@lib/appImManager';
const cnPopup = (className = '') => `rtmp-popup${className}`;
export class RtmpStartStreamPopup extends PopupElement {
    constructor(props) {
        super(cnPopup(), {
            overlayClosable: true,
            closable: true,
            title: true,
            body: true
        });
        this.props = props;
        const { active } = props;
        if (!active) {
            this.btnMore = ButtonMenuToggle({
                buttons: [{
                        icon: 'stop',
                        regularText: 'Revoke',
                        danger: true,
                        onClick: () => this._revokeKey()
                    }],
                direction: 'bottom-left'
            });
            this.header.append(this.btnMore);
        }
        this.title.append(active ? i18n('Rtmp.StreamPopup.TitleSettings') : i18n('Rtmp.StreamPopup.Title'));
        // if(!document.documentElement.classList.contains('night')) {
        //   this.element.classList.remove('night')
        // }
        this._render();
    }
    _render() {
        this._dispose = createRoot((dispose) => {
            const [url, setUrl] = createSignal('');
            const [key, setKey] = createSignal('');
            const [loading, setLoading] = createSignal(true);
            this._setLoading = setLoading;
            this._setUrl = setUrl;
            this._setKey = setKey;
            const dispose2 = render(() => (<RtmpStartStreamPopupContent url={url()} key={key()} loading={loading()} active={Boolean(this.props.active)} onStreamStart={() => this._onStreamStart()} onRevoked={() => this._revokeKey()}/>), this.body);
            this._fetchData();
            return () => {
                setUrl('');
                setKey('');
                setLoading(false);
                dispose2();
                dispose();
            };
        });
    }
    _revokeKey() {
        this._setLoading(true);
        this._fetchData(true);
    }
    _fetchData(revoke = false) {
        this.managers.appGroupCallsManager.fetchRtmpUrl(this.props.peerId, revoke).then(({ url, key }) => {
            this._setUrl(url);
            this._setKey(key);
            this._setLoading(false);
        }).catch(() => {
            toastNew({
                langPackKey: 'Error.AnError'
            });
            this.forceHide();
        });
    }
    _onStreamStart() {
        this.forceHide();
        if (this.props.active) {
            this.props.onEndStream();
            return;
        }
        const peerId = this.props.peerId;
        const chatId = peerId.toChatId();
        this.managers.appGroupCallsManager.createGroupCall(chatId, undefined, undefined, true).then(() => {
            appImManager.joinLiveStream(peerId);
            // rtmpCallsController.joinCall(chatId);
        });
    }
    cleanup() {
        super.cleanup();
        this._dispose();
    }
}
const RtmpStartStreamPopupContent = (props) => {
    return (<div class={cnPopup('-content')}>
      <div class={cnPopup('-text')}>
        {i18n('Rtmp.StreamPopup.Description')}
      </div>

      <RtmpData key={props.key} url={props.url} loading={props.loading} showRevoke={props.active} onRevoke={props.onRevoked}/>

      <Show when={!props.active}>
        <div class={cnPopup('-text')}>
          {i18n('Rtmp.StreamPopup.Hint')}
        </div>
      </Show>

      <Ripple>
        <button onClick={props.onStreamStart} classList={{
            [cnPopup('-button')]: true,
            [cnPopup('-button_danger')]: props.active
        }}>
          {props.active ? i18n('Rtmp.StreamPopup.EndLiveStream') : i18n('Rtmp.StreamPopup.StartStreaming')}
        </button>
      </Ripple>
    </div>);
};
