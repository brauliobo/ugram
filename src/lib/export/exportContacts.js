import {escapeHtml} from '@lib/export/exportWriters';

export const CONTACTS_EXPORT_ABOUT = 'If you allow access, your contacts are continuously synced with Telegram.';

function extractPrimaryUsername(contact) {
  if(typeof contact?.username === 'string' && contact.username.trim()) {
    return contact.username.trim().replace(/^@+/, '');
  }
  if(Array.isArray(contact?.usernames)) {
    for(const entry of contact.usernames) {
      if(!entry || typeof entry.username !== 'string' || !entry.username.trim()) continue;
      if(entry.pFlags?.disabled || entry.active === false) continue;
      return entry.username.trim().replace(/^@+/, '');
    }
  }
  return '';
}

function formatContactDate(rawDate, fallbackDate = '') {
  if(typeof rawDate === 'number' && Number.isFinite(rawDate) && rawDate > 0) {
    const ms = rawDate > 1e12 ? rawDate : rawDate * 1000;
    return new Date(ms).toISOString();
  }
  if(typeof rawDate === 'string' && rawDate.trim()) {
    return rawDate.trim();
  }
  return fallbackDate;
}

export function normalizeContactEntry(contact, fallbackDate = '') {
  if(!contact || typeof contact !== 'object') return undefined;
  const rawId = contact.id ?? contact.user_id;
  const id = rawId !== undefined && rawId !== null ? rawId : undefined;
  const firstName = String(contact.first_name ?? contact.firstName ?? '');
  const lastName = String(contact.last_name ?? contact.lastName ?? '');
  const username = extractPrimaryUsername(contact);
  const phoneNumber = String(contact.phone_number ?? contact.phone ?? '');
  const date = formatContactDate(contact.date ?? contact.date_unixtime, fallbackDate);

  return {
    id,
    first_name: firstName,
    last_name: lastName,
    username,
    phone_number: phoneNumber,
    date
  };
}

async function resolveContactRecord(item, managers) {
  if(item && typeof item === 'object' && (item.first_name !== undefined || item.phone !== undefined || item.phone_number !== undefined || item.username !== undefined || item.id !== undefined)) {
    return item;
  }
  const userId = item && typeof item === 'object' ? item.user_id : item;
  if(userId === undefined || userId === null) return undefined;

  let user;
  if(typeof managers?.appUsersManager?.getUser === 'function') {
    try {
      user = await managers.appUsersManager.getUser(userId);
    } catch{
      user = undefined;
    }
  }
  if(!user && typeof managers?.appPeersManager?.getPeer === 'function') {
    try {
      user = await managers.appPeersManager.getPeer(userId);
    } catch{
      user = undefined;
    }
  }
  if(user && typeof user === 'object') {
    return item && typeof item === 'object' && item.date !== undefined ?
      {...user, date: item.date} :
      user;
  }
  return {id: userId};
}

export async function fetchExportContacts(managers, {exportDate} = {}) {
  const fallbackDate = exportDate instanceof Date ? exportDate.toISOString() : '';
  const usersManager = managers?.appUsersManager;
  if(typeof usersManager?.getContacts !== 'function') {
    return {
      about: CONTACTS_EXPORT_ABOUT,
      list: []
    };
  }

  let rawResult;
  try {
    rawResult = await usersManager.getContacts();
  } catch{
    return {
      about: CONTACTS_EXPORT_ABOUT,
      list: []
    };
  }

  let rawItems = [];
  if(Array.isArray(rawResult)) {
    rawItems = rawResult;
  } else if(Array.isArray(rawResult?.users)) {
    rawItems = rawResult.users;
  } else if(Array.isArray(rawResult?.contacts)) {
    rawItems = rawResult.contacts;
  }

  const seen = new Set();
  const list = [];
  for(const item of rawItems) {
    const resolved = await resolveContactRecord(item, managers);
    const normalized = normalizeContactEntry(resolved, fallbackDate);
    if(!normalized) continue;
    const dedupKey = normalized.id !== undefined ?
      `id:${normalized.id}` :
      `phone:${normalized.phone_number}:${normalized.first_name}:${normalized.last_name}`;
    if(seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    list.push(normalized);
  }

  return {
    about: CONTACTS_EXPORT_ABOUT,
    list
  };
}

export function serializeContactsToHtml(contactsPayload, {backHref = '../export_results.html', exportedAt = ''} = {}) {
  const list = Array.isArray(contactsPayload?.list) ? contactsPayload.list : [];
  const rows = list.map((contact) => {
    const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim();
    const displayName = fullName || (contact.username ? `@${contact.username}` : `User #${contact.id ?? ''}`);
    const usernameCell = contact.username ? `@${escapeHtml(contact.username)}` : '—';
    const phoneCell = contact.phone_number ? escapeHtml(contact.phone_number) : '—';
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
