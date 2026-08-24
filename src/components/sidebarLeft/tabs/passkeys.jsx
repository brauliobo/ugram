var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Section from '@components/section';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import anchorCallback from '@helpers/dom/anchorCallback';
import MediaHeader from '@components/mediaHeader';
import { createEffect, createSignal, For, Show } from 'solid-js';
import createMiddleware from '@helpers/solid/createMiddleware';
import styles from '@components/sidebarLeft/tabs/passkeys.module.scss';
import showPasskeyPopup, { createPasskey } from '@components/popups/passkey';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import Button from '@components/buttonTsx';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import findAndSplice from '@helpers/array/findAndSplice';
import { useAppConfig } from '@stores/appState';
const PasskeyItem = (passkey) => {
    const [tab] = useSuperTab();
    const { rootScope, wrapEmojiText, wrapAdaptiveCustomEmoji, Row, i18n, confirmationPopup, formatDate } = useHotReloadGuard();
    const [disabled, setDisabled] = createSignal(false);
    const subtitle = () => {
        const created = i18n('Privacy.Passkey.Created', [formatDate(new Date(passkey.date * 1000), { withTime: true })]);
        if (!passkey.last_usage_date)
            return created;
        const lastUsed = i18n('Privacy.Passkey.LastUsage', [formatDate(new Date(passkey.last_usage_date * 1000), { withTime: true })]);
        return [created, ' • ', lastUsed];
    };
    return (<Row disabled={disabled()} contextMenu={{
            buttons: [{
                    icon: 'delete',
                    text: 'Delete',
                    onClick: () => __awaiter(void 0, void 0, void 0, function* () {
                        yield confirmationPopup({
                            titleLangKey: 'Passkey.Deletion.Title',
                            descriptionLangKey: 'Passkey.Deletion.Text',
                            button: {
                                langKey: 'Delete',
                                isDanger: true
                            }
                        });
                        setDisabled(true);
                        rootScope.managers.appAccountManager.deletePasskey(passkey.id).finally(() => {
                            tab.payload.setPasskeys((passkeys) => {
                                const arr = [...passkeys];
                                findAndSplice(arr, (item) => item.id === passkey.id);
                                return arr;
                            });
                        });
                    }),
                    danger: true
                }]
        }}>
      <Show when={!passkey.software_emoji_id}>
        <Row.Icon icon="key"/>
      </Show>
      <Row.Title class="text-bold">{wrapEmojiText(passkey.name)}</Row.Title>
      <Row.Subtitle>{subtitle()}</Row.Subtitle>
      <Show when={passkey.software_emoji_id}>
        <Row.Media size="abitbigger">
          {wrapAdaptiveCustomEmoji({
            docId: passkey.software_emoji_id,
            size: 42,
            wrapOptions: {
                middleware: createMiddleware().get()
            }
        }).container}
        </Row.Media>
      </Show>
    </Row>);
};
const PasskeysTab = () => {
    const [tab] = useSuperTab();
    const { i18n } = useHotReloadGuard();
    const appConfig = useAppConfig();
    const onCreation = (passkey) => {
        tab.payload.setPasskeys((passkeys) => {
            const arr = [...passkeys];
            arr.unshift(passkey);
            return arr;
        });
    };
    createEffect(() => {
        if (!tab.payload.passkeys.length && !IS_WEB_AUTHN_SUPPORTED) {
            tab.close();
        }
    });
    return (<Section class={styles.container} caption="Privacy.Passkeys.Caption" captionArgs={[anchorCallback(() => showPasskeyPopup(onCreation))]}>
      <MediaHeader>
        <MediaHeader.Sticker name="key" size={100}/>
        <MediaHeader.Subtitle secondary>{i18n('Passkey.Subtitle')}</MediaHeader.Subtitle>
      </MediaHeader>
      <div class={styles.items}>
        <For each={tab.payload.passkeys}>
          {PasskeyItem}
        </For>
        <Show when={IS_WEB_AUTHN_SUPPORTED &&
            tab.payload.passkeys.length < appConfig.passkeys_account_passkeys_max}>
          <Button text="Privacy.Passkey.Create" primaryTransparent icon="add" onClick={() => createPasskey().then(onCreation)}/>
        </Show>
      </div>
    </Section>);
};
export default PasskeysTab;
