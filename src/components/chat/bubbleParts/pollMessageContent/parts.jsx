import { ConfettiContainer } from '@components/confetti';
import Space from '@components/space';
import PhotoTsx from '@components/wrappers/photoTsx';
import VideoTsx from '@components/wrappers/videoTsx';
import { keepMe } from '@helpers/keepMe';
import mediaSizes from '@helpers/mediaSizes';
import formatNumber from '@helpers/number/formatNumber';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import classNames from '@helpers/string/classNames';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createMemo, For, Match, onMount, Show, Switch } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { usePollMessageContentProps } from './context';
import { PollWebPageMedia } from './PollWebPageMedia';
import styles from './styles.module.scss';
import { dataPollViewerIdx } from './utils';
keepMe(dataPollViewerIdx);
export const AvatarGroup = (props) => {
    const { AvatarNewTsx } = useHotReloadGuard();
    const contextProps = usePollMessageContentProps();
    return (<div class={styles.avatarGroup}>
      <For each={props.peerIds.slice(0, 3)}>
        {(peerId, index) => (<div class={styles.avatarGroupItem} classList={{
                [styles.pushOverNext]: index() > 0,
                [styles.outgoing]: contextProps.isOutgoing
            }}>
            <div class={styles.avatarGroupItemWrapper}>
              <AvatarNewTsx class={styles.avatarGroupItemAvatar} size={22} peerId={peerId}/>
            </div>
          </div>)}
      </For>
    </div>);
};
export const Explanation = (props) => {
    var _a, _b, _c, _d, _e;
    const { TranslatableMessageTsx, DocumentTsx } = useHotReloadGuard();
    const contextProps = usePollMessageContentProps();
    const middleware = createMiddleware().get();
    return (<div class={'reply quote-like quote-like-border ' + styles.explanation}>
      <div class='reply-content'>
        <div class='reply-title'>
          <I18nTsx key='Chat.Quiz.Explanation'/>
        </div>
        <Show when={props.text}>
          <div class={classNames(styles.explanationText, 'reply-subtitle')}>
            <TranslatableMessageTsx peerId={contextProps.peerId} textWithEntities={{ _: 'textWithEntities', text: props.text, entities: unwrap(props.entities) }} richTextOptions={{ middleware, loadPromises: unwrap(contextProps.loadPromises) }}/>
          </div>
        </Show>
        <Show when={props.webPage} keyed>
          {(webPage) => (<>
              <Space amount='0.5rem'/>
              <PollWebPageMedia class={styles.explanationWebPage} webPage={webPage}/>
            </>)}
        </Show>
        <Show when={props.photo || props.video || props.geo}>
          <Space amount='0.5rem'/>
          <div class={styles.explanationMedia} use:dataPollViewerIdx={props.pollViewerPayload}>
            <Switch>
              <Match when={props.photo}>
                <PhotoTsx photo={props.photo} loadPromises={unwrap(contextProps.loadPromises)} autoDownloadSize={(_a = contextProps.autoDownload) === null || _a === void 0 ? void 0 : _a.photo} uploadingFileName={(_b = contextProps.uploadingFileNames) === null || _b === void 0 ? void 0 : _b.explanation}/>
              </Match>
              <Match when={props.video}>
                <VideoTsx doc={props.video} loadPromises={unwrap(contextProps.loadPromises)} group={contextProps.animationGroup} autoDownload={unwrap(contextProps.autoDownload)} boxWidth={mediaSizes.active.regular.width} boxHeight={mediaSizes.active.regular.height} withPreview lazyLoadQueue={unwrap(contextProps.lazyLoadQueue) || undefined} observer={unwrap(contextProps.observer)} uploadingFileName={(_c = contextProps.uploadingFileNames) === null || _c === void 0 ? void 0 : _c.explanation}/>
              </Match>
              <Match when={props.geo}>
                <GeoPreview class={styles.geo} geo={props.geo}/>
              </Match>
            </Switch>
          </div>
        </Show>

        <Show when={props.document && !props.photo && !props.video}>
          <Space amount='0.5rem'/>
          <div class={styles.explanationDocument}>
            <DocumentTsx message={contextProps.message} doc={props.document} slot={0.2} loadPromises={unwrap(contextProps.loadPromises)} lazyLoadQueue={unwrap(contextProps.lazyLoadQueue) || undefined} autoDownloadSize={(_d = contextProps.autoDownload) === null || _d === void 0 ? void 0 : _d.file} sizeType='documentName' canTranscribeVoice={false} uploadingFileName={(_e = contextProps.uploadingFileNames) === null || _e === void 0 ? void 0 : _e.explanation}/>
          </div>
        </Show>
      </div>
    </div>);
};
export const PollType = (props) => {
    const key = createMemo(() => {
        if (props.closed)
            return 'Chat.Poll.Type.Closed';
        if (props.hasCorrectAnswer)
            return props.showWhoVoted ? 'Chat.Poll.Type.Quiz' : 'Chat.Poll.Type.AnonymousQuiz';
        return props.showWhoVoted ? 'Chat.Poll.Type.Public' : 'Chat.Poll.Type.Anonymous';
    });
    return (<I18nTsx key={key()}/>);
};
export const PollVotes = (props) => {
    const key = createMemo(() => {
        if (!props.votersCount) {
            if (props.closed)
                return 'Chat.Poll.TotalVotesResultEmpty';
            else
                return 'Chat.Poll.TotalVotesEmpty';
        }
        if (props.hasCorrectAnswer)
            return 'Chat.Quiz.MembersAnswered';
        return 'Chat.Poll.MembersVoted';
    });
    return (<I18nTsx key={key()} args={[formatNumber(props.votersCount, 1)]}/>);
};
export const AutoStartedConfetti = (props) => {
    let ref;
    onMount(() => {
        ref === null || ref === void 0 ? void 0 : ref.create({
            mode: 'poppers',
            size: 4,
            speedScale: 0.6,
            count: 50
        });
    });
    return (<ConfettiContainer onEnd={props.onEnd} ref={ref}/>);
};
export const GeoPreview = (props) => {
    const { wrapGeo } = useHotReloadGuard();
    const contextProps = usePollMessageContentProps();
    let attachmentDiv;
    onMount(() => {
        var _a;
        const middleware = createMiddleware().get();
        wrapGeo({
            messageMedia: props.geo,
            attachmentDiv,
            wrapOptions: {
                middleware,
                lazyLoadQueue: unwrap(contextProps.lazyLoadQueue) || undefined,
                animationGroup: contextProps.animationGroup
            },
            middleware,
            loadPromises: (_a = unwrap(contextProps.loadPromises)) !== null && _a !== void 0 ? _a : [],
            date: contextProps.message.date
        });
    });
    return <div ref={(el) => attachmentDiv = el} class={props.class}/>;
};
