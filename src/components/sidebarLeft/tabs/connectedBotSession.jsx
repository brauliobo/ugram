var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AvatarNewTsx } from '@components/avatarNew';
import Button from '@components/buttonTsx';
import confirmationPopup from '@components/confirmationPopup';
import MediaHeader from '@components/mediaHeader';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import Row from '@components/rowTsx';
import Section from '@components/section';
import { AppChatAutomationTab } from '@components/solidJsTabs/tabs';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { formatDate } from '@helpers/date';
import isSameUserId from '@helpers/isSameUserId';
import { i18n } from '@lib/langPack';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import { createSignal, Show } from 'solid-js';
import { toastNew } from '@components/toast';
import styles from '@components/sidebarLeft/tabs/connectedBotSession.module.scss';
export default function ConnectedBotSessionTab() {
    const [tab] = useSuperTab();
    const [connectedBot, setConnectedBot] = createSignal(tab.payload.connectedBot);
    const botId = () => connectedBot().bot_id;
    tab.listenerSetter.add(rootScope)('chat_automation_update', (bot) => {
        if (!bot || !isSameUserId(bot.bot_id, botId())) {
            tab.close();
            return;
        }
        setConnectedBot(bot);
    });
    const openAutomation = () => {
        tab.slider.createTab(AppChatAutomationTab).open({ connectedBot: connectedBot() });
    };
    const terminate = () => __awaiter(this, void 0, void 0, function* () {
        try {
            yield confirmationPopup({
                titleLangKey: 'AreYouSureSessionTitle',
                descriptionLangKey: 'TerminateSessionText',
                button: {
                    langKey: 'Terminate',
                    isDanger: true
                }
            });
        }
        catch (err) {
            return;
        }
        try {
            yield tab.managers.appBusinessManager.updateConnectedBot({
                previousBotId: botId()
            });
        }
        catch (err) {
            toastNew({ langPackKey: 'Error.AnError' });
        }
    });
    return (<>
      <MediaHeader class={styles.heroHeader}>
        <MediaHeader.Sticker size={100} element={<AvatarNewTsx peerId={botId().toPeerId(false)} size={100}/>}/>
        <MediaHeader.Title>
          <PeerTitleTsx peerId={botId().toPeerId(false)}/>
        </MediaHeader.Title>
        <MediaHeader.Subtitle>
          <div>{i18n('ChatAutomation.Session')}</div>
          <button type="button" class={styles.profileLink} onClick={() => appImManager.setInnerPeer({ peerId: botId().toPeerId(false) })}>
            <PeerTitleTsx peerId={botId().toPeerId(false)} username/>
          </button>
        </MediaHeader.Subtitle>
      </MediaHeader>

      <Section name="ChatAutomation.ConnectedFrom">
        <Row>
          <Row.Title titleRight={connectedBot().device || '—'} titleRightClass={`text-overflow-no-wrap ${styles.userAgent}`} titleRightSecondary>
            {i18n('ChatAutomation.SessionDevice')}
          </Row.Title>
        </Row>
        <Show when={connectedBot().date}>
          {(date) => (<Row>
              <Row.Title titleRight={formatDate(new Date(date() * 1000), { withTime: true, shortMonth: true })} titleRightSecondary>
                {i18n('ChatAutomation.SessionDate')}
              </Row.Title>
            </Row>)}
        </Show>
        <Row>
          <Row.Title titleRight={connectedBot().location || '—'} titleRightSecondary>
            {i18n('ChatAutomation.SessionLocation')}
          </Row.Title>
        </Row>
      </Section>

      <Section>
        <Row class={styles.manageRow} clickable={openAutomation} role="button" tabIndex={0}>
          <Row.Title>{i18n('ChatAutomation.ManageAutomation')}</Row.Title>
        </Row>
      </Section>

      <Section>
        <Button class="btn-primary btn-transparent danger" icon="stop" text="ChatAutomation.TerminateSession" onClick={terminate}/>
      </Section>
    </>);
}
