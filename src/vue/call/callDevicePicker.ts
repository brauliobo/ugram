import type {OutputDevicePopupOptions} from '@components/rtmp/outputDevicePopup';

export type CallDevicePicker = (options: OutputDevicePopupOptions) => void;

export function showCallDevicePicker(
  options: OutputDevicePopupOptions,
  picker?: CallDevicePicker
) {
  if(picker) {
    picker(options);
    return;
  }

  void import('@components/rtmp/outputDevicePopup').then(({default: showOutputDevicePopup}) => {
    showOutputDevicePopup(options);
  }).catch((error) => {
    console.error('Failed to open call device picker', error);
  });
}
