import inlineRippleLinkStyles from '@/scss/modulePartials/inlineRippleLink.module.scss';
import ripple from '@components/ripple';
import { keepMe } from '@helpers/keepMe';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
keepMe(ripple);
export const CreatorLink = (props) => {
    const { appImManager, PeerTitleTsx } = useHotReloadGuard();
    return (<span class={inlineRippleLinkStyles.inlineRippleLink} use:ripple onClick={() => {
            var _a;
            appImManager.setInnerPeer({ peerId: props.peerId });
            (_a = props.onClick) === null || _a === void 0 ? void 0 : _a.call(props);
        }}>
      <PeerTitleTsx peerId={props.peerId} limitSymbols={32}/>
    </span>);
};
