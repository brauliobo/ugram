var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createMemo, Show } from 'solid-js';
import { I18nTsx } from '@helpers/solid/i18n';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import Button from '@components/buttonTsx';
import styles from '@components/sidebarRight/tabs/adminRecentActions/previewMessageButtons.module.scss';
export const PreviewMessageButtons = (props) => {
    const { rootScope, appImManager, ChatType } = useHotReloadGuard();
    const getNonEmpty = (message) => message && (message._ === 'message' || message._ === 'messageService') ? message : undefined;
    const nonEmptyAdded = createMemo(() => getNonEmpty(props.added));
    const nonEmptyRemoved = createMemo(() => getNonEmpty(props.removed));
    const onClick = (message) => __awaiter(void 0, void 0, void 0, function* () {
        const newMessage = yield rootScope.managers.appMessagesManager.saveLogsMessage(props.channelId.toPeerId(true), message);
        appImManager.setPeer({
            peerId: props.channelId.toPeerId(true),
            messages: [newMessage],
            type: ChatType.Static
        });
    });
    return (<Show when={nonEmptyAdded() || nonEmptyRemoved()}>
      <div class={styles.Container}>
        <Show when={nonEmptyAdded() && props.addedKey}>
          <Button class={`interactable ${styles.Button} ${styles.added}`} onClick={() => onClick(nonEmptyAdded())}>
            <I18nTsx key={props.addedKey}/>
          </Button>
        </Show>
        <Show when={nonEmptyRemoved() && props.removedKey}>
          <Button class={`interactable ${styles.Button} ${styles.removed}`} onClick={() => onClick(nonEmptyRemoved())}>
            <I18nTsx key={props.removedKey}/>
          </Button>
        </Show>
      </div>
    </Show>);
};
