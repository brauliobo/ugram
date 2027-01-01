import {escapeHtml} from '@lib/export/exportWriters';
import backend from '@backend';

const CONTACTS_EXPORT_ABOUT = 'If you allow access, your contacts are continuously synced with Telegram.';

function normalizeContactEntry(contact, date = '') {
  const {id, firstName, lastName, username, phoneNumber} = backend.model.peer.exportContact(contact);
  return {
    id,
    firstName,
    lastName,
    username: username.trim().replace(/^@+/, ''),
    phoneNumber,
    date
  };
}

export async function fetchExportContacts({exportDate} = {}) {
  const date = exportDate ? exportDate.toISOString() : '';
  const [contacts, saved] = await Promise.all([backend.contacts.list(), backend.account.getExportContacts()]);
  const list = contacts.map((contact) => normalizeContactEntry(contact, date));
  const byPhone = new Map(list.filter((entry) => entry.phoneNumber).map((entry) => [entry.phoneNumber, entry]));
  for(const entry of saved) {
    const match = byPhone.get(entry.phoneNumber);
    if(match) match.date = entry.date;
    else list.push(entry);
  }
  return {
    about: CONTACTS_EXPORT_ABOUT,
    list
  };
}

export function contactsForJson({about, list}) {
  return {
    about,
    list: list.map(({id, firstName, lastName, username, phoneNumber, date}) => ({
      id,
      first_name: firstName,
      last_name: lastName,
      username,
      phone_number: phoneNumber,
      date
    }))
  };
}

export function serializeContactsToHtml(contactsPayload, {backHref = '../export_results.html', exportedAt = ''} = {}) {
  const list = Array.isArray(contactsPayload?.list) ? contactsPayload.list : [];
  const rows = list.map((contact) => {
    const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim();
    const displayName = fullName || (contact.username ? `@${contact.username}` : `User #${contact.id ?? ''}`);
    const usernameCell = contact.username ? `@${escapeHtml(contact.username)}` : '—';
    const phoneCell = contact.phoneNumber ? escapeHtml(contact.phoneNumber) : '—';
    const idCell = contact.id !== undefined ? escapeHtml(String(contact.id)) : '—';
    const dateCell = contact.date ? escapeHtml(contact.date) : '—';
    return [
      '<tr class="contact-row">',
      `<td class="contact-name">${escapeHtml(displayName)}</td>`,
      `<td class="contact-username">${usernameCell}</td>`,
      `<td class="contact-phone">${phoneCell}</td>`,
      `<td class="contact-id">${idCell}</td>`,
      `<td class="contact-date">${dateCell}</td>`,
      '</tr>'
    ].join('');
  }).join('\n');

  const bodyContent = list.length ? [
    '<table class="contacts-table">',
    '<thead><tr><th>Name</th><th>Username</th><th>Phone</th><th>ID</th><th>Date</th></tr></thead>',
    `<tbody>${rows}</tbody>`,
    '</table>'
  ].join('\n') : '<p class="empty-state">No contacts exported.</p>';

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Telegram Contacts Export</title>',
    '<style>',
    ':root { --bg: Canvas; --fg: CanvasText; --muted: GrayText; --border: ButtonBorder; --card: Field; }',
    'body { margin: 0; padding: 24px; background: var(--bg); color: var(--fg); line-height: 1.5; }',
    '.export-wrap { max-width: 920px; margin: 0 auto; }',
    '.export-header { border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-bottom: 20px; }',
    '.back-link { display: inline-block; margin-bottom: 8px; font-size: 0.9rem; }',
    '.export-meta { color: var(--muted); font-size: 0.875rem; margin: 4px 0 0; }',
    '.contacts-table { width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--border); }',
    '.contacts-table th, .contacts-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); font-size: 0.9rem; }',
    '.contacts-table th { color: var(--muted); font-weight: 600; }',
    '.empty-state { color: var(--muted); }',
    '</style>',
    '</head>',
    '<body>',
    '<main class="export-wrap">',
    `<header class="export-header"><a class="back-link" href="${escapeHtml(backHref)}">&larr; Back to Export Summary</a><h1>Contacts</h1><p class="export-meta">${list.length} contacts${exportedAt ? ` &middot; Exported at ${escapeHtml(exportedAt)}` : ''}</p></header>`,
    bodyContent,
    '</main>',
    '</body>',
    '</html>'
  ].join('\n');
}
