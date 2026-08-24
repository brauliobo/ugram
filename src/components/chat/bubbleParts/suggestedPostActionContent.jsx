import { Match, onCleanup, Show, Switch } from 'solid-js';
import { formatFullSentTime } from '@helpers/date';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { I18nTsx } from '@helpers/solid/i18n';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import styles from '@components/chat/bubbleParts/suggestedPostActionContent.module.scss';
import { SUGGESTED_POST_WAIT_FOR_REWARD_HOURS } from '@appManagers/constants';
if (import.meta.hot)
    import.meta.hot.accept();
const LIMIT_SYMBOLS = 20;
const SuggestedPostActionContent = defineSolidElement({
    name: 'suggested-post-action-content',
    component: (props) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s;
        props.element.classList.add(styles.Container);
        if (import.meta.hot)
            onCleanup(() => props.element.classList.remove(styles.Container));
        const suggestedPost = () => props.message._ === 'message' ?
            props.message.suggested_post :
            undefined;
        const isChangeSuggestion = () => !!props.message.reply_to;
        const wasPublished = () => { var _a, _b; return ((_a = props.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionSuggestedPostApproval' && ((_b = props.action) === null || _b === void 0 ? void 0 : _b.schedule_date) && props.action.schedule_date * 1000 <= Date.now(); };
        const savedPeerId = () => props.message.saved_peer_id && getPeerId(props.message.saved_peer_id);
        const chargedPeerId = () => savedPeerId() !== rootScope.myId ? savedPeerId() : undefined;
        const awardedStars = () => { var _a; return ((_a = props.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionSuggestedPostSuccess' && props.action.price.amount; };
        const chargedPrice = () => {
            var _a;
            return ((_a = props.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionSuggestedPostApproval' && props.action.price ?
                <I18nTsx key={props.action.price._ === 'starsTonAmount' ? 'SuggestedPosts.TONAmount' : 'Stars'} args={[numberThousandSplitterForStars(props.action.price.amount)]}/> :
                undefined;
        };
        const makeEmoji = (text) => <span>{wrapEmojiText(text)}</span>;
        return <>
      <div class={styles.Label}>
        <Switch>
          <Match when={suggestedPost() && isChangeSuggestion()}>
            <I18nTsx key={props.fromPeerTitle ? 'SuggestedPosts.SuggestedAChange' : 'SuggestedPosts.YouSuggestedAChange'} args={props.fromPeerTitle ? [props.fromPeerTitle] : undefined}/>
          </Match>
          <Match when={suggestedPost()}>
            <I18nTsx key={props.fromPeerTitle ? 'SuggestedPosts.SuggestedAPost' : 'SuggestedPosts.YouSuggestedAPost'} args={props.fromPeerTitle ? [props.fromPeerTitle] : undefined}/>
          </Match>
          <Match when={((_a = props.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionSuggestedPostRefund'}>
            <I18nTsx key='SuggestedPosts.Refund' args={[<PeerTitleTsx peerId={savedPeerId()} onlyFirstName limitSymbols={LIMIT_SYMBOLS}/>]}/>
          </Match>
          <Match when={((_b = props.action) === null || _b === void 0 ? void 0 : _b._) === 'messageActionSuggestedPostApproval' && ((_d = (_c = props.action) === null || _c === void 0 ? void 0 : _c.pFlags) === null || _d === void 0 ? void 0 : _d.balance_too_low)}>
            <I18nTsx key='SuggestedPosts.BalanceTooLow' args={[wrapEmojiText('❌')]}/>
          </Match>
          <Match when={((_e = props.action) === null || _e === void 0 ? void 0 : _e._) === 'messageActionSuggestedPostApproval' && ((_g = (_f = props.action) === null || _f === void 0 ? void 0 : _f.pFlags) === null || _g === void 0 ? void 0 : _g.rejected)}>
            <I18nTsx key={props.fromPeerTitle ? 'SuggestedPosts.RejectedAPost' : 'SuggestedPosts.YouRejectedAPost'} args={props.fromPeerTitle ? [wrapEmojiText('❌'), props.fromPeerTitle] : [wrapEmojiText('❌')]}/>
          </Match>
          <Match when={((_h = props.action) === null || _h === void 0 ? void 0 : _h._) === 'messageActionSuggestedPostApproval'}>
            <I18nTsx key='SuggestedPosts.AgreementReached' args={[makeEmoji('🤝')]}/>
          </Match>
          <Match when={((_j = props.action) === null || _j === void 0 ? void 0 : _j._) === 'messageActionSuggestedPostSuccess'}>
            <I18nTsx key='SuggestedPosts.PostSuccess' args={[
                makeEmoji('✅'),
                <I18nTsx key='Stars' args={[numberThousandSplitterForStars(awardedStars())]}/>
            ]}/>
          </Match>
        </Switch>
      </div>

      <Show when={((_k = suggestedPost()) === null || _k === void 0 ? void 0 : _k.price) || ((_l = suggestedPost()) === null || _l === void 0 ? void 0 : _l.schedule_date)}>
        <div class={styles.Grid}>
          <Show when={suggestedPost().price}>
            <div class={styles.GridLabel}><I18nTsx key='SuggestedPosts.Price'/></div>
            <div class={styles.GridValue}>
              <I18nTsx key={suggestedPost().price._ === 'starsTonAmount' ? 'SuggestedPosts.TONAmount' : 'Stars'} args={[numberThousandSplitterForStars(suggestedPost().price.amount)]}/>
            </div>
          </Show>
          <Show when={suggestedPost().schedule_date}>
            <div class={styles.GridLabel}><I18nTsx key='SuggestedPosts.Time'/></div>
            <div class={styles.GridValue}>{formatFullSentTime(suggestedPost().schedule_date)}</div>
          </Show>
        </div>
      </Show>

      {((_m = props.action) === null || _m === void 0 ? void 0 : _m._) === 'messageActionSuggestedPostApproval' && props.action.reject_comment && (<div class={`${styles.Subtitle} ${styles.center}`}>
          "{props.action.reject_comment}"
        </div>)}

      {((_o = props.action) === null || _o === void 0 ? void 0 : _o._) === 'messageActionSuggestedPostApproval' && !((_q = (_p = props.action) === null || _p === void 0 ? void 0 : _p.pFlags) === null || _q === void 0 ? void 0 : _q.balance_too_low) && !((_s = (_r = props.action) === null || _r === void 0 ? void 0 : _r.pFlags) === null || _s === void 0 ? void 0 : _s.rejected) &&
                <>
          <I18nTsx class={styles.Subtitle} key={wasPublished() ? 'SuggestedPosts.AgreementReached.Published' : 'SuggestedPosts.AgreementReached.ToBePublished'} args={[makeEmoji('📅'), formatFullSentTime(props.action.schedule_date)]}/>

          <Show when={props.action.price}>
            <I18nTsx class={styles.Subtitle} key={chargedPeerId() ? 'SuggestedPosts.AgreementReached.HasBeenCharged' : 'SuggestedPosts.AgreementReached.YouHaveBeenCharged'} args={chargedPeerId() ?
                        [makeEmoji('💰'), <PeerTitleTsx peerId={chargedPeerId()} onlyFirstName limitSymbols={LIMIT_SYMBOLS}/>, chargedPrice()] :
                        [makeEmoji('💰'), chargedPrice()]}/>

            <I18nTsx class={styles.Subtitle} key='SuggestedPosts.AgreementReached.WillReceive' args={[makeEmoji('⏳'), <PeerTitleTsx peerId={props.message.peerId} limitSymbols={LIMIT_SYMBOLS}/>, '' + SUGGESTED_POST_WAIT_FOR_REWARD_HOURS]}/>

            <I18nTsx class={styles.Subtitle} key='SuggestedPosts.AgreementReached.WillBeRefunded' args={[makeEmoji('🔄'), <PeerTitleTsx peerId={props.message.peerId} limitSymbols={LIMIT_SYMBOLS}/>, '' + SUGGESTED_POST_WAIT_FOR_REWARD_HOURS]}/>
          </Show>
        </>}
    </>;
    }
});
export default SuggestedPostActionContent;
