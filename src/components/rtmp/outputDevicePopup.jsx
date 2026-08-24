import { createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import PopupElement, { createPopup } from '@components/popups/indexTsx';
import { RadioFormFromValues } from '@components/row';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import '@components/rtmp/outputDevicePopup.scss';
import Section from '@components/section';
export default function showOutputDevicePopup(options) {
    createPopup(() => {
        // Tracked outside the JSX render so onPick captures the latest selection
        // — `RadioFormFromValues` reports changes via callback, not a signal, and
        // we only need the final value at confirm time.
        let chosenDeviceId = options.currentId || '';
        // Guard against firing `onStaleCurrentId` more than once per popup
        // lifecycle (it's an idempotent prune, but repeated calls would still
        // shadow follow-up user picks made before the popup closes).
        let prunedStaleId = false;
        const [devices, setDevices] = createSignal(undefined);
        const refresh = () => {
            navigator.mediaDevices.enumerateDevices().then((list) => {
                var _a;
                const filtered = list.filter((d) => d.kind === options.kind);
                setDevices(filtered);
                // If the persisted id is set but the device is gone, fall back to
                // Default in the UI and notify the caller so it can clear the
                // stored id — otherwise the radio list shows nothing selected and
                // the next call attempt would still try the dead id.
                if (!prunedStaleId &&
                    chosenDeviceId &&
                    !filtered.some((d) => d.deviceId === chosenDeviceId)) {
                    prunedStaleId = true;
                    chosenDeviceId = '';
                    (_a = options.onStaleCurrentId) === null || _a === void 0 ? void 0 : _a.call(options);
                }
            }).catch(() => setDevices([]));
        };
        onMount(() => {
            var _a, _b;
            refresh();
            // Re-enumerate if the user plugs/unplugs a device while the picker is
            // open — keeps the radio list in sync without forcing a reopen.
            (_b = (_a = navigator.mediaDevices).addEventListener) === null || _b === void 0 ? void 0 : _b.call(_a, 'devicechange', refresh);
            onCleanup(() => { var _a, _b; return (_b = (_a = navigator.mediaDevices).removeEventListener) === null || _b === void 0 ? void 0 : _b.call(_a, 'devicechange', refresh); });
        });
        const renderForm = () => {
            const list = devices();
            if (!list)
                return;
            // Drop placeholder entries Chrome returns before media permission is
            // granted — they share an empty/`'default'` deviceId with our own
            // "Default" sentinel below and would otherwise render as a duplicate.
            const filtered = list.filter((d) => d.deviceId && d.deviceId !== 'default');
            const values = [
                {
                    textElement: i18n('Rtmp.OutputPopup.Default'),
                    value: '',
                    // @ts-ignore — RadioField's `checked` typing is overly strict; the
                    // value is honoured by setValueSilently regardless.
                    checked: !chosenDeviceId
                },
                ...filtered.map((device) => ({
                    textElement: wrapEmojiText(device.label || device.deviceId),
                    value: device.deviceId,
                    checked: device.deviceId === chosenDeviceId
                }))
            ];
            return RadioFormFromValues(values, (id) => {
                chosenDeviceId = id;
            });
        };
        const [show, setShow] = createSignal(false);
        createEffect(() => {
            if (devices()) {
                setShow(true);
            }
        });
        return (<PopupElement class="rtmp-output-popup" closable show={show()}>
        <PopupElement.Header>
          <PopupElement.CloseButton />
          <PopupElement.Title>{i18n(options.titleLangKey || 'Rtmp.OutputPopup.Title')}</PopupElement.Title>
        </PopupElement.Header>
        <PopupElement.Body>
          <PopupElement.Scrollable>
            <Section noMarginBottom>
              {renderForm()}
            </Section>
            <PopupElement.FooterPlaceholder />
          </PopupElement.Scrollable>
        </PopupElement.Body>
        <PopupElement.Footer floating>
          <PopupElement.FooterButton color="primary" langKey="Save" callback={() => {
                options.onPick(chosenDeviceId);
            }}/>
        </PopupElement.Footer>
      </PopupElement>);
    });
}
