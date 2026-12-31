import DropdownHover from '@helpers/dropdownHover';
import rootScope from '@lib/rootScope';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import safeAssign from '@helpers/object/safeAssign';
import Scrollable from '@components/scrollable';
import wrapKeyboardButton from '@components/wrappers/keyboardButton';
import classNames from '@helpers/string/classNames';
import deepEqual from '@helpers/object/deepEqual';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import backend from '@backend';
import {KeyboardMarkupKind} from '@backend/model';

const usedForceReplyMarkups = new WeakSet();

class ReplyKeyboard extends DropdownHover {
  constructor(options) {
    super({element: document.createElement('div')});
    this.ephemeralMode = false;
    this.onBodyTouchStart = (event) => {
      const target = event.touches[0].target;
      if(!findUpAsChild(target, this.element) && target !== this.btnHover) {
        cancelEvent(event);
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
    this.listenerSetter.add(rootScope)('history_reply_markup', async({peerId}) => {
      if(this.peerId !== peerId) return;
      if(await this.checkAvailability() && this.peerId === peerId && this.isActive()) await this.render();
      if(this.peerId !== peerId) return;
      getHeavyAnimationPromise().then(() => {
        if(this.peerId === peerId) this.checkForceReply();
      });
    });
  }

  init() {
    this.appendTo.append(this.element);
    this.listenerSetter.add(this)('open', async() => {
      const peerId = this.peerId;
      await this.render();
      if(this.peerId !== peerId) return;
      if(IS_TOUCH_SUPPORTED) {
        this.touchListener = this.listenerSetter.add(document.body)('touchstart', this.onBodyTouchStart, {passive: false, capture: true});
        this.listenerSetter.add(this)('close', () => this.listenerSetter.remove(this.touchListener), {once: true});
      }
    });
    return super.init();
  }

  async checkForceReply() {
    const peerId = this.peerId;
    const replyMarkup = await this.getReplyMarkup();
    if(this.peerId !== peerId || this.ephemeralMode || !replyMarkup) return;
    if(
      backend.model.keyboard.markupKind(replyMarkup) === KeyboardMarkupKind.FORCE_REPLY &&
      !backend.model.keyboard.isHidden(replyMarkup) &&
      !backend.model.keyboard.isUsed(replyMarkup) &&
      !usedForceReplyMarkups.has(replyMarkup)
    ) {
      usedForceReplyMarkups.add(replyMarkup);
      this.chatInput.initMessageReply({replyToMsgId: replyMarkup.mid});
    }
  }

  async getReplyMarkup() {
    return this.chatInput.chat.historyStorageNoThreadId.replyMarkup ?? null;
  }

  async render(replyMarkup) {
    const peerId = this.peerId;
    if(replyMarkup === undefined) replyMarkup = await this.getReplyMarkup();
    if(this.peerId !== peerId) return;
    if(deepEqual(this.lastRenderedReplyMarkup, replyMarkup)) return;
    this.lastRenderedReplyMarkup = replyMarkup;
    this.scrollable.replaceChildren();
    this.middlewareHelper.clean();
    if(!replyMarkup?.rows?.length) return;
    const middleware = this.middlewareHelper.get();
    const rows = replyMarkup.rows.map((row) => ReplyMarkupLayout.Row({
      class: `${ReplyKeyboard.BASE_CLASS}-row`,
      children: row.buttons.map((button) => wrapKeyboardButton({
        button,
        chat: this.chatInput.chat,
        replyMarkup,
        wrapOptions: {middleware, textColor: 'primary-color'},
        onClick: () => this.toggle(false),
        className: classNames(`${ReplyKeyboard.BASE_CLASS}-button`, 'btn')
      }))
    }));
    this.scrollable.container.append(ReplyMarkupLayout({children: rows}));
  }

  async checkAvailability(replyMarkup) {
    const peerId = this.peerId;
    if(replyMarkup === undefined) replyMarkup = await this.getReplyMarkup();
    if(this.peerId !== peerId) return false;
    const hide = this.ephemeralMode || !replyMarkup || backend.model.keyboard.markupKind(replyMarkup) === KeyboardMarkupKind.HIDE || !replyMarkup.rows?.length;
    this.btnHover.classList.toggle('hide', hide);
    if(hide) this.toggle(false);
    return !hide;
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
