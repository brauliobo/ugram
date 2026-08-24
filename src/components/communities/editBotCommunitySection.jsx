var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createResource, on } from 'solid-js';
import CommunityLinkSection from '@components/communities/communityLinkSection';
import confirmationPopup from '@components/confirmationPopup';
import { AppAddGroupToCommunityTab } from '@components/solidJsTabs/tabs';
import { toastNew } from '@components/toast';
import appDialogsManager from '@lib/appDialogsManager';
import { useUser } from '@stores/peers';
export default function EditBotCommunitySection(props) {
    const botId = props.peerId.toUserId();
    const storedUser = useUser(() => botId);
    const user = () => {
        const value = storedUser();
        return (value === null || value === void 0 ? void 0 : value._) === 'user' ? value : props.initialUser;
    };
    const linkedCommunityId = () => {
        var _a;
        return (_a = user().linked_community_id) === null || _a === void 0 ? void 0 : _a.toChatId();
    };
    const hasInitialCommunity = (communityId) => {
        return props.initialCommunities.some((community) => {
            return community.id.toChatId() === communityId;
        });
    };
    const [communities] = createResource(() => {
        const communityId = linkedCommunityId();
        return communityId && !hasInitialCommunity(communityId) ?
            communityId :
            undefined;
    }, () => {
        return props.tab.managers.appCommunitiesManager
            .getJoinedCommunities(true)
            .catch(() => []);
    }, { initialValue: props.initialCommunities });
    const currentCommunities = createMemo(() => {
        return communities() || props.initialCommunities;
    });
    createEffect(on(linkedCommunityId, (communityId) => {
        if (communityId) {
            void Promise.resolve(props.tab.managers.appProfileManager
                .getChatFull(communityId))
                .catch(() => undefined);
        }
    }));
    const remove = (communityId) => __awaiter(this, void 0, void 0, function* () {
        try {
            yield confirmationPopup({
                titleLangKey: 'Community.RemoveBot',
                descriptionLangKey: 'Community.RemoveConfirm',
                descriptionLangArgs: [user().first_name],
                button: {
                    langKey: 'Remove',
                    isDanger: true
                }
            });
        }
        catch (_a) {
            return;
        }
        try {
            yield props.tab.managers.appCommunitiesManager.togglePeerLink({
                communityId,
                peerId: props.peerId,
                action: 'deleted'
            });
            toastNew({ langPackKey: 'Community.BotRemoved' });
        }
        catch (error) {
            console.error('remove bot from community error', error);
            toastNew({ langPackKey: 'Error.AnError' });
        }
    });
    return (<CommunityLinkSection linkedCommunityId={linkedCommunityId()} communities={currentCommunities()} middleware={props.tab.middlewareHelper.get()} caption="Community.BotDescription" hideCaptionWhenLinked hideWhenLinkedCommunityMissing addIcon="adduser" addText="Community.AddBot" removeText="Community.RemoveBot" onAdd={() => {
            props.tab.slider.createTab(AppAddGroupToCommunityTab)
                .open({ peerId: props.peerId });
        }} onOpenCommunity={(communityId) => {
            void appDialogsManager.toggleForumTabByPeerId(communityId.toPeerId(true), true, false);
        }} onRemove={remove}/>);
}
