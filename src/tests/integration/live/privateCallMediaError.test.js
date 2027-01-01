import {CALL, press, seeSameEmoji, withBob} from './call';

test('Alice sees an error toast on 1:1 camera and screen failures while keeping cancelled screen picker silent', async() => {
  const {user, alice, bobPhone} = await withBob();

  bobPhone.ring(alice);
  await user.see(`${CALL} .call-title`, 'Bob');
  await press(user, 'Accept');
  await seeSameEmoji(user, bobPhone);
  await user.see(`${CALL} .call-subtitle`, '00:0');

  const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const origGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
  try {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Camera busy', 'NotReadableError'));
    await press(user, 'Camera');
    await user.see('.toast.is-visible', 'An error occurred');
    await user.see(`${CALL} .call-button:not(.active)`);
    await user.click(CALL);
    await user.gone('.toast.is-visible');

    let pickerAttempts = 0;
    navigator.mediaDevices.getDisplayMedia = () => {
      ++pickerAttempts;
      return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    };
    await press(user, 'Screen');
    await vi.waitFor(() => expect(pickerAttempts).toBe(1));
    await vi.waitFor(() => expect(document.querySelector(`${CALL} .call-button.active`)).toBeNull());
    expect(document.querySelector('.toast.is-visible')).toBeNull();

    navigator.mediaDevices.getDisplayMedia = () => Promise.reject(new DOMException('Capture error', 'NotReadableError'));
    await press(user, 'Screen');
    await user.see('.toast.is-visible', 'An error occurred');
    expect(document.querySelector(`${CALL} .call-button.active`)).toBeNull();
  } finally {
    navigator.mediaDevices.getUserMedia = origGetUserMedia;
    navigator.mediaDevices.getDisplayMedia = origGetDisplayMedia;
  }
});
