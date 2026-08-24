var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { ButtonIconTsx } from '@components/buttonIconTsx';
import EmojiDocumentIcon from '@components/emojiDocumentIcon';
import { IconTsx } from '@components/iconTsx';
import ripple from '@components/ripple';
import Scrollable from '@components/scrollable2';
import { Skeleton } from '@components/skeleton';
import deferredPromise from '@helpers/cancellablePromise';
import { copyTextToClipboard } from '@helpers/clipboard';
import anchorCallback from '@helpers/dom/anchorCallback';
import createContextMenu from '@helpers/dom/createContextMenu';
import { keepMe } from '@helpers/keepMe';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import { requestRAF } from '@helpers/solid/requestRAF';
import classNames from '@helpers/string/classNames';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { children, createComputed, createEffect, createMemo, createReaction, createResource, createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import { Transition, TransitionGroup } from 'solid-transition-group';
import { EmojifyCheckbox, previewStyles, processEntities } from '@components/popups/previewCard';
import { usePopupContext } from '../indexTsx';
import styles from './bodyContent.module.scss';
import { useAiEditorPopupContext } from './context';
import showCreateTonePopup from './createTonePopup';
export { Divider, Original } from '@components/popups/previewCard';
keepMe(ripple);
export const Tabs = (props) => {
    return (<div class={styles.padded}>
      <div class={styles.tabs}>
        <For each={props.items}>{(item) => (<div use:ripple onClick={() => props.onTabChange(item.key)} class={styles.tab} classList={{
                [styles.active]: props.activeKey === item.key
            }}>
            <IconTsx class={styles.tabIcon} icon={item.icon}/>
            <I18nTsx class={styles.tabLabel} key={item.label}/>
          </div>)}</For>
      </div>
    </div>);
};
const MAX_CACHED_COMPOSED_MESSAGES = 50;
export const cachedComposedMessages = new Map();
const getCachedComposedMessageKey = (args) => {
    try {
        return JSON.stringify(args);
    }
    catch (_a) {
        return undefined;
    }
};
const getCachedComposedMessage = (args) => {
    const key = getCachedComposedMessageKey(args);
    return key ? cachedComposedMessages.get(key) : undefined;
};
const setCachedComposedMessage = (key, data) => {
    cachedComposedMessages.set(key, data);
    // Keep the cache bounded — evict the oldest entry (Map preserves insertion order)
    if (cachedComposedMessages.size > MAX_CACHED_COMPOSED_MESSAGES) {
        cachedComposedMessages.delete(cachedComposedMessages.keys().next().value);
    }
};
class ComposeError extends Error {
    constructor(isPremiumFlood) {
        super();
        this.isPremiumFlood = isPremiumFlood;
        this.name = 'ComposeError';
    }
}
export const Result = (props) => {
    const { rootScope, toastNew, wrapRichText, PopupPremium } = useHotReloadGuard();
    const { resultTextSignal: [, setResultText] } = useAiEditorPopupContext();
    const popupContext = usePopupContext();
    let appearDeferred = props.isAppearing ? deferredPromise() : undefined;
    if (appearDeferred) {
        const track = createReaction(() => {
            var _a;
            (_a = appearDeferred === null || appearDeferred === void 0 ? void 0 : appearDeferred.resolve) === null || _a === void 0 ? void 0 : _a.call(appearDeferred);
            appearDeferred = undefined;
        });
        track(() => props.isAppearing);
    }
    const [composedMessage] = createResource(() => props.composeMessageWithAiArgs, (args) => {
        const cached = getCachedComposedMessage(args);
        if (cached)
            return cached;
        return (() => __awaiter(void 0, void 0, void 0, function* () {
            const [result] = yield Promise.all([rootScope.managers.aiTonesManager.composeMessageWithAi(args), appearDeferred]);
            if (result.ok === false)
                throw new ComposeError(result.isPremiumFlood);
            const key = getCachedComposedMessageKey(args);
            if (key)
                setCachedComposedMessage(key, result.data);
            return result.data;
        }))();
    }, {
        initialValue: getCachedComposedMessage(props.composeMessageWithAiArgs)
    } /* Note that we need the 'pending' state when the initialValue is undefined - solved by `as {}` */);
    let scrollableRef, scrollableContextRef;
    const [skeletonHeight, setSkeletonHeight] = createSignal();
    const isPremiumFloodError = createMemo(() => composedMessage.error instanceof ComposeError && composedMessage.error.isPremiumFlood);
    const textToRender = createMemo(() => {
        if (composedMessage.state !== 'ready')
            return;
        const localComposedMessage = composedMessage();
        if (props.useDiffText)
            return localComposedMessage.diffText || localComposedMessage.resultText;
        return localComposedMessage.resultText;
    });
    createComputed(() => {
        if (composedMessage.state !== 'ready')
            return;
        setResultText(composedMessage().resultText);
        // Note that it needs to be cleared when switching to another tab
        onCleanup(() => {
            setResultText();
        });
    });
    createEffect(() => {
        if (composedMessage.state !== 'ready' && (scrollableRef === null || scrollableRef === void 0 ? void 0 : scrollableRef.isConnected)) {
            setSkeletonHeight(scrollableRef.clientHeight);
        }
    });
    const onCopyClick = () => __awaiter(void 0, void 0, void 0, function* () {
        if (composedMessage.state !== 'ready')
            return;
        const { text, html } = prepareTextWithEntitiesForCopying(composedMessage().resultText);
        try {
            yield copyTextToClipboard(text, html, { rethrow: true });
            toastNew({
                langPackKey: 'TextCopied'
            });
        }
        catch (_a) {
            toastNew({
                langPackKey: 'TextCopyFailed'
            });
        }
    });
    return (<>
      <div class={previewStyles.resultHeader}>
        <div class={previewStyles.resultTitleWrapper}>
          <Show when={props.overrideTitle} fallback={<I18nTsx key='AiEditor.Result' class={previewStyles.resultTitle}/>}>
            {props.overrideTitle}
          </Show>
          <ButtonIconTsx class={previewStyles.copyButton} classList={{
            [previewStyles.hidden]: composedMessage.state !== 'ready'
        }} icon='copy' onClick={onCopyClick}/>
        </div>
        <Show when={props.onEmojify}>
          <EmojifyCheckbox checked={props.emojify} onClick={props.onEmojify}/>
        </Show>
      </div>
      <div class={previewStyles.resultContent}>
        <Transition name='fade-2' mode='outin' onAfterEnter={(el) => {
            if (el === scrollableRef)
                requestRAF(() => {
                    var _a;
                    (_a = scrollableContextRef === null || scrollableContextRef === void 0 ? void 0 : scrollableContextRef.onSizeChange) === null || _a === void 0 ? void 0 : _a.call(scrollableContextRef);
                });
        }}>
          <Switch>
            <Match when={textToRender()} keyed>
              {(text) => (<Scrollable ref={scrollableRef} contextRef={(value) => void (scrollableContextRef = value)} relative class={previewStyles.richTextScrollable} withBorders='manual'>
                  <div class={classNames(previewStyles.richTextScrollableContent, previewStyles.nonInteractive)}>
                    {wrapRichText(text.text, { entities: processEntities(text.entities), middleware: createMiddleware().get() })}
                  </div>
                </Scrollable>)}
            </Match>
            <Match when={composedMessage.state === 'pending' || composedMessage.state === 'refreshing'}>
              <ResultSkeleton height={skeletonHeight()}/>
            </Match>
            <Match when>
              <div class={previewStyles.error}>
                <Show when={isPremiumFloodError()} fallback={<I18nTsx key='AiEditor.ComposeError'/>}>
                  <I18nTsx key='AiEditor.PremiumFlood' args={[
            anchorCallback(() => {
                popupContext === null || popupContext === void 0 ? void 0 : popupContext.hide();
                new PopupPremium().show();
            })
        ]}/>
                </Show>
              </div>
            </Match>
          </Switch>
        </Transition>
      </div>
    </>);
};
const ResultSkeleton = (props) => {
    return (<Skeleton.Div class={previewStyles.resultSkeleton} secondary style={props.height ? { height: props.height + 'px' } : undefined}/>);
};
export const Tone = (props) => {
    const { rootScope } = useHotReloadGuard();
    let div;
    createEffect(() => {
        if (!props.withContextMenu)
            return;
        const { destroy } = createContextMenu({
            buttons: [
                ...(props.withContextMenu.onEdit ? [
                    {
                        icon: 'edit',
                        text: 'Edit',
                        onClick: props.withContextMenu.onEdit
                    }
                ] : []),
                {
                    icon: 'forward',
                    text: 'Share',
                    onClick: props.withContextMenu.onShare
                },
                {
                    icon: 'delete',
                    text: props.withContextMenu.isSaved ? 'Remove' : 'Delete',
                    danger: true,
                    onClick: props.withContextMenu.onDelete
                }
            ],
            listenTo: div
        });
        onCleanup(() => destroy());
    });
    return (<div ref={div} class={styles.tone} classList={{
            [styles.active]: props.selected
        }} use:ripple onClick={props.onClick}>
      <EmojiDocumentIcon docId={props.docId} color={props.selected ? 'primary-color' : 'primary-text-color'} size={42} class={styles.toneIcon} managers={rootScope.managers}/>
      <div class={styles.toneName}>{props.name}</div>
      <Show when={props.withContextMenu}>
        <IconTsx icon='more' class={styles.toneContextMenuIcon}/>
      </Show>
    </div>);
};
export const CreateTone = (props) => {
    const { HotReloadGuard, rootScope } = useHotReloadGuard();
    return (<div class={styles.tone} use:ripple onClick={() => {
            showCreateTonePopup({
                onSubmit: (args) => __awaiter(void 0, void 0, void 0, function* () {
                    const createdTone = yield rootScope.managers.aiTonesManager.createTone(args);
                    props.onCreate(createdTone);
                }),
                HotReloadGuard
            });
        }}>
      <IconTsx class={styles.toneIcon} icon='edit_stars_add'/>
      <div class={styles.toneName}>
        <I18nTsx key='Create'/>
      </div>
    </div>);
};
export const useIsAppearing = (hasAnimation) => {
    const [isAppearing, setIsAppearing] = createSignal(true);
    const track = createReaction(() => setIsAppearing(false));
    const finishedAnimation = createMemo(() => !hasAnimation());
    requestRAF(() => {
        track(finishedAnimation);
    });
    return isAppearing;
};
export const useTransitionGroupWhenMeasured = () => {
    const [measured, setMeasured] = createSignal(false);
    const Wrapper = (props) => {
        const resolved = children(() => props.children);
        return (<Show when={measured()} fallback={resolved()}>
        <TransitionGroup name='fade-2' moveClass='t-move-std' onBeforeExit={el => {
                el.classList.add(styles.exit);
            }}>
          {resolved()}
        </TransitionGroup>
      </Show>);
    };
    return {
        Wrapper,
        onMeasured: () => setMeasured(true)
    };
};
