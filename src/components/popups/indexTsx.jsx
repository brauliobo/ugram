var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {createContext, useContext, createSignal, onCleanup, Show, createRoot, createEffect, untrack, on, onMount} from 'solid-js';
import {createStore} from 'solid-js/store';
import {Portal} from 'solid-js/web';
import classNames from '@helpers/string/classNames';
import {IconTsx} from '@components/iconTsx';
import {i18n} from '@lib/langPack';
import overlayCounter from '@helpers/overlayCounter';
import {getMiddleware} from '@helpers/middleware';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import animationIntersector from '@components/animationIntersector';
import appNavigationController from '@components/appNavigationController';
import {addFullScreenListener, getFullScreenElement} from '@helpers/dom/fullScreen';
import {getOverlayRoot} from '@helpers/appWindow';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import MarkupTooltip from '@components/chat/markupTooltip';
import Button from '@components/buttonTsx';
import {doubleRaf} from '@helpers/schedulers';
import Scrollable from '@components/scrollable2';
import cancelEvent from '@helpers/dom/cancelEvent';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import isSendShortcutPressed from '@helpers/dom/isSendShortcutPressed';
import noop from '@helpers/noop';
export const PopupContext = createContext();
export const usePopupContext = () => useContext(PopupContext);
const PopupControllerContext = createContext();
const DEFAULT_APPEND_TO = document.body;
// A fullscreen element always wins; otherwise each popup uses the realm it captured at creation
// (see the Portal mount below). Only the fullscreen state is reactive here.
const [fullScreenElement, setFullScreenElement] = createSignal(null);
const onFullScreenChange = () => {
    setFullScreenElement(getFullScreenElement() || null);
};
addFullScreenListener(DEFAULT_APPEND_TO, onFullScreenChange);
export const useSnitchedPopupContext = () => {
    let context;
    return {
        SnitchPopupContext: () => {
            context = useContext(PopupContext);
            return <></>;
        },
        popupContext: () => context
    };
};
const PopupElement = (props) => {
    var _a;
    const [shown, setShown] = createSignal(false);
    const [store, setStore] = createStore({});
    const [buttons, setButtons] = createStore([]);
    const [navigationItem, setNavigationItem] = createSignal();
    const controllerContext = useContext(PopupControllerContext);
    const managers = props.managers || PopupElement.MANAGERS;
    // Capture the active overlay root once. A popup opened while the client is popped out must stay in
    // the Document PiP window for its whole life; reading the live root in the Portal mount would yank
    // it to the tab the instant the app moves back.
    const capturedRoot = getOverlayRoot();
    const middlewareHelper = getMiddleware();
    const lateMiddlewareHelper = getMiddleware();
    const withoutOverlay = props.withoutOverlay || false;
    const night = overlayCounter.isDarkOverlayActive;
    const confirmShortcutIsSendShortcut = props.confirmShortcutIsSendShortcut || false;
    const isConfirmationNeededOnClose = props.isConfirmationNeededOnClose;
    const register = (kind, element) => {
        setStore(kind, element);
        onCleanup(() => setStore(kind, undefined));
        return element;
    };
    const registerButton = (props, element) => {
        setButtons([...buttons, props]);
        onCleanup(() => setButtons(buttons.filter((b) => b !== props)));
        return element;
    };
    const show = () => {
        if(shown() || destroyed())
            return;
        setShown(true);
        const navItem = {
            type: 'popup',
            onPop: () => {
                if(isConfirmationNeededOnClose) {
                    const result = isConfirmationNeededOnClose();
                    if(result) {
                        Promise.resolve(result).then(() => {
                            destroy();
                        });
                        return false;
                    }
                }
                return destroy();
            }
        };
        setNavigationItem(navItem);
        appNavigationController.pushItem(navItem);
        blurActiveElement();
        if(!withoutOverlay) {
            overlayCounter.isOverlayActive = true;
            // except the popup's own content: with the offscreen worker frame cache its
            // stickers can load and start playing BEFORE this sweep runs - pausing them
            // here would freeze them forever (nothing re-plays until popup close)
            animationIntersector.checkAnimations2(true, props.animationGroup);
        }
        // Add keyboard event listener
        setTimeout(() => {
            const element = popupElement();
            if(!element || !element.classList.contains('active'))
                return;
            const handleKeydown = (e) => {
                const btnConfirm = value.btnConfirmOnEnter;
                if(!btnConfirm ||
                    btnConfirm.disabled ||
                    PopupElement.POPUPS[PopupElement.POPUPS.length - 1] !== value) {
                    return;
                }
                if(confirmShortcutIsSendShortcut ? isSendShortcutPressed(e) : e.key === 'Enter') {
                    simulateClickEvent(btnConfirm);
                    cancelEvent(e);
                }
            };
            document.body.addEventListener('keydown', handleKeydown);
            middlewareHelper.get().onClean(() => document.body.removeEventListener('keydown', handleKeydown));
        }, 0);
    };
    const hide = () => {
        if(destroyed())
            return;
        const navItem = navigationItem();
        if(!navItem) {
            destroy();
            return;
        }
        appNavigationController.backByItem(navItem);
    };
    const destroy = () => {
        var _a;
        if(destroyed())
            return;
        (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
        setHiding(true);
        setDestroyed(true);
        setShown(false);
        setTimeout(() => {
            var _a;
            setHiding(false);
            middlewareHelper.destroy();
            controllerContext.dispose(); // * call it here for the content
            MarkupTooltip.getInstance().hide();
            if(!withoutOverlay) {
                overlayCounter.isOverlayActive = false;
            }
            const navItem = navigationItem();
            if(navItem) {
                appNavigationController.removeItem(navItem);
                setNavigationItem(undefined);
            }
            indexOfAndSplice(PopupElement.POPUPS, value);
            onFullScreenChange();
            lateMiddlewareHelper.destroy();
            if(!withoutOverlay) {
                animationIntersector.checkAnimations2(false);
            }
            (_a = props.onCloseAfterTimeout) === null || _a === void 0 ? void 0 : _a.call(props);
        }, 250);
    };
    const [destroyed, setDestroyed] = createSignal(false);
    const [hiding, setHiding] = createSignal(false);
    const [popupElement, setPopupElement] = createSignal();
    const [btnConfirmOnEnter, setBtnConfirmOnEnter] = createSignal();
    if(props.btnConfirmOnEnter) {
        createEffect(() => {
            setBtnConfirmOnEnter(props.btnConfirmOnEnter());
        });
    }
    const value = {
        register,
        registerButton,
        store,
        buttons,
        shown,
        show,
        hide,
        destroy,
        get destroyed() { return destroyed(); },
        managers,
        middlewareHelper,
        lateMiddlewareHelper,
        get navigationItem() { return navigationItem(); },
        // get scrollable() { return scrollable(); },
        withoutOverlay,
        night,
        confirmShortcutIsSendShortcut,
        get btnConfirmOnEnter() { return btnConfirmOnEnter(); },
        setBtnConfirmOnEnter: props.btnConfirmOnEnter ? noop : setBtnConfirmOnEnter,
        isConfirmationNeededOnClose,
        closable: props.closable || false,
        get element() { return popupElement(); },
        kind: props.kind,
        old: props.old
    };
    // Add to popups array
    PopupElement.POPUPS.push(value);
    onCleanup(() => {
        indexOfAndSplice(PopupElement.POPUPS, value);
    });
    if(props.show !== undefined) {
        createEffect(on(() => props.show, (_show) => {
            let callback;
            if(_show) {
                callback = show;
            }
            else if(shown()) {
                callback = hide;
            }
            if(callback) {
                doubleRaf().then(callback);
            }
        }));
    }
    else {
        setTimeout(() => {
            show();
        }, 0);
    }
    let mouseDownTarget;
    return (<PopupContext.Provider value={value}>
      <Portal mount={fullScreenElement() || capturedRoot}>
        <div ref={setPopupElement} class={classNames('popup', props.class, night && 'night', withoutOverlay && 'no-overlay', shown() && 'active', hiding() && 'hiding', props.old && 'old')} onMouseDown={(e) => {
            mouseDownTarget = e.target;
        }} onClick={/* store.closeButton &&  */((e) => {
            if(findUpClassName(e.target, 'popup-container') ||
                !e.target.isConnected) {
                return;
            }
            if(props.closable === false) {
                return;
            }
            // Prevent hiding the popup when the click started inside the popup and ended outside
            if(mouseDownTarget && mouseDownTarget !== e.target)
                return;
            mouseDownTarget = undefined;
            hide();
        })}>
          <div {...(props.containerProps || {})} class={classNames('popup-container z-depth-1', props.containerClass, (_a = props.containerProps) === null || _a === void 0 ? void 0 : _a.class)}>
            {props.children}
          </div>
        </div>
      </Portal>
    </PopupContext.Provider>);
};
// Static properties
PopupElement.POPUPS = [];
PopupElement.MANAGERS = undefined;
PopupElement.Header = (props) => {
    return useContext(PopupContext).register('header', (<div class={classNames('popup-header', props.class)}>
      {props.children}
    </div>));
};
PopupElement.Title = (props) => {
    const context = useContext(PopupContext);
    const titleContent = () => {
        if(props.title) {
            if(typeof (props.title) === 'string') {
                return i18n(props.title);
            }
            else if(typeof (props.title) !== 'boolean') {
                return props.title;
            }
        }
        return props.children;
    };
    return context.register('title', (<Show when={titleContent()}>
      <div class={classNames('popup-title', props.class)} dir="auto">
        {titleContent()}
      </div>
    </Show>));
};
PopupElement.CloseButton = (props) => {
    const context = useContext(PopupContext);
    const handleClick = () => {
        if(props.canGoBack && props.onBackClick) {
            props.onBackClick();
        }
        else {
            context.hide();
        }
    };
    return context.register('closeButton', (<button aria-label={i18n(props.ariaLabel || (props.canGoBack ? 'Back' : 'Close')).textContent} class={classNames('btn-icon popup-close', props.class)} onClick={handleClick}>
      <Show when={props.onBackClick} fallback={<IconTsx icon="close"/>}>
        <div class={classNames('animated-close-icon', props.canGoBack && 'state-back')}/>
      </Show>
    </button>));
};
PopupElement.Body = (props) => {
    return useContext(PopupContext).register('body', (<div class={classNames('popup-body', props.class)}>
      {props.children}
    </div>));
};
PopupElement.Scrollable = (props) => {
    const context = useContext(PopupContext);
    return context.register('body', (<Scrollable contextRef={(ref) => {
            var _a;
            context.scrollableRef = ref;
            (_a = props.contextRef) === null || _a === void 0 ? void 0 : _a.call(props, ref);
        }} {...props} class={classNames('popup-scrollable', props.class)}/>));
};
PopupElement.Footer = (props) => {
    return useContext(PopupContext).register('footer', (<div class={classNames('popup-footer popup-footer-abitlarger', (props.floating || props.sticky) && 'popup-footer-floating', props.sticky && 'popup-footer-sticky', props.class)}>
      {/* {props.floating && <Tabs.MenuGradient className="popup-footer-gradient" color="background" />} */}
      {props.children}
    </div>));
};
PopupElement.FooterPlaceholder = () => {
    return (<div class="popup-footer-placeholder"/>);
};
PopupElement.FooterButton = (props) => {
    return (<PopupElement.Button {...props} noDefaultClass class={classNames('popup-footer-button', 'btn-primary', props.color === 'danger' && 'btn-primary-transparent danger', props.color === 'secondary' && 'btn-transparent primary text-bold',
        // props.color === 'transparent' && 'btn-primary-transparent',
        (!props.color || props.color === 'primary') && 'btn-color-primary', props.class)}/>);
};
PopupElement.Button = (props) => {
    const context = useContext(PopupContext);
    const [disabled, setDisabled] = createSignal(false);
    const handleClick = (e) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        if(context.destroyed)
            return;
        let result = (_a = props.callback) === null || _a === void 0 ? void 0 : _a.call(props, e);
        if(result !== undefined && result instanceof Promise) {
            setDisabled(true);
            try {
                result = yield result;
            }
            catch(err) {
                console.log('popup button error', err);
                result = false;
            }
            if(result === false) {
                setDisabled(false);
            }
        }
        if(result === false) {
            return;
        }
        context.hide();
    });
    onMount(() => {
        createEffect(() => {
            if(props.confirm) {
                context.setBtnConfirmOnEnter(ref);
                onCleanup(() => {
                    context.setBtnConfirmOnEnter();
                });
            }
        });
    });
    let ref;
    return context.registerButton(props, (<Button class={classNames(!props.noDefaultClass && 'popup-button btn', props.noDefaultClass ? undefined : (props.danger ? 'danger' : 'primary'), props.class)} noRipple={props.noRipple} onClick={handleClick} disabled={props.disabled || disabled()} icon={props.iconLeft} iconAfter={props.iconRight} iconClass={classNames('popup-button-icon', props.iconLeft ? 'left' : 'right')} text={props.langKey} textArgs={props.langArgs} ref={(_ref) => {
            var _a;
            ref = _ref;
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, ref);
        }}>{props.children}</Button>));
};
PopupElement.Buttons = (props) => {
    const context = useContext(PopupContext);
    return context.register('buttons', (<div class={classNames('popup-buttons', props.class)}>
      {props.children}
    </div>));
};
PopupElement.getPopups = (popupKind) => {
    return PopupElement.POPUPS.filter((element) => {
        return element.kind === popupKind;
    });
};
export const addCancelButton = (buttons) => {
    const button = buttons.find((b) => b.isCancel);
    if(!button) {
        buttons.push({
            langKey: 'Cancel',
            isCancel: true
        });
    }
    return buttons;
};
export function createPopup(callback) {
    createRoot((dispose) => {
        <PopupControllerContext.Provider value={{dispose}}>
      {untrack(callback)}
    </PopupControllerContext.Provider>;
    });
}
export default PopupElement;
/*
Пример использования PopupElementTsx:

import PopupElementTsx from '@components/popups/indexTsx';

// Простой попап с заголовком и кнопками (чистый JSX)
<PopupElementTsx
  class="my-popup"
  closable={true}
  overlayClosable={true}
  title="MyPopupTitle"
  body={true}
>
  <PopupElementTsx.CloseButton />
  <PopupElementTsx.Title />
  <PopupElementTsx.Body>
    <div>Содержимое попапа</div>
  </PopupElementTsx.Body>
  <PopupElementTsx.Buttons>
    <PopupElementTsx.Button
      langKey="Cancel"
      isCancel={true}
    />
    <PopupElementTsx.Button
      langKey="OK"
      callback={() => {
        console.log('OK clicked');
        return true; // закрыть попап
      }}
    />
  </PopupElementTsx.Buttons>
</PopupElementTsx>

// Теперь весь попап полностью реактивный без ручных DOM манипуляций!
// - JSX с Portal для монтирования
// - Сигналы для всех состояний (shown, hiding, disabled, backState)
// - Реактивные классы вместо classList манипуляций
// - Автоматическое переключение fullscreen через appendPopupTo сигнал
// - Никаких createElement, dispatchEvent, classList.add/remove
*/
