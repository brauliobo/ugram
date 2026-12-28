import PopupElement from '@components/popups';
import {mountVueRegion} from '@/vue';
import CallSettingsPopup from '@/vue/call/CallSettingsPopup.vue';
import {applyCallOutputVolume, normalizeCallOutputVolume} from '@components/call/callSettingsController';
import {appSettingsSource} from '@stores/appSettings';
import '@components/call/settingsPopup.scss';

function createVolumeSection(options) {
    const section = document.createElement('div');
    section.className = 'call-settings-popup-section';
    section.dataset.testid = 'call-settings-output-volume-section';
    section.style.padding = '0 var(--spacing-3, 0.75rem) var(--spacing-3, 0.75rem)';

    const card = document.createElement('div');
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.gap = 'var(--spacing-2, 0.5rem)';
    card.style.padding = 'var(--spacing-3, 0.75rem)';
    card.style.borderRadius = '0.75rem';
    card.style.background = 'var(--surface-color)';
    card.style.border = '1px solid var(--border-color)';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.color = 'var(--primary-text-color)';
    header.style.fontSize = 'var(--type-secondary-size, 0.875rem)';

    const label = document.createElement('label');
    label.textContent = 'Output Volume';
    const valueEl = document.createElement('span');
    valueEl.style.color = 'var(--secondary-text-color)';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.01';
    slider.dataset.testid = 'call-settings-output-volume';
    slider.setAttribute('aria-label', 'Output Volume');
    slider.style.width = '100%';
    slider.style.accentColor = 'var(--primary-color)';

    const renderVolume = (volume) => {
        const normalized = normalizeCallOutputVolume(volume);
        slider.value = String(normalized);
        valueEl.textContent = `${Math.round(normalized * 100)}%`;
        applyCallOutputVolume(options.instance, normalized);
    };

    renderVolume(appSettingsSource.get()?.callDevices?.speakerVolume);

    const onInput = () => {
        const normalized = normalizeCallOutputVolume(slider.value);
        valueEl.textContent = `${Math.round(normalized * 100)}%`;
        applyCallOutputVolume(options.instance, normalized);
        void Promise.resolve(appSettingsSource.set('callDevices', 'speakerVolume', normalized)).catch(() => {});
    };
    slider.addEventListener('input', onInput);

    const unsubscribe = appSettingsSource.subscribe(({settings}) => {
        renderVolume(settings?.callDevices?.speakerVolume);
    });

    header.append(label, valueEl);
    card.append(header, slider);
    section.append(card);

    return {
        element: section,
        destroy: () => {
            unsubscribe();
            slider.removeEventListener('input', onInput);
            section.remove();
        }
    };
}

class CallSettingsPopupBoundary extends PopupElement {
    constructor(options) {
        super('call-settings-popup', {
            closable: true,
            body: true,
            scrollable: true,
            title: 'CallSettings.Title'
        });
        this.body.classList.add('call-settings-popup-body');
        const host = document.createElement('div');
        host.dataset.vueMountOwner = 'call-settings-popup';
        this.scrollable.container.append(host);
        this.volumeSection = createVolumeSection(options);
        this.scrollable.container.append(this.volumeSection.element);
        this.mountHandle = mountVueRegion({
            component: CallSettingsPopup,
            target: host,
            props: {
                options,
                onClose: () => this.hide()
            }
        });
        this.addEventListener('closeAfterTimeout', () => {
            this.volumeSection.destroy();
            this.mountHandle.unmount();
            host.remove();
        });
    }
}
export default function showCallSettingsPopup(options) {
    PopupElement.createPopup(CallSettingsPopupBoundary, options).show();
}
