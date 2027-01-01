import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

export async function openPrivacy(setup = () => {}) {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  setup(server.world, alice);
  const {user} = await boot({server, accounts: [alice]});
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid=settings-row-privacy]');
  return {server, user};
}

export async function submitFactor(user, step, value) {
  await user.type(`.tabs-tab.active:not(.from) [data-testid=two-factor-${step}-input]`, value);
  await user.click(`.tabs-tab.active:not(.from) [data-testid=two-factor-${step}-continue]:not([disabled])`);
}
