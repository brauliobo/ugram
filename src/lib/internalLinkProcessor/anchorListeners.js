import {toastNew} from '@components/toast';
import {registerAccountLinks} from '@lib/internalLinkProcessor/accountLinks';
import PopupElement from '@components/popups';
import showBankCard from '@components/popups/bankCard';
import PopupPeer from '@components/popups/peer';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import addAnchorListener from '@helpers/addAnchorListener';
import assumeType from '@helpers/assumeType';
import findUpClassName from '@helpers/dom/findUpClassName';
import {PHONE_NUMBER_REG_EXP} from '@lib/richTextProcessor';
import {isWebAppNameValid} from '@lib/richTextProcessor/validators';
import appImManager from '@lib/appImManager';
import {INTERNAL_LINK_TYPE} from '@lib/internalLink';
import cancelEvent from '@helpers/dom/cancelEvent';
import appSidebarLeft from '@components/sidebarLeft';
import {AppContactsTab, AppNewChannelTab} from '@components/solidJsTabs/tabs';
import showCreateContactPopup from '@components/popups/createContact';
import createNewGroupTab from '@components/sidebarLeft/tabs/createNewGroupTab';
import {AppEditProfileTab, AppSettingsTab, getEditProfileInitArgs} from '@components/solidJsTabs';
import showBirthdayPopup, {saveMyBirthday} from '@components/popups/birthday';
import showLogOutPopup from '@components/popups/logOut';
import parseChatSpecificTag from '@lib/richTextProcessor/parseChatSpecificTag';
import searchByTag from '@lib/richTextProcessor/searchByTag';
import {openPeerProfile} from '@components/chat/userProfileRouting';
import backend from '@backend';

async function openPassport(params) {
  if(!backend.supports('passport')) return;
  const {showPassport} = await import('@components/popups/passport');
  return showPassport(params);
}

