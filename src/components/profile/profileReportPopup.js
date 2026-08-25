import PopupElement from '@components/popups';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';

function isTerminal(result) {
  return result?._ === 'reportResultReported';
}

function appendText(parent, text) {
  parent.append(document.createTextNode(text || ''));
}

async function selectMessagesToReport(peerId, option, text) {
  const {default: appImManager} = await import('@lib/appImManager');
  const chat = appImManager.chat;
  if(!chat || chat.peerId !== peerId || chat.type !== 'chat') return;
  chat.selection.enterReportSelection({option, text});
  toastNew({langPackKey: 'Report2SelectMessages'});
}

class ProfileReportPopup extends PopupElement {
  constructor(peerId, result, submit) {
    super('popup-profile-report', {
      body: true,
      closable: true,
      overlayClosable: true,
      title: 'ReportChat'
    });
    this.peerId = peerId;
    this.submitReport = submit;
    this.renderResult(result);
  }

  renderResult(result) {
    this.body.replaceChildren();
    if(result?._ === 'reportResultAddComment') {
      this.renderComment(result);
      return;
    }

    const description = document.createElement('p');
    description.className = 'profile-report-popup-description';
    appendText(description, 'ReportChat');
    this.body.append(description);

    for(const option of result?.options || []) {
      const button = document.createElement('button');
      button.className = 'profile-report-popup-option';
      button.type = 'button';
      button.append(document.createTextNode(option.text || ''));
      attachClickEvent(button, () => this.submitOption(option.option), {listenerSetter: this.listenerSetter});
      this.body.append(button);
    }
  }

  renderComment(result) {
    const description = document.createElement('p');
    description.className = 'profile-report-popup-description';
    description.append(i18n(result.pFlags?.optional ? 'Report2CommentOptional' : 'Report2Comment'));
    this.body.append(description);

    const input = document.createElement('textarea');
    input.className = 'profile-report-popup-input';
    input.maxLength = 512;
    input.placeholder = i18n(result.pFlags?.optional ? 'Report2CommentOptional' : 'ReportHint').textContent;
    this.body.append(input);

    const button = document.createElement('button');
    button.className = 'profile-report-popup-submit btn-primary btn-color-primary';
    button.type = 'button';
    button.append(i18n('Report2Send'));
    attachClickEvent(button, () => this.submitOption(result.option, input.value, button), {listenerSetter: this.listenerSetter});
    this.body.append(button);
  }

  async submitOption(option, text, button) {
    if(button) button.disabled = true;
    try {
      const result = await this.submitReport(option, text);
      if(isTerminal(result)) {
        toastNew({langPackKey: 'Reported2'});
        this.hide();
        return;
      }
      this.renderResult(result);
    }
    catch(error) {
      if(error?.type === 'MESSAGE_ID_REQUIRED') {
        await selectMessagesToReport(this.peerId, option, text);
        this.hide();
        return;
      }
      toastNew({langPackKey: 'Error.AnError'});
      if(button) button.disabled = false;
    }
  }
}

export default function showPeerReport(peerId) {
  const submit = (option, text) => rootScope.managers.appMessagesManager.reportMessages(peerId, [], option, text);
  return submit(new Uint8Array()).then((result) => {
    if(isTerminal(result)) {
      toastNew({langPackKey: 'Reported2'});
      return result;
    }
    return PopupElement.createPopup(ProfileReportPopup, peerId, result, submit).show();
  }).catch((error) => {
    if(error?.type === 'MESSAGE_ID_REQUIRED') {
      return selectMessagesToReport(peerId, new Uint8Array(), undefined);
    }
    toastNew({langPackKey: 'Error.AnError'});
    return undefined;
  });
}
