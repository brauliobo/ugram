export function showCallDevicePicker(options, picker) {
    if (picker) {
        picker(options);
        return;
    }
    void import('@components/rtmp/outputDevicePopup').then(({ default: showOutputDevicePopup }) => {
        showOutputDevicePopup(options);
    }).catch((error) => {
        console.error('Failed to open call device picker', error);
    });
}
