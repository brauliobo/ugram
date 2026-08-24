import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import Section from '@components/section';
import Row from '@components/rowTsx';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import { useAppSettings } from '@stores/appSettings';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
import showOutputDevicePopup from '@components/rtmp/outputDevicePopup';
import applyDeviceToActiveCall from '@lib/calls/applyDeviceToActiveCall';
import MicrophoneLevelMeter from '@components/call/microphoneLevelMeter';
import CallCameraSection from '@components/call/cameraSection';
import '@components/call/settingsPopup.scss';
// Speakers-and-Camera settings tab. Mirrors tdesktop's settings_calls
// "Calls" panel: Speakers → Microphone (+ live level meter) → Camera (+
// preview) → Accept calls toggle. We deliberately do NOT include tdesktop's
// "Open system sound preferences" entry — there is no web-platform analog.
//
// The "use the same devices for calls" toggle that tdesktop carries is also
// omitted: tweb has no separate "global" audio output device (the only
// non-call output device picker is the RTMP livestream sink, which is
// per-livestream-popup), so the toggle would always be a no-op here.
export default function SpeakersAndCamera() {
    var _a, _b, _c;
    const [tab] = useSuperTab();
    const promiseCollector = usePromiseCollector();
    const [appSettings, setAppSettings] = useAppSettings();
    const [devices, setDevices] = createSignal([]);
    // Current authorization carries the `call_requests_disabled` flag; we read
    // it on mount and write back via account.changeAuthorizationSettings.
    // Optimistic UI mirrors tdesktop's pattern — the server has no echo, so a
    // failed call rolls the signal back.
    const [currentAuth, setCurrentAuth] = createSignal(undefined);
    const acceptCalls = () => { var _a, _b; return !((_b = (_a = currentAuth()) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.call_requests_disabled); };
    const refreshDevices = () => {
        navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => setDevices([]));
    };
    // Fetch the current authorization once on mount. Stored in the tab's
    // promise collector so the tab waits for it to render — the toggle is
    // checkbox-with-no-loading-state today, and showing it briefly OFF before
    // flipping back ON would look like a flicker.
    promiseCollector.collect(rootScope.managers.appAccountManager.getAuthorizations()
        .then((res) => {
        const cur = res.authorizations.find((a) => { var _a; return (_a = a.pFlags) === null || _a === void 0 ? void 0 : _a.current; });
        setCurrentAuth(cur);
    })
        .catch(() => { }));
    onMount(() => {
        var _a, _b;
        tab.header.classList.add('with-border');
        refreshDevices();
        (_b = (_a = navigator.mediaDevices).addEventListener) === null || _b === void 0 ? void 0 : _b.call(_a, 'devicechange', refreshDevices);
        onCleanup(() => {
            var _a, _b;
            (_b = (_a = navigator.mediaDevices).removeEventListener) === null || _b === void 0 ? void 0 : _b.call(_a, 'devicechange', refreshDevices);
        });
    });
    const labelFor = (kind, id) => {
        if (!id)
            return i18n('CallSettings.DeviceDefault');
        const found = devices().find((d) => d.kind === kind && d.deviceId === id);
        return found ? wrapEmojiText(found.label || found.deviceId) : i18n('CallSettings.DeviceDefault');
    };
    const onPickSpeaker = () => {
        var _a;
        showOutputDevicePopup({
            kind: 'audiooutput',
            currentId: ((_a = appSettings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '',
            titleLangKey: 'CallSettings.Speakers',
            onPick: (id) => {
                setAppSettings('callDevices', 'speakerId', id);
                applyDeviceToActiveCall('speaker', id);
            },
            onStaleCurrentId: () => {
                setAppSettings('callDevices', 'speakerId', '');
            }
        });
    };
    const onPickMicrophone = () => {
        var _a;
        showOutputDevicePopup({
            kind: 'audioinput',
            currentId: ((_a = appSettings.callDevices) === null || _a === void 0 ? void 0 : _a.microphoneId) || '',
            titleLangKey: 'CallSettings.Microphone',
            onPick: (id) => {
                setAppSettings('callDevices', 'microphoneId', id);
                applyDeviceToActiveCall('microphone', id);
            },
            onStaleCurrentId: () => {
                setAppSettings('callDevices', 'microphoneId', '');
            }
        });
    };
    const onToggleAcceptCalls = (checked) => {
        var _a;
        const auth = currentAuth();
        if (!auth)
            return;
        const previous = (_a = auth.pFlags) === null || _a === void 0 ? void 0 : _a.call_requests_disabled;
        // Optimistic local flip — re-create the pFlags object so Solid's signal
        // equality fires.
        setCurrentAuth(Object.assign(Object.assign({}, auth), { pFlags: Object.assign(Object.assign({}, auth.pFlags), { call_requests_disabled: checked ? undefined : true }) }));
        rootScope.managers.appAccountManager.changeAuthorizationSettings(auth.hash, { callRequestsDisabled: !checked }).catch((err) => {
            setCurrentAuth(Object.assign(Object.assign({}, auth), { pFlags: Object.assign(Object.assign({}, auth.pFlags), { call_requests_disabled: previous }) }));
            console.error('changeAuthorizationSettings failed', err);
        });
    };
    return (<>
      <Section name="CallSettings.OutputSection">
        <Row clickable={onPickSpeaker}>
          <Row.Title titleRight={labelFor('audiooutput', ((_a = appSettings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '')} titleRightSecondary>
            {i18n('CallSettings.OutputDevice')}
          </Row.Title>
        </Row>
      </Section>

      <Section name="CallSettings.InputSection">
        <Row clickable={onPickMicrophone}>
          <Row.Title titleRight={labelFor('audioinput', ((_b = appSettings.callDevices) === null || _b === void 0 ? void 0 : _b.microphoneId) || '')} titleRightSecondary>
            {i18n('CallSettings.InputDevice')}
          </Row.Title>
        </Row>
        <div class="speakers-and-camera-meter-wrap">
          <MicrophoneLevelMeter deviceId={(_c = appSettings.callDevices) === null || _c === void 0 ? void 0 : _c.microphoneId}/>
        </div>
      </Section>

      <CallCameraSection />

      <Show when={currentAuth()}>
        <Section caption="CallSettings.AcceptCalls.Caption">
          {/* No `clickable` — toggle's own label-click already handles the
            flip. See the matching note in settingsPopup.tsx. */}
          <Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx toggle checked={acceptCalls()} onChange={onToggleAcceptCalls}/>
            </Row.CheckboxFieldToggle>
            <Row.Title>{i18n('CallSettings.AcceptCalls')}</Row.Title>
          </Row>
        </Section>
      </Show>
    </>);
}
