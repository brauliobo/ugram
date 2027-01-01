export const DEVICES = [
  {kind: 'audiooutput', deviceId: 'speaker-a', groupId: 'g1', label: 'Desk speakers'},
  {kind: 'audiooutput', deviceId: 'speaker-b', groupId: 'g2', label: 'Display speakers'},
  {kind: 'audioinput', deviceId: 'mic-a', groupId: 'g1', label: 'Desk microphone'},
  {kind: 'audioinput', deviceId: 'mic-b', groupId: 'g2', label: 'USB microphone'},
  {kind: 'videoinput', deviceId: 'cam-front', groupId: 'g1', label: 'Front camera', facingMode: 'user'},
  {kind: 'videoinput', deviceId: 'cam-back', groupId: 'g2', label: 'Document camera', facingMode: 'environment'}
];

export async function openSpeakersAndCamera(user) {
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-speakers"]');
  await user.see('[data-testid="speakers-camera-settings"]');
}

export function keyEvent(type, init) {
  return new KeyboardEvent(type, {bubbles: true, cancelable: true, ...init});
}
