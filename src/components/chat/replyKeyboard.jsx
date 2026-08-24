var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import DropdownHover from '@helpers/dropdownHover';
import rootScope from '@lib/rootScope';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import cancelEvent from '@helpers/dom/cancelEvent';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import safeAssign from '@helpers/object/safeAssign';
import Scrollable from '@components/scrollable';
import wrapKeyboardButton from '@components/wrappers/keyboardButton';
import classNames from '@helpers/string/classNames';
import { For } from 'solid-js';
import { render } from 'solid-js/web';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
class ReplyKeyboard extends DropdownHover {
    constructor(options) {
        super({
            element: document.createElement('div')
        });
        this.ephemeralMode = false;
        this.onBodyTouchStart = (e) => {
            const target = e.touches[0].target;
            if (!findUpAsChild(target, this.element) && target !== this.btnHover) {
                cancelEvent(e);
                this.toggle(false);
            }
        };
        safeAssign(this, options);
        this.element.classList.add(ReplyKeyboard.BASE_CLASS);
        this.element.style.display = 'none';
        this.scrollable = new Scrollable();
        this.middlewareHelper = options.middleware.create();
        this.element.append(this.scrollable.container);
        this.attachButtonListener(this.btnHover, this.listenerSetter);
        this.listenerSetter.add(rootScope)('history_reply_markup', (_a) => __awaiter(this, [_a], void 0, function* ({ peerId }) {
            if (this.peerId === peerId) {
                if (this.checkAvailability() && this.isActive()) {
                    yield this.render();
                }
                getHeavyAnimationPromise().then(() => {
                    this.checkForceReply();
                });
            }
        }));
    }
    init() {
        this.appendTo.append(this.element);
        this.listenerSetter.add(this)('open', () => __awaiter(this, void 0, void 0, function* () {
            yield this.render();
            if (IS_TOUCH_SUPPORTED) {
                this.touchListener = this.listenerSetter.add(document.body)('touchstart', this.onBodyTouchStart, { passive: false, capture: true });
                this.listenerSetter.add(this)('close', () => {
                    this.listenerSetter.remove(this.touchListener);
                }, { once: true });
            }
        }));
        return super.init();
    }
    checkForceReply() {
        return __awaiter(this, void 0, void 0, function* () {
            const replyMarkup = yield this.getReplyMarkup();
            if (this.ephemeralMode) {
                return;
            }
            if (replyMarkup._ === 'replyKeyboardForceReply' &&
                !replyMarkup.pFlags.hidden &&
                !replyMarkup.pFlags.used) {
                replyMarkup.pFlags.used = true;
                this.chatInput.initMessageReply({ replyToMsgId: replyMarkup.mid });
            }
        });
    }
    getReplyMarkup() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            return (_a = this.chatInput.chat.historyStorageNoThreadId.replyMarkup) !== null && _a !== void 0 ? _a : {
                _: 'replyKeyboardHide',
                pFlags: {}
            };
        });
    }
    render(replyMarkup) {
        return __awaiter(this, void 0, void 0, function* () {
            if (replyMarkup === undefined) {
                replyMarkup = (yield this.getReplyMarkup());
            }
            this.scrollable.replaceChildren();
            this.middlewareHelper.clean();
            const dispose = render(() => (<ReplyMarkupLayout>
        <For each={replyMarkup.rows}>
          {(row) => (<ReplyMarkupLayout.Row class={ReplyKeyboard.BASE_CLASS + '-row'}>
              <For each={row.buttons}>
                {(button) => (wrapKeyboardButton({
                        button,
                        chat: this.chatInput.chat,
                        replyMarkup,
                        wrapOptions: {
                            textColor: 'primary-color'
                        },
                        onClick: () => {
                            this.toggle(false);
                        },
                        className: classNames(ReplyKeyboard.BASE_CLASS + '-button', 'btn')
                    }))}
              </For>
            </ReplyMarkupLayout.Row>)}
        </For>
      </ReplyMarkupLayout>), this.scrollable.container);
            this.middlewareHelper.get().onDestroy(dispose);
        });
    }
    checkAvailability(replyMarkup) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (replyMarkup === undefined) {
                replyMarkup = yield this.getReplyMarkup();
            }
            const hide = this.ephemeralMode ||
                replyMarkup._ === 'replyKeyboardHide' ||
                !((_a = replyMarkup.rows) === null || _a === void 0 ? void 0 : _a.length);
            this.btnHover.classList.toggle('hide', hide);
            if (hide) {
                this.toggle(false);
            }
            return !hide;
        });
    }
    setEphemeralMode(ephemeralMode) {
        this.ephemeralMode = ephemeralMode;
        this.checkAvailability();
    }
    setPeer(peerId) {
        this.peerId = peerId;
        this.checkAvailability();
        this.checkForceReply();
    }
}
ReplyKeyboard.BASE_CLASS = 'reply-keyboard';
export default ReplyKeyboard;
