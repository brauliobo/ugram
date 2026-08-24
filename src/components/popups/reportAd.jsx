var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement, { createPopup, PopupContext } from '@components/popups/indexTsx';
import { ChatType } from '@components/chat/chatType';
import { createSignal, For, createResource, createEffect, onCleanup, createMemo, untrack, useContext } from 'solid-js';
import Section from '@components/section';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { TransitionGroup } from '@helpers/solid/transitionGroup';
import TransitionSlider from '@components/transition';
import { i18n } from '@lib/langPack';
import { toastNew } from '@components/toast';
import Icon from '@components/icon';
import rootScope from '@lib/rootScope';
import preloadAnimatedEmojiSticker from '@helpers/preloadAnimatedEmojiSticker';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import InputField from '@components/inputField';
import createMiddleware from '@helpers/solid/createMiddleware';
import Button from '@components/buttonTsx';
import classNames from '@helpers/string/classNames';
import Row from '@components/rowTsx';
import Scrollable from '@components/scrollable2';
const STICKER_EMOJI = '👮‍♀️';
const getTerminalState = (result) => {
    const hasReported = result._ === 'channels.sponsoredMessageReportResultReported' || result._ === 'reportResultReported';
    const hasHidden = result._ === 'channels.sponsoredMessageReportResultAdsHidden';
    return hasReported || hasHidden ? { hasReported } : undefined;
};
export default function showReportAdPopup(type, report, onAdHide, onError, initial) {
    var _a;
    preloadAnimatedEmojiSticker(STICKER_EMOJI);
    const finishReport = (hasReported) => {
        onAdHide === null || onAdHide === void 0 ? void 0 : onAdHide();
        toastNew({ langPackKey: type === 'ad' ? (hasReported ? 'Ads.Reported' : 'AdHidden') : 'Reported2' });
    };
    // * returns whether the popup should hide, and toasts otherwise
    const handleError = (err, option, text) => {
        console.error('report error', err);
        if (onError === null || onError === void 0 ? void 0 : onError(err, option, text)) {
            return true;
        }
        toastNew({ langPackKey: 'Error.AnError' });
        return false;
    };
    function Inner(props) {
        const context = useContext(PopupContext);
        const transitions = new WeakMap();
        const [sections, setSections] = createSignal([]);
        const [activeSection, setActiveSection] = createSignal();
        function renderSection(result, prevText) {
            const [option, setOption] = createSignal(undefined, { equals: false });
            const [data] = createResource(() => { var _a; return (_a = option()) === null || _a === void 0 ? void 0 : _a.option; }, (option) => report(option).catch((err) => {
                if (handleError(err, option)) {
                    context.hide();
                }
                setOption(); // reset for another click
                return undefined;
            }));
            const onReport = (hasReported) => {
                context.hide();
                finishReport(hasReported);
            };
            createEffect(() => {
                const _data = data();
                if (!_data) {
                    return;
                }
                const terminal = getTerminalState(_data);
                if (terminal) {
                    onReport(terminal.hasReported);
                    return;
                }
                const rendered = renderSection(_data, untrack(option).text);
                const middleware = createMiddleware().get();
                rendered.readyPromise.then(() => {
                    if (!middleware())
                        return;
                    setSections((sections) => [
                        ...sections,
                        rendered
                    ]);
                });
                setOption(); // reset for another click
            });
            const [transition, setTransition] = createSignal(false);
            let timeout;
            const onTransition = (e) => {
                if (e.target !== container) {
                    return;
                }
                const isStart = e.type === 'transitionstart';
                setTransition(isStart);
                clearTimeout(timeout);
                if (isStart) { // * fix
                    timeout = window.setTimeout(() => {
                        setTransition(false);
                    }, 300);
                }
            };
            let maxHeight, setMaxHeight;
            let stickerDiv, inputField, sendButton;
            let readyPromise = Promise.resolve();
            const isComment = result._ === 'reportResultAddComment';
            if (isComment) {
                stickerDiv = document.createElement('div');
                const size = 130;
                readyPromise = wrapStickerEmoji({
                    div: stickerDiv,
                    emoji: STICKER_EMOJI,
                    width: size,
                    height: size,
                    middleware: createMiddleware().get()
                }).then(({ render }) => render);
                inputField = new InputField({
                    label: 'ReportHint',
                    maxLength: 512,
                    placeholder: result.pFlags.optional ? 'Report2CommentOptional' : 'Report2Comment',
                    required: !result.pFlags.optional
                });
                [maxHeight, setMaxHeight] = createSignal();
            }
            else {
                maxHeight = () => 48 * result.options.length;
            }
            let container, caption;
            const activeHeight = createMemo(() => {
                const section = activeSection();
                const height = section === null || section === void 0 ? void 0 : section.maxHeight();
                return height && section.isComment && !isComment ? height - 64 : height;
            });
            const inner = isComment ? (<>
          {stickerDiv}
          {inputField.container}
        </>) : (<For each={result.options}>
          {(option) => {
                    return (<Row clickable={() => setOption(option)}>
                <Row.Title>{wrapEmojiText(option.text)}</Row.Title>
                <Row.RightContent>{Icon('next', 'popup-report-ad-option-arrow-icon')}</Row.RightContent>
              </Row>);
                }}
        </For>);
            (<Section ref={container} name={'title' in result ? wrapEmojiText(result.title) : undefined} caption={type === 'ad' ? 'ReportAdLearnMore' : (isComment ? 'ReportInfo' : undefined)} captionRef={(ref) => caption = ref} class="popup-report-ad-tab tabs-tab" noShadow noDelimiter onTransitionStart={onTransition} onTransitionEnd={onTransition}>
          <div class={classNames('popup-report-ad-tab-options')} style={{ height: (activeHeight() || maxHeight()) + 'px' }}>
            {inner}
          </div>
        </Section>);
            transitions.set(container, transition);
            onCleanup(() => transitions.delete(container));
            if (isComment) {
                const [disabled, setDisabled] = createSignal(false);
                (<Button ref={sendButton} disabled={disabled()} class="btn-primary btn-color-primary popup-report-ad-send-button" text="Report2Send" onClick={() => __awaiter(this, void 0, void 0, function* () {
                        setDisabled(true);
                        inputField.input.contentEditable = 'false';
                        try {
                            yield report(result.option, inputField.value);
                            onReport(true);
                        }
                        catch (err) {
                            if (handleError(err, result.option, inputField.value)) {
                                context.hide();
                                return;
                            }
                            setDisabled(false);
                            inputField.input.contentEditable = 'true';
                        }
                    })}/>);
                const onChange = () => {
                    setDisabled(!inputField.isValid());
                    setMaxHeight((inputField.value ? inputField.container.offsetHeight : 54) + 142 + 147);
                };
                inputField.input.addEventListener('input', onChange);
                onChange();
                caption.classList.add('popup-report-ad-comment-caption');
                caption.after(sendButton);
            }
            return { container, transition, maxHeight, prevText, readyPromise, isComment };
        }
        setSections([
            renderSection(props.reportResult)
        ]);
        createEffect(() => {
            const _sections = sections();
            transition(_sections.length - 1);
            headerTransition(_sections.length === 1 ? 0 : 1);
            if (!untrack(activeSection)) {
                setActiveSection(_sections[_sections.length - 1]);
            }
        });
        let container;
        const body = (<div ref={container} class="popup-report-ad-tabs tabs-container">
        <TransitionGroup transitions={transitions}>
          {sections().map(({ container }) => container)}
        </TransitionGroup>
      </div>);
        const transition = TransitionSlider({
            content: container,
            type: 'tabs',
            transitionTime: 150,
            animateFirst: false,
            onTransitionStartAfter: () => {
                setActiveSection(sections()[sections().length - 1]);
            }
        });
        const prevText = createMemo((prev) => { var _a, _b; return (_b = (_a = activeSection()) === null || _a === void 0 ? void 0 : _a.prevText) !== null && _b !== void 0 ? _b : prev; });
        const titleKey = type === 'ad' ? 'ReportAd' : 'ReportChat';
        let titleRef;
        const title = (<div ref={titleRef} class="transition slide-fade">
        <div class="transition-item">{i18n(titleKey)}</div>
        <div class="transition-item">
          <div class="popup-report-ad-header-rows">
            <div class="popup-report-ad-header-title">{i18n(titleKey)}</div>
            <div class="popup-report-ad-header-subtitle">{wrapEmojiText(prevText())}</div>
          </div>
        </div>
      </div>);
        const headerTransition = TransitionSlider({
            content: titleRef,
            type: 'slide-fade',
            transitionTime: 400,
            isHeavy: false
        });
        return (<>
        <PopupElement.Header>
          <PopupElement.CloseButton canGoBack={sections().length > 1} onBackClick={() => {
                setSections((sections) => sections.slice(0, -1));
            }}/>
          <PopupElement.Title>{title}</PopupElement.Title>
        </PopupElement.Header>
        <PopupElement.Body>
          <Scrollable>
            {body}
          </Scrollable>
        </PopupElement.Body>
      </>);
    }
    report((_a = initial === null || initial === void 0 ? void 0 : initial.option) !== null && _a !== void 0 ? _a : new Uint8Array, initial === null || initial === void 0 ? void 0 : initial.text).then((reportResult) => {
        // * a seeded first request can complete the report right away
        const terminal = getTerminalState(reportResult);
        if (terminal) {
            finishReport(terminal.hasReported);
            return;
        }
        createPopup(() => (<PopupElement class="popup-report-ad" closable old show>
        <Inner reportResult={reportResult}/>
      </PopupElement>));
    }, (err) => {
        var _a;
        handleError(err, (_a = initial === null || initial === void 0 ? void 0 : initial.option) !== null && _a !== void 0 ? _a : new Uint8Array, initial === null || initial === void 0 ? void 0 : initial.text);
    });
}
export function showAdReport(sponsoredMessage, onAdHide) {
    showReportAdPopup('ad', (option) => rootScope.managers.appMessagesManager.reportSponsoredMessage(sponsoredMessage.random_id, option), onAdHide);
}
export function showMessageReport(peerId, mids, onFinish) {
    showReportAdPopup('message', (option, text) => rootScope.managers.appMessagesManager.reportMessages(peerId, mids, option, text), onFinish);
}
export function showPeerReport(peerId) {
    let selecting = false;
    showReportAdPopup('peer', (option, text) => rootScope.managers.appMessagesManager.reportMessages(peerId, [], option, text), undefined, (err, option, text) => {
        if ((err === null || err === void 0 ? void 0 : err.type) !== 'MESSAGE_ID_REQUIRED') {
            return false;
        }
        // * the server wants specific messages for this report option,
        // * ask the user to select them like tdesktop does
        if (!selecting) {
            selecting = true;
            selectMessagesToReport(peerId, option, text);
        }
        return true;
    });
}
// * continuation of a peer report after MESSAGE_ID_REQUIRED: re-sends the report
// * with the selected messages and the previously chosen option, the server
// * resumes the flow from there (comment step, next options or reported)
export function showSelectedMessagesReport(peerId, mids, option, text, onFinish) {
    showReportAdPopup('peer', (option, text) => rootScope.managers.appMessagesManager.reportMessages(peerId, mids, option, text), onFinish, undefined, { option, text });
}
function selectMessagesToReport(peerId, option, text) {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: appImManager } = yield import('@lib/appImManager');
        const chat = appImManager.chat;
        if ((chat === null || chat === void 0 ? void 0 : chat.peerId) !== peerId || chat.type !== ChatType.Chat) {
            return;
        }
        chat.selection.enterReportSelection({ option, text });
        toastNew({ langPackKey: 'Report2SelectMessages' });
    });
}
export function showStoryReport(peerId, ids, onFinish) {
    showReportAdPopup('story', (option, text) => rootScope.managers.appStoriesManager.report(peerId, ids, option, text), onFinish);
}
