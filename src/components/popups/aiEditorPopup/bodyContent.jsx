var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { SEND_WHEN_ONLINE_TIMESTAMP } from '@appManagers/constants';
import { AutoHeight } from '@components/autoHeight';
import Button from '@components/buttonTsx';
import SelectedEffect from '@components/chat/selectedEffect';
import SendContextMenu from '@components/chat/sendContextMenu';
import { IconTsx } from '@components/iconTsx';
import showScheduleSendingPopup from '@components/popups/scheduleSendingPopup';
import Scrollable from '@components/scrollable2';
import Space from '@components/space';
import debounce from '@helpers/schedulers/debounce';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import { useObserveResize } from '@hooks/useObserveResize';
import rootScope from '@lib/rootScope';
import { createSignal, Match, onMount, Show, Switch } from 'solid-js';
import { Transition } from 'solid-transition-group';
import styles from './bodyContent.module.scss';
import { useAiEditorPopupContext } from './context';
import { FixTab } from './fixTab';
import { Tabs, useIsAppearing } from './parts';
import { StyleTab } from './styleTab';
import { TranslateTab } from './translateTab';
var TabKey;
(function (TabKey) {
    TabKey[TabKey["Translate"] = 0] = "Translate";
    TabKey[TabKey["Style"] = 1] = "Style";
    TabKey[TabKey["Fix"] = 2] = "Fix";
})(TabKey || (TabKey = {}));
;
export const AiEditorPopupBodyContent = () => {
    const { peerId, isScheduled, onApply, onSend, canSendWhenOnline, resultTextSignal: [resultText] } = useAiEditorPopupContext();
    const [effect, setEffect] = createSignal();
    const sendResult = (options) => {
        const text = resultText();
        if (!text)
            return;
        onSend(text, Object.assign(Object.assign({}, options), { effect: effect() }));
    };
    const openScheduleAndSend = () => __awaiter(void 0, void 0, void 0, function* () {
        showScheduleSendingPopup({
            canSendWhenOnline: yield (canSendWhenOnline === null || canSendWhenOnline === void 0 ? void 0 : canSendWhenOnline()),
            onPick: (timestamp, repeatPeriod) => sendResult({
                scheduleDate: timestamp,
                scheduleRepeatPeriod: repeatPeriod
            })
        });
    });
    const handleSendClick = () => {
        if (!resultText())
            return;
        // In a scheduled-messages chat, sending must always go through the schedule popup
        if (isScheduled) {
            openScheduleAndSend();
            return;
        }
        sendResult();
    };
    const [activeTab, setActiveTab] = createSignal(TabKey.Style);
    const [hasTransition, setHasTransition] = createSignal(false);
    const [scrollableEl, setScrollableEl] = createSignal();
    const [scrollableContentEl, setScrollableContentEl] = createSignal();
    let scrollableContextRef;
    const updateScrollable = debounce(() => {
        scrollableContextRef === null || scrollableContextRef === void 0 ? void 0 : scrollableContextRef.onSizeChange();
    }, 100, false, true);
    useObserveResize(scrollableContentEl, updateScrollable);
    useObserveResize(scrollableEl, updateScrollable);
    return (<div class={styles.bodyContent}>
      <Tabs items={[
            { label: 'Translate', icon: 'premium_translate', key: TabKey.Translate },
            { label: 'AiEditor.Style', icon: 'edit_stars', key: TabKey.Style },
            { label: 'AiEditor.Fix', icon: 'search_check', key: TabKey.Fix }
        ]} activeKey={activeTab()} onTabChange={setActiveTab}/>
      <Space amount='0.5rem'/>
      <Scrollable ref={setScrollableEl} class={styles.scrollable} relative withBorders='both' contextRef={(value) => void (scrollableContextRef = value)}>
        <div class={styles.scrollableContent}> {/* Need a separate wrapper for padding */}
          <AutoHeight ref={setScrollableContentEl} outerClass={styles.autoHeight} hasTransition={hasTransition()} overflowHidden>
            <Transition name='fade-2' onBeforeExit={(el) => {
            el.classList.add(styles.exit);
            setHasTransition(true);
        }} onAfterExit={() => setHasTransition(false)} onBeforeEnter={() => setHasTransition(true)} onAfterEnter={() => setHasTransition(false)}>
              <Switch>
                <Match when={activeTab() === TabKey.Translate}>
                  {(_) => {
            const isAppearing = useIsAppearing(hasTransition);
            return <div><TranslateTab isAppearing={isAppearing()}/></div>;
        }}
                </Match>
                <Match when={activeTab() === TabKey.Style}>
                  <div><StyleTab /></div>
                </Match>
                <Match when={activeTab() === TabKey.Fix}>
                  {(_) => {
            const isAppearing = useIsAppearing(hasTransition);
            return <div><FixTab isAppearing={isAppearing()}/></div>;
        }}
                </Match>
              </Switch>
            </Transition>
          </AutoHeight>
        </div>
      </Scrollable>
      <Space amount='0.5rem'/>
      <div class={styles.footerButtons}>
        <Button class={styles.applyButton} primaryFilled disabled={!resultText()} onClick={() => {
            if (!resultText())
                return;
            onApply(resultText());
        }}>
          <I18nTsx key='Apply'/>
        </Button>
        <Show when={onSend} keyed>
          {(_send) => {
            let sendButton;
            const withEffects = () => peerId.isUser() && peerId !== rootScope.myId;
            // The send context menu is not available in a scheduled-messages chat
            if (!isScheduled) {
                onMount(() => {
                    const sendMenu = new SendContextMenu({
                        onSilentClick: () => sendResult({ silent: true }),
                        onScheduleClick: openScheduleAndSend,
                        onSendWhenOnlineClick: () => sendResult({ scheduleDate: SEND_WHEN_ONLINE_TIMESTAMP }),
                        onOpen: () => !!resultText(),
                        openSide: 'top-left',
                        onContextElement: sendButton,
                        middleware: createMiddleware().get(),
                        canSendWhenOnline,
                        onRef: (element) => sendButton.parentElement.append(element),
                        withEffects,
                        effect,
                        onEffect: setEffect
                    });
                    sendMenu.setPeerParams({ peerId, isPaid: false });
                });
            }
            return (
            // The selected effect badge overflows the button, which clips its
            // own content, so it lives in this wrapper alongside the button
            <div class={styles.sendButtonWrapper}>
                <Button ref={sendButton} class={styles.sendButton} primaryFilled disabled={!resultText()} onClick={handleSendClick}>
                  <IconTsx class={styles.sendButtonIcon} icon='logo'/>
                </Button>
                <Show when={!isScheduled}>
                  <SelectedEffect effect={effect}/>
                </Show>
              </div>);
        }}
        </Show>
      </div>
    </div>);
};
