var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, createUniqueId } from 'solid-js';
import { i18n } from '@lib/langPack';
import Button from '@components/buttonTsx';
import confirmationPopup from '@components/confirmationPopup';
import Section from '@components/section';
import { toastNew } from '@components/toast';
import apiManagerProxy from '@lib/apiManagerProxy';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { AppEditChatTab, AppEditCommunityTab } from '@components/solidJsTabs/tabs';
import { CommunityRadioOption, communitySharedStyles } from '@components/communities/communityShared';
import CommunityPeerDialogList from '@components/communities/communityPeerDialogList';
import useCommunityTabGuard from '@components/communities/useCommunityTabGuard';
export default function CommunityChatSettings() {
    const [tab] = useSuperTab();
    const { communityId, peerId, mode = 'settings', onSave, returnToEditChat, returnToEditCommunity } = tab.payload;
    useCommunityTabGuard(tab, communityId);
    const [visibility, setVisibility] = createSignal(tab.payload.initialVisibility || 'visible');
    const [saving, setSaving] = createSignal(false);
    const visibilityRadioName = createUniqueId();
    const peer = apiManagerProxy.getPeer(peerId);
    const peerKind = (peer === null || peer === void 0 ? void 0 : peer._) === 'user' && peer.pFlags.bot ?
        'bot' :
        ((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && peer.pFlags.broadcast ? 'channel' : 'group');
    const suggestionKey = peerKind === 'bot' ?
        'Community.AddBotConfirm' :
        (peerKind === 'channel' ?
            'Community.AddChannelConfirm' :
            'Community.AddGroupConfirm');
    const addedKey = peerKind === 'bot' ?
        'Community.BotAdded' :
        (peerKind === 'channel' ?
            'Community.ChannelAdded' :
            'Community.GroupAdded');
    const confirmSuggestion = () => __awaiter(this, void 0, void 0, function* () {
        if (!communityId ||
            (yield tab.managers.appCommunitiesManager
                .canManageLinkedPeers(communityId))) {
            return true;
        }
        try {
            yield confirmationPopup({
                titleLangKey: 'Community.AddTo',
                descriptionLangKey: suggestionKey,
                button: {
                    langKey: 'Add'
                }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
    const showPeersLimit = () => __awaiter(this, void 0, void 0, function* () {
        const isBot = peerId.isUser();
        const limit = yield tab.managers.appCommunitiesManager.getPeersLimit(isBot);
        toastNew({
            langPackKey: isBot ?
                'Community.BotPeersLimit' :
                'Community.PeersLimit',
            langPackArguments: [limit]
        });
    });
    const save = () => __awaiter(this, void 0, void 0, function* () {
        if (saving()) {
            return;
        }
        setSaving(true);
        try {
            if (onSave) {
                yield onSave(visibility());
            }
            else if (communityId) {
                if (!(yield confirmSuggestion())) {
                    return;
                }
                const result = yield tab.managers.appCommunitiesManager.togglePeerLink({
                    communityId,
                    peerId,
                    action: visibility()
                });
                toastNew({
                    langPackKey: result.status === 'requested' ?
                        'Community.RequestSent' :
                        addedKey
                });
            }
            const returnTab = returnToEditChat ?
                tab.slider.getTab(AppEditChatTab) :
                (returnToEditCommunity ?
                    tab.slider.getTab(AppEditCommunityTab) :
                    undefined);
            if (returnTab && (yield tab.slider.closeTabsUntilTab(returnTab))) {
                return;
            }
            tab.close();
        }
        catch (error) {
            if (error.type === 'COMMUNITY_PEERS_TOO_MUCH') {
                try {
                    yield showPeersLimit();
                }
                catch (limitError) {
                    console.error('load community peers limit error', limitError);
                    toastNew({ langPackKey: 'Error.AnError' });
                }
                return;
            }
            console.error('save community chat visibility error', error);
            toastNew({ langPackKey: 'Error.AnError' });
        }
        finally {
            setSaving(false);
        }
    });
    return (<div>
      <Section>
        <CommunityPeerDialogList items={[peerId]} middleware={tab.middlewareHelper.get()} getPeerId={(itemPeerId) => itemPeerId}/>
      </Section>

      <Section name="Community.ChatVisibility" caption="Community.VisibilityImmutable">
        <div role="radiogroup" aria-label={i18n('Community.ChatVisibility').textContent}>
          <CommunityRadioOption name={visibilityRadioName} value="visible" selected={visibility()} title="Community.Visible" subtitle="Community.VisibleInfo" onSelect={setVisibility}/>
          <CommunityRadioOption name={visibilityRadioName} value="hidden" selected={visibility()} title="Community.Hidden" subtitle="Community.HiddenInfo" onSelect={setVisibility}/>
        </div>
      </Section>

      <Button class={communitySharedStyles.primaryButton} primaryFilled text={mode === 'add' ? 'Community.AddTo' : 'Community.SaveChanges'} disabled={saving()} onClick={save}/>
    </div>);
}
