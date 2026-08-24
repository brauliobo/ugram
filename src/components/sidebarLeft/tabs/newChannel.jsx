var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onCleanup, onMount } from 'solid-js';
import { InputFieldTsx } from '@components/inputFieldTsx';
import AvatarEdit from '@components/avatarEdit';
import ButtonCorner from '@components/buttonCorner';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import Section from '@components/section';
import addChatUsers from '@components/addChatUsers';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import toggleDisability from '@helpers/dom/toggleDisability';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
const NewChannel = () => {
    const [tab] = useSuperTab();
    const { appImManager, appSidebarLeft } = useHotReloadGuard();
    const { onCreate, openAfter = true } = tab.payload;
    let uploadAvatar = null;
    let nameField;
    let descField;
    let nextBtn;
    const avatarEdit = new AvatarEdit((_upload) => {
        uploadAvatar = _upload;
    });
    const onLengthChange = () => {
        nextBtn.classList.toggle('is-visible', !!nameField.value.length &&
            !nameField.input.classList.contains('error') &&
            !descField.input.classList.contains('error'));
    };
    onMount(() => {
        tab.container.classList.add('new-channel-container');
        nextBtn = ButtonCorner({ icon: 'arrow_next' });
        tab.content.append(nextBtn);
        attachClickEvent(nextBtn, () => {
            const title = nameField.value;
            const about = descField.value;
            const toggle = toggleDisability(nextBtn, true);
            const options = {
                title,
                about,
                broadcast: true
            };
            handleChannelsTooMuch(() => tab.managers.appChatsManager.createChannel(options))
                .then((channelId) => __awaiter(void 0, void 0, void 0, function* () {
                if (uploadAvatar) {
                    uploadAvatar.file().then((inputFile) => {
                        tab.managers.appChatsManager.editPhoto(channelId, inputFile);
                    });
                }
                yield (onCreate === null || onCreate === void 0 ? void 0 : onCreate(channelId));
                if (!openAfter) {
                    tab.close();
                    return;
                }
                appImManager.setInnerPeer({ peerId: channelId.toPeerId(true) });
                appSidebarLeft.removeTabFromHistory(tab);
                addChatUsers({
                    peerId: channelId.toPeerId(true),
                    slider: tab.slider,
                    skippable: true
                });
            })).catch((err) => {
                console.error('createChannel error', err);
                toggle();
            });
        }, { listenerSetter: tab.listenerSetter });
        nameField.input.addEventListener('input', onLengthChange);
        descField.input.addEventListener('input', onLengthChange);
    });
    onCleanup(() => {
        avatarEdit.clear();
        uploadAvatar = null;
    });
    return (<Section caption="Channel.DescriptionHolderDescrpiton">
      {avatarEdit.container}
      <div class="input-wrapper">
        <InputFieldTsx label="EnterChannelName" maxLength={128} instanceRef={(ref) => nameField = ref}/>
        <InputFieldTsx label="DescriptionOptionalPlaceholder" maxLength={255} withLinebreaks instanceRef={(ref) => descField = ref}/>
      </div>
    </Section>);
};
export default NewChannel;
