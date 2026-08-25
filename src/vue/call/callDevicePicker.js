import showOutputDevicePopup from '@components/rtmp/outputDevicePopup';

export function showCallDevicePicker(options, picker) {
    if (picker) {
        picker(options);
        return;
    }
    showOutputDevicePopup(options);
}
