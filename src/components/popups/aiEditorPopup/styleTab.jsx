var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import fieldSectionStyles from '@/scss/modulePartials/fieldSectionPanel.module.scss';
import { AutoHeight } from '@components/autoHeight';
import { IconTsx } from '@components/iconTsx';
import Scrollable from '@components/scrollable2';
import { Skeleton } from '@components/skeleton';
import Space from '@components/space';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { HeightTransition } from '@helpers/solid/heightTransition';
import { I18nTsx } from '@helpers/solid/i18n';
import { useEdgeAutoScroll } from '@helpers/solid/useEdgeAutoScroll';
import classNames from '@helpers/string/classNames';
import useElementSize from '@hooks/useElementSize';
import { useScrollPosition } from '@hooks/useScrollPosition';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { batch, createComputed, createMemo, createResource, createSignal, For, Show, useContext } from 'solid-js';
import { createStore, reconcile, unwrap } from 'solid-js/store';
import { Transition, TransitionGroup } from 'solid-transition-group';
import { usePopupContext } from '../indexTsx';
import styles from './bodyContent.module.scss';
import { AiEditorPopupContext } from './context';
import showCreateTonePopup from './createTonePopup';
import { CreatorLink } from './creatorLink';
import { useMaxSavedTones } from './limits';
import { cachedComposedMessages, CreateTone, Divider, Original, Result, Tone } from './parts';
import track from '@helpers/solid/track';
export const StyleTab = () => {
    const { rootScope } = useHotReloadGuard();
    const popupContext = usePopupContext();
    const context = useContext(AiEditorPopupContext);
    const { text: originalText, initialTones } = context;
    const hasArrows = !IS_TOUCH_SUPPORTED;
    const [emojify, setEmojify] = createSignal(false);
    const [tonesListEl, setTonesListEl] = createSignal();
    const [selectedTone, setSelectedTone] = createSignal();
    const maxSavedTones = useMaxSavedTones();
    const scrollableSize = hasArrows ? useElementSize(tonesListEl) : { width: 0, height: 0 };
    const scrollLeft = hasArrows ? useScrollPosition(tonesListEl, 'x') : () => 0;
    const isScrolledLeft = () => scrollLeft() <= 1;
    const isScrolledRight = () => !tonesListEl() || tonesListEl().scrollWidth - scrollLeft() - scrollableSize.width <= 1;
    const selectedToneAuthorId = createMemo(() => {
        var _a;
        const tone = selectedTone();
        const peerId = (tone === null || tone === void 0 ? void 0 : tone._) === 'aiComposeTone' ? (_a = tone.author_id) === null || _a === void 0 ? void 0 : _a.toPeerId() : undefined;
        return peerId !== rootScope.myId ? peerId : undefined;
    });
    const [tonesResource] = createResource(() => initialTones ? undefined : true, () => rootScope.managers.aiTonesManager.getTones(), initialTones ? { initialValue: initialTones } : undefined);
    const [tones, setTones] = createStore([]);
    createComputed(() => {
        if (tonesResource.state !== 'ready')
            return;
        setTones(tonesResource());
        // keeps the original reference to the mutable tones, will basically keep the same data when switching between tabs
        context.initialTones = unwrap(tones);
    });
    const savedTones = () => tones.filter(tone => tone._ === 'aiComposeTone').length;
    if (hasArrows) {
        useEdgeAutoScroll({
            axis: () => 'horizontal',
            container: tonesListEl,
            listenTo: () => popupContext.element,
            innerThreshold: () => 32,
            outerThreshold: () => 16,
            interval: () => 320,
            startInterval: () => 800,
            startDelay: () => 200,
            padding: () => 4,
            rampFactor: () => 0.75
        });
    }
    const onSelectTone = (tone) => {
        if (tone === selectedTone())
            setSelectedTone();
        else
            setSelectedTone(tone);
    };
    const selectedToneSlugOrId = () => {
        const localSelectedTone = selectedTone();
        if (!localSelectedTone)
            return undefined;
        if (localSelectedTone._ === 'aiComposeTone') {
            // Make sure the request refires when tone data changes
            track(() => (Object.assign({}, localSelectedTone)));
            return localSelectedTone.id.toString();
        }
        return localSelectedTone.tone;
    };
    const getToneContextMenu = (tone) => {
        if (tone._ !== 'aiComposeTone')
            return undefined;
        const isSaved = !tone.pFlags.creator;
        const onEdit = useEditTone({ tone, tones, setTones });
        const onShare = useShareTone({ tone });
        const onDelete = useDeleteTone({ tone, isSaved, setTones });
        return {
            isSaved,
            onEdit,
            onShare,
            onDelete
        };
    };
    return (<div>
      <div class={styles.sectionWrapper}>
        <div class={styles.section}>
          <Transition name='fade-2' mode='outin'>
            <Show when={tonesResource.state === 'ready'} fallback={<Scrollable class={styles.tonesList} ref={setTonesListEl} axis='x' relative>
                <Show when={tonesResource.state === 'pending'}>
                  {[1, 2, 3, 4].map(() => (<div class={styles.toneSkeleton}>
                      <Skeleton.Div class={styles.toneSkeletonIcon} secondary></Skeleton.Div>
                      <Skeleton.Div class={styles.toneSkeletonText} textLine secondary></Skeleton.Div>
                    </div>))}
                </Show>
              </Scrollable>}>
              <Scrollable class={styles.tonesList} ref={setTonesListEl} axis='x' relative>
                <TransitionGroup name='fade-2' moveClass='t-move' onBeforeExit={(el) => el.classList.add(styles.exit)}>
                  <For each={tones}>
                    {(tone) => (<Tone docId={tone.emoji_id} name={tone.title} selected={tone === selectedTone()} onClick={[onSelectTone, tone]} withContextMenu={getToneContextMenu(tone)}/>)}
                  </For>
                  <Show when={savedTones() < maxSavedTones()}>
                    <CreateTone onCreate={(createdTone) => {
            var _a;
            (_a = tonesListEl()) === null || _a === void 0 ? void 0 : _a.scrollTo({ left: 0, behavior: 'instant' });
            setTones(prev => [createdTone, ...prev]);
        }}/>
                  </Show>
                </TransitionGroup>
              </Scrollable>
            </Show>
          </Transition>
        </div>
        {hasArrows && (<>
            <IconTsx class={classNames(styles.sectionArrow, styles.sectionArrowLeft)} classList={{
                [styles.hidden]: isScrolledLeft()
            }} icon='arrowhead'/>
            <IconTsx class={classNames(styles.sectionArrow, styles.sectionArrowRight)} classList={{
                [styles.hidden]: isScrolledRight()
            }} icon='arrowhead'/>
          </>)}
      </div>
      <Space amount='1rem'/>
      <AutoHeight outerClass={styles.tabContent}>
        <TransitionGroup name='fade-2' moveClass='t-move-std' onBeforeExit={el => {
            if (!(el instanceof HTMLElement))
                return;
            el.classList.add(styles.exit);
        }}>
          {/* Don't care about isAppearing here, original content is always initially uncollapsed */}
          <Original isAppearing={false} text={originalText} onEmojify={!emojify() && !selectedTone() ? () => setEmojify(true) : undefined}/>
          <Show when={emojify() || selectedTone()}>
            <Divider />
            <Result emojify={emojify()} onEmojify={() => setEmojify(!emojify())} composeMessageWithAiArgs={{
            text: originalText,
            toneNameOrId: selectedToneSlugOrId(),
            emojify: emojify()
        }}/>
          </Show>
        </TransitionGroup>
      </AutoHeight>
      <HeightTransition>
        <Show when={selectedToneAuthorId()}>
          {(authorId) => (<div style={{ overflow: 'hidden' }}>
              <div class={fieldSectionStyles.fieldSectionCaption}>
                <I18nTsx key='AiEditor.StyleBy' args={[
                <CreatorLink peerId={authorId()} onClick={() => popupContext.hide()}/>
            ]}/>
              </div>
            </div>)}
        </Show>
      </HeightTransition>
    </div>);
};
const useEditTone = ({ tone, tones, setTones }) => {
    const { rootScope, HotReloadGuard } = useHotReloadGuard();
    if (!tone.pFlags.creator)
        return;
    return () => {
        showCreateTonePopup({
            HotReloadGuard,
            initialValues: {
                title: tone.title,
                emojiId: tone.emoji_id,
                prompt: tone.prompt,
                displayAuthor: !!tone.author_id
            },
            titleLangKey: 'AiEditor.NewStyle.TitleEdit',
            submitLangKey: 'Save',
            errorLangKey: 'AiEditor.NewStyle.ErrorEdit',
            onSubmit: (payload) => __awaiter(void 0, void 0, void 0, function* () {
                const updatedTone = yield rootScope.managers.aiTonesManager.editTone(Object.assign({ toneId: tone.id.toString() }, payload));
                for (const [key] of cachedComposedMessages) {
                    try {
                        const keyData = JSON.parse(key);
                        if (keyData.toneNameOrId.toString() === tone.id.toString())
                            cachedComposedMessages.delete(key);
                    }
                    catch (_a) { }
                }
                const prevTone = tones.find(t => t._ === 'aiComposeTone' && t.id.toString() === tone.id.toString());
                if (!prevTone)
                    return;
                batch(() => {
                    setTones(prev => [
                        prevTone,
                        ...prev.filter(t => t._ !== 'aiComposeTone' || t.id.toString() !== tone.id.toString())
                    ]);
                    setTones(0, reconcile(updatedTone));
                });
            })
        });
    };
};
const useShareTone = ({ tone }) => {
    const { rootScope, showSharingPickerPopup, PaidMessagesInterceptor } = useHotReloadGuard();
    return () => {
        showSharingPickerPopup({
            onSelect: (_a) => __awaiter(void 0, [_a], void 0, function* ([peer]) {
                if (!peer)
                    return;
                const preparedPaymentResult = yield PaidMessagesInterceptor.prepareStarsForPayment({
                    peerId: peer.peerId,
                    messageCount: 1
                });
                if (preparedPaymentResult === PaidMessagesInterceptor.PaymentRejectedSymbol)
                    throw new Error();
                const link = 'https://t.me/addstyle/' + tone.slug;
                rootScope.managers.appMessagesManager.sendText({
                    peerId: peer.peerId,
                    threadId: peer.threadId,
                    replyToMonoforumPeerId: peer.monoforumThreadId,
                    text: link,
                    confirmedPaymentResult: preparedPaymentResult
                });
            })
        });
    };
};
const useDeleteTone = ({ tone, isSaved, setTones }) => {
    const { rootScope, toastNew, confirmationPopup } = useHotReloadGuard();
    return () => __awaiter(void 0, void 0, void 0, function* () {
        try {
            if (isSaved) {
                yield rootScope.managers.aiTonesManager.removeSavedTone(tone.id);
            }
            else {
                try {
                    yield confirmationPopup({
                        titleLangKey: 'AiEditor.DeleteStyle.Title',
                        descriptionLangKey: 'AiEditor.DeleteStyle.Description',
                        button: { langKey: 'Delete', isDanger: true }
                    });
                }
                catch (_a) {
                    return;
                }
                yield rootScope.managers.aiTonesManager.deleteTone(tone.id.toString());
            }
            setTones(prev => prev.filter(t => t._ !== 'aiComposeTone' || t.id !== tone.id));
        }
        catch (_b) {
            toastNew({
                langPackKey: 'AiEditor.StyleRemoveError'
            });
        }
    });
};
