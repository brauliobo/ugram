import {openChat} from '../chat';

export async function dismissPaymentToast(user) {
  await user.see('.toast.is-visible');
  await user.click('.chat');
  await user.gone('.toast.is-visible');
}

export async function openSettings(user) {
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-overview"]');
}

export async function openChatMoreMenu(user, peerName, itemText) {
  await openChat(user, peerName);
  await user.click('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child');
  await user.click('.btn-menu.active .btn-menu-item', itemText);
}

export async function openChannelEdit(user, channelName) {
  await openChat(user, channelName);
  await user.click('.chat.active .topbar .chat-info');
  await user.click('#column-right .sidebar-header .transition-item .btn-icon');
  await user.see('[data-testid="edit-peer-modal"]');
}

export async function submitLocalCardFrame(user, {title = 'Visa *4242', token = 'tok_local'} = {}) {
  const frame = await user.see('[data-testid="payment-card-popup-content"] .payment-card-frame iframe');
  window.dispatchEvent(new MessageEvent('message', {
    source: frame.contentWindow,
    origin: location.origin,
    data: JSON.stringify({
      eventType: 'payment_form_submit',
      eventData: {credentials: {type: 'card', token}, title}
    })
  }));
  await user.gone('[data-testid="payment-card-popup-content"]');
}
