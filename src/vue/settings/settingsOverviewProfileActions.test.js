import {createSettingsOverviewProfileActions} from './settingsOverviewProfileActions';

describe('settings overview profile actions', () => {
  it('routes QR, Edit, and Logout through injected production boundaries', async() => {
    const openEdit = vi.fn();
    const openLogout = vi.fn();
    const openQr = vi.fn();
    const actions = createSettingsOverviewProfileActions({openEdit, openLogout, openQr});
    const snapshot = {name: 'Casey River'};
    const intents = {
      edit: {peerId: 17, type: 'settings-profile-edit'},
      logout: {peerId: 17, type: 'settings-profile-logout'},
      qr: {peerId: 17, type: 'settings-profile-qr'}
    };

    await actions.qr(intents.qr, snapshot);
    await actions.edit(intents.edit, snapshot);
    await actions.logout(intents.logout, snapshot);

    expect(openQr).toHaveBeenCalledWith(intents.qr, snapshot);
    expect(openEdit).toHaveBeenCalledWith(intents.edit, snapshot);
    expect(openLogout).toHaveBeenCalledWith(intents.logout, snapshot);
  });
});