export function registerAnchorListeners(processor) {
  for(const name of ['passport', 'secureid']) {
    addAnchorListener({name, protocol: 'tg', callback: ({uriParams}) => openPassport(uriParams)});
  }
  addAnchorListener({
    name: 'showBankCard',
    callback: ({element}) => showBankCard(element.textContent)
  });
  addAnchorListener({
    protocol: 'tg',
    name: 'login',
    callback: async({uriParams: {token}}) => {
      if(!backend.supports('account.linkDevice') || !token) return;
      const {approveDevice} = await import('@components/popups/linkDevice');
      approveDevice(token);
    }
  });
  addAnchorListener({
    protocol: 'tg',
    name: 'confirmphone',
    callback: async({uriParams: {phone, hash}}) => {
      if(!backend.supports('account.phone') || !phone || !hash) return;
      const {confirmPhone} = await import('@components/popups/accountPhone');
      return confirmPhone(phone.replace(/\D/g, ''), hash);
    }
  });
  registerAccountLinks();
  addAnchorListener({
    name: 'showMaskedAlert',
    callback: ({element}) => {
      const href = element.href;
      const a = element.cloneNode(true);
      a.className = 'anchor-url';
      a.innerText = href;
      a.removeAttribute('onclick');
      const popup = PopupElement.createPopup(PopupPeer, 'popup-masked-url', {
        titleLangKey: 'OpenUrlTitle',
        descriptionLangKey: 'OpenUrlAlert2',
        descriptionLangArgs: [a],
        buttons: [{
          langKey: 'Open',
          callback: () => {
            a.click();
          }
        }]
      });
      popup.show();
      return popup;
    }
  });
  addAnchorListener({
    name: 'execBotCommand',
    callback: ({element, uriParams}) => {
      const {command, bot} = uriParams;
      const chat = appImManager.chat;
      let sendingParams = chat.input?.getEphemeralSendingSnapshot() || {
        peerId: chat.peerId
      };
      const bubble = findUpClassName(element, 'bubble');
      if(bubble?.dataset.mid && bubble.dataset.peerId?.toPeerId() === chat.peerId) {
        const message = chat.getMessage(+bubble.dataset.mid);
        if(backend.model.message.isEphemeral(message)) {
          sendingParams = {
            ephemeral: true,
            peerId: chat.peerId,
            threadId: chat.threadId,
            replyToMsgId: message.mid
          };
        }
      }
      return backend.messages.sendText(Object.assign({}, sendingParams, {text: '/' + command + (bot ? '@' + bot : '')}));
    }
  });
  addAnchorListener({
    name: 'searchByHashtag',
    callback: ({uriParams}) => {
      const {hashtag} = uriParams;
      if(!hashtag) {
        return;
      }
      const search = parseChatSpecificTag(hashtag);
      const version = ++processor.tagSearchVersion;
      return searchByTag({
        query: search.query + ' ',
        username: search.username,
        activateSearch: (query) => appImManager.chat.initSearch({query}),
        resolveUsername: (username) => backend.usernames.resolve({username}),
        openPeer: (peer) => appImManager.setInnerPeer({
          peerId: peer.id.toPeerId(!backend.model.peer.isUser(peer))
        }),
        isCurrent: () => version === processor.tagSearchVersion,
        onResolveError: (err) => {
          appImManager.chat.resetSearch();
          processor.showUsernameResolveError(err);
        }
      });
    }
  });
  addAnchorListener({
    name: 'setMediaTimestamp',
    callback: ({element}) => {
      const timestamp = +element.dataset.timestamp;
      const bubble = findUpClassName(element, 'bubble');
      if(bubble) {
        appImManager.chat.bubbles.playMediaWithTimestamp(element, timestamp);
        return;
      }
      if(findUpClassName(element, 'media-viewer-caption')) {
        const appMediaViewer = window.appMediaViewer;
        return appMediaViewer.setMediaTimestamp(timestamp);
      }
    }
  });
  const openTheme = (slug) => {
    if(slug && backend.supports('themes')) {
      return import('@components/appearance/cloud').then(({openCloudThemes}) => openCloudThemes(slug));
    }
  };
  addAnchorListener({name: 'addtheme', callback: ({pathnameParams}) => openTheme(pathnameParams[1])});
  addAnchorListener({name: 'addtheme', protocol: 'tg', callback: ({uriParams}) => openTheme(uriParams.slug)});
  [
    ['addstickers', INTERNAL_LINK_TYPE.STICKER_SET],
    ['addemoji', INTERNAL_LINK_TYPE.EMOJI_SET]
  ].forEach(([name, type]) => {
    addAnchorListener({
      name,
      callback: ({pathnameParams}) => {
        if(!pathnameParams[1]) {
          return;
        }
        const link = {
          type,
          set: pathnameParams[1]
        };
        return processor.processInternalLink(link);
      }
    });
    addAnchorListener({
      name,
      protocol: 'tg',
      callback: ({uriParams}) => {
        const link = processor.makeLink(type, uriParams);
        return processor.processInternalLink(link);
      }
    });
  });
  // * t.me/invoice/asdasdad
  // * t.me/$asdasdad
  addAnchorListener({
    name: 'invoice',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.INVOICE,
        slug: pathnameParams.length > 1 ? pathnameParams[1] : pathnameParams[0].slice(1)
      };
      return processor.processInternalLink(link);
    }
  });
  // t.me/addlist/adasdasd
  addAnchorListener({
    name: 'addlist',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.ADD_LIST,
        slug: pathnameParams[1]
      };
      return processor.processInternalLink(link);
    }
  });
  // Support old t.me/joinchat/asd and new t.me/+asd
  addAnchorListener({
    name: 'joinchat',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.JOIN_CHAT,
        invite: pathnameParams[1] || decodeURIComponent(pathnameParams[0]).slice(1)
      };
      return processor.processInternalLink(link);
    }
  });
  if(IS_GROUP_CALL_SUPPORTED) {
    addAnchorListener({
      name: 'voicechat',
      protocol: 'tg',
      callback: ({uriParams}) => {
        const link = processor.makeLink(INTERNAL_LINK_TYPE.VOICE_CHAT, uriParams);
        return processor.processInternalLink(link);
      }
    });
    // t.me/call/<slug> — TdE2E conference invite link.
    addAnchorListener({
      name: 'call',
      callback: ({pathnameParams}) => {
        if(!pathnameParams[1]) {
          return;
        }
        const link = {
          type: INTERNAL_LINK_TYPE.CONFERENCE_CALL,
          slug: pathnameParams[1]
        };
        return processor.processInternalLink(link);
      }
    });
    // tg://call?slug=<slug>
    addAnchorListener({
      name: 'call',
      protocol: 'tg',
      callback: ({uriParams}) => {
        if(!uriParams.slug) {
          return;
        }
        const link = processor.makeLink(INTERNAL_LINK_TYPE.CONFERENCE_CALL, uriParams);
        return processor.processInternalLink(link);
      }
    });
  }
  addAnchorListener({
    name: 'im',
    callback: async({pathnameParams, uriParams, element, masked}) => {
      if(pathnameParams[0] === 'telegrampassport' || (pathnameParams[0] === 'passport' && uriParams.scope)) {
        return openPassport(uriParams);
      }
      let link;
      if('voicechat' in uriParams || 'videochat' in uriParams || 'livestream' in uriParams) {
        assumeType(uriParams);
        link = processor.makeLink(INTERNAL_LINK_TYPE.VOICE_CHAT, {domain: pathnameParams[0], ...uriParams});
      } else if('boost' in uriParams || pathnameParams?.[0] === 'boost') {
        const channel = pathnameParams?.[0] === 'c' ? pathnameParams[1] : uriParams.c;
        link = {
          type: INTERNAL_LINK_TYPE.BOOST,
          domain: channel ? undefined : ('boost' in uriParams ? pathnameParams[0] : pathnameParams[1]),
          channel
        };
      } else if(pathnameParams?.[1] === 's') {
        link = {
          type: INTERNAL_LINK_TYPE.STORY,
          domain: pathnameParams[0],
          story: pathnameParams[2]
        };
      } else if(pathnameParams?.[1] === 'c') {
        link = {
          type: INTERNAL_LINK_TYPE.STAR_GIFT_COLLECTION,
          domain: pathnameParams[0],
          id: pathnameParams[2]
        };
      } else if(pathnameParams?.[1] === 'a') {
        link = {
          type: INTERNAL_LINK_TYPE.STORY_ALBUM,
          domain: pathnameParams[0],
          id: pathnameParams[2]
        };
      } else if(PHONE_NUMBER_REG_EXP.test(pathnameParams[0])) {
        link = {
          type: INTERNAL_LINK_TYPE.USER_PHONE_NUMBER,
          phone: pathnameParams[0],
          text: uriParams.text
        };
      } else if(pathnameParams[0] === 'c') {
        assumeType(uriParams);
        pathnameParams.shift();
        const thread = 'thread' in uriParams ? uriParams.thread : pathnameParams[2] && pathnameParams[1];
        link = {
          type: INTERNAL_LINK_TYPE.PRIVATE_POST,
          channel: pathnameParams[0],
          post: pathnameParams[2] || pathnameParams[1],
          thread,
          comment: uriParams.comment,
          option: 'option' in uriParams ? uriParams.option : undefined,
          stack: appImManager.getStackFromElement(element),
          t: uriParams.t
        };
      } else if(pathnameParams[1] ? isWebAppNameValid(pathnameParams[1]) : uriParams.startapp !== undefined) {
        assumeType(uriParams);
        link = {
          type: INTERNAL_LINK_TYPE.WEB_APP,
          domain: pathnameParams[0],
          appname: pathnameParams[1],
          startapp: uriParams.startapp,
          masked,
          mode: uriParams.mode
        };
      } else {
        assumeType(uriParams);
        const thread = 'thread' in uriParams ? uriParams.thread : pathnameParams[2] && pathnameParams[1];
        link = {
          type: INTERNAL_LINK_TYPE.MESSAGE,
          domain: pathnameParams[0],
          post: pathnameParams[2] || pathnameParams[1],
          thread,
          comment: uriParams.comment,
          start: 'start' in uriParams ? uriParams.start : undefined,
          startgroup: 'startgroup' in uriParams ? uriParams.startgroup : undefined,
          startchannel: 'startchannel' in uriParams ? uriParams.startchannel : undefined,
          admin: 'admin' in uriParams ? uriParams.admin : undefined,
          option: 'option' in uriParams ? uriParams.option : undefined,
          stack: appImManager.getStackFromElement(element),
          t: uriParams.t,
          text: uriParams.text
        };
      }
      if('startattach' in uriParams || 'attach' in uriParams) {
        assumeType(uriParams);
        link = processor.makeLink(INTERNAL_LINK_TYPE.ATTACH_MENU_BOT, {nestedLink: link, ...uriParams});
      }
      return processor.processInternalLink(link);
    }
  });
  addAnchorListener({
    name: 'resolve',
    protocol: 'tg',
    callback: ({uriParams, element, masked}) => {
      let link;
      if(uriParams.voicechat !== undefined || uriParams.videochat !== undefined || uriParams.livestream !== undefined) {
        link = processor.makeLink(INTERNAL_LINK_TYPE.VOICE_CHAT, uriParams);
      } else if(uriParams.story) {
        link = processor.makeLink(INTERNAL_LINK_TYPE.STORY, uriParams);
      } else if(uriParams.phone) {
        link = processor.makeLink(INTERNAL_LINK_TYPE.USER_PHONE_NUMBER, uriParams);
      } else if(uriParams.domain === 'telegrampassport') {
        return openPassport(uriParams);
      } else if((uriParams.appname || uriParams.startapp) !== undefined) {
        link = processor.makeLink(INTERNAL_LINK_TYPE.WEB_APP, Object.assign({masked}, uriParams));
      } else {
        link = processor.makeLink(INTERNAL_LINK_TYPE.MESSAGE, Object.assign({}, uriParams, {stack: appImManager.getStackFromElement(element)}));
      }
      if(uriParams.attach !== undefined || uriParams.startattach !== undefined) {
        const nestedLink = link;
        link = processor.makeLink(INTERNAL_LINK_TYPE.ATTACH_MENU_BOT, uriParams);
        link.nestedLink = nestedLink;
      }
      return processor.processInternalLink(link);
    }
  });
  const simpleTgLinks = [
    ['privatepost', INTERNAL_LINK_TYPE.PRIVATE_POST],
    ['invoice', INTERNAL_LINK_TYPE.INVOICE],
    ['addlist', INTERNAL_LINK_TYPE.ADD_LIST],
    ['joinchat', INTERNAL_LINK_TYPE.JOIN_CHAT],
    ['join', INTERNAL_LINK_TYPE.JOIN_CHAT],
    ['boost', INTERNAL_LINK_TYPE.BOOST],
    ['premium_offer', INTERNAL_LINK_TYPE.PREMIUM_FEATURES],
    ['message', INTERNAL_LINK_TYPE.BUSINESS_CHAT],
    ['stars_topup', INTERNAL_LINK_TYPE.STARS_TOPUP],
    ['nft', INTERNAL_LINK_TYPE.UNIQUE_STAR_GIFT]
  ];
  for(const [name, type] of simpleTgLinks) {
    addAnchorListener({
      name,
      protocol: 'tg',
      callback: ({uriParams}) => {
        const link = processor.makeLink(type, uriParams);
        return processor.processInternalLink(link);
      }
    });
  }
  // t.me/boost/adasdasd
  addAnchorListener({
    name: 'boost',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.BOOST,
        domain: pathnameParams[1]
      };
      return processor.processInternalLink(link);
    }
  });
  // t.me/giftcode/slug
  addAnchorListener({
    name: 'giftcode',
    callback: ({pathnameParams, element}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.GIFT_CODE,
        slug: pathnameParams[1],
        stack: appImManager.getStackFromElement(element)
      };
      return processor.processInternalLink(link);
    }
  });
  // tg://giftcode?slug=...
  addAnchorListener({
    name: 'giftcode',
    protocol: 'tg',
    callback: ({uriParams, element}) => {
      const link = processor.makeLink(INTERNAL_LINK_TYPE.GIFT_CODE, uriParams);
      link.stack = appImManager.getStackFromElement(element);
      return processor.processInternalLink(link);
    }
  });
  // t.me/m/slug
  addAnchorListener({
    name: 'm',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.BUSINESS_CHAT,
        slug: pathnameParams[1]
      };
      return processor.processInternalLink(link);
    }
  });
  // t.me/share/url?url=...&text=... and tg://msg_url?url=...&text=...
  const processShareUriParams = ({uriParams}) => {
    const link = {
      type: INTERNAL_LINK_TYPE.SHARE,
      url: uriParams.url,
      text: uriParams.text
    };
    return processor.processInternalLink(link);
  };
  addAnchorListener({
    name: 'share',
    callback: processShareUriParams
  });
  addAnchorListener({
    name: 'msg_url',
    protocol: 'tg',
    callback: processShareUriParams
  });
  // t.me/nft/asdasd-1
  addAnchorListener({
    name: 'nft',
    callback: ({pathnameParams}) => {
      const link = {
        type: INTERNAL_LINK_TYPE.UNIQUE_STAR_GIFT,
        slug: pathnameParams.slice(1).join('/') // support unescaped slash
      };
      return processor.processInternalLink(link);
    }
  });
  // tg://iv?url=...
  addAnchorListener({
    name: 'iv',
    protocol: 'tg',
    noCancelEvent: true,
    callback: ({element, event}) => {
      if(event.ctrlKey || event.metaKey) {
        return;
      }
      cancelEvent(event);
      const link = processor.makeLink(INTERNAL_LINK_TYPE.INSTANT_VIEW, {url: element.href});
      return processor.processInternalLink(link);
    }
  });
  // tg://new/
  addAnchorListener({
    name: 'new',
    protocol: 'tg',
    callback: ({pathnameParams}) => {
      const [type] = pathnameParams;
      switch(type) {
        case 'contact':
          return showCreateContactPopup();
        case 'channel':
          return appSidebarLeft.createTab(AppNewChannelTab).open({});
        case 'group':
          return createNewGroupTab(appSidebarLeft);
        default:
          return appSidebarLeft.createTab(AppContactsTab).open();
      }
    }
  });
  addAnchorListener({
    name: 'settings',
    protocol: 'tg',
    callback: ({pathnameParams, event}) => {
      const path = pathnameParams.join('/');
      switch(path) {
        case '':
          return appSidebarLeft.createTab(AppSettingsTab).open();
        case 'edit':
        case 'edit/set-photo':
        case 'edit/first-name':
        case 'edit/last-name':
        case 'edit/bio':
        case 'edit/username': {
          const tab = appSidebarLeft.createTab(AppEditProfileTab);
          return tab.open(Object.assign({}, getEditProfileInitArgs(), {focusOn: pathnameParams[1]}));
        }
        case 'edit/birthday':
          return backend.profile.getFull({peerId: backend.session.peekMyId()}).then((userFull) => {
            showBirthdayPopup({
              initialDate: userFull.birthday,
              fromProfile: true,
              onSave: saveMyBirthday
            });
          });
        case 'edit/add-account':
          appSidebarLeft.addAccount(event);
          break;
        case 'edit/log-out':
          showLogOutPopup();
          break;
      }
    }
  });
  if(backend.supports('contacts')) {
    const resolveContact = async(token) => {
      try {
        const peerId = await backend.contacts.resolveToken(token);
        openPeerProfile(peerId);
      } catch {
        toastNew({langPackKey: 'Contact.LinkInvalid'});
      }
    };
    addAnchorListener({name: 'contact', callback: ({pathnameParams}) => resolveContact(pathnameParams[1])});
    addAnchorListener({name: 'contact', protocol: 'tg', callback: ({uriParams}) => resolveContact(uriParams.token)});
  }
  // tg://contacts/
  addAnchorListener({
    name: 'contacts',
    protocol: 'tg',
    callback: ({pathnameParams}) => {
      const [type] = pathnameParams;
      switch(type) {
        case 'new':
          return showCreateContactPopup();
        case 'search':
        case '':
          return appSidebarLeft.createTab(AppContactsTab).open();
      }
    }
  });
  // tg://user?id=<userId>
  addAnchorListener({
    name: 'user',
    protocol: 'tg',
    callback: ({uriParams}) => {
      if(!uriParams?.id) {
        return;
      }
      openPeerProfile(uriParams.id.toPeerId(false));
    }
  });
  // t.me/addstyle/<slug>
  addAnchorListener({
    name: 'addstyle',
    callback: ({pathnameParams}) => {
      if(!pathnameParams[1]) {
        return;
      }
      const link = {
        type: INTERNAL_LINK_TYPE.ADD_AI_STYLE,
        slug: pathnameParams[1]
      };
      return processor.processInternalLink(link);
    }
  });
}
