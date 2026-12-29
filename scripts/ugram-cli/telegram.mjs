import {stat} from 'node:fs/promises';
import path from 'node:path';
import {
  formatBytes,
  formatTable,
  formatTimestamp,
  parseArgs,
  parseMidList,
  parseNonNegativeInt,
  parsePositiveInt,
  truncateText
} from './format.mjs';

const TELEGRAM_HELPERS_SNIPPET = `
function getRootScope() {
  const rs = window.rootScope;
  if(!rs || !rs.managers || !rs.managers.appMessagesManager) {
    throw new Error('Telegram managers are not ready (is Telegram logged in?)');
  }
  return rs;
}

function peerObjectToId(peer) {
  if(!peer || typeof peer !== 'object') return null;
  if(peer._ === 'user') return Number(peer.id);
  if(peer._ === 'chat' || peer._ === 'chatForbidden' || peer._ === 'channel' || peer._ === 'channelForbidden') {
    return -Math.abs(Number(peer.id));
  }
  if(peer._ === 'peerUser') return Number(peer.user_id);
  if(peer._ === 'peerChat') return -Math.abs(Number(peer.chat_id));
  if(peer._ === 'peerChannel') return -Math.abs(Number(peer.channel_id));
  return null;
}

function extractUsername(peer) {
  if(!peer || typeof peer !== 'object') return '';
  if(typeof peer.username === 'string' && peer.username) return peer.username;
  if(Array.isArray(peer.usernames)) {
    const active = peer.usernames.find((u) => u && u.active && u.username);
    if(active) return active.username;
    const first = peer.usernames.find((u) => u && u.username);
    if(first) return first.username;
  }
  return '';
}

function classifyPeer(peer, peerId, myId) {
  if(myId != null && String(peerId) === String(myId)) return 'saved';
  if(!peer) return Number(peerId) < 0 ? 'group' : 'user';
  if(peer._ === 'user') return peer.pFlags && peer.pFlags.bot ? 'bot' : 'user';
  if(peer._ === 'channel' || peer._ === 'channelForbidden') {
    return peer.pFlags && peer.pFlags.megagroup ? 'group' : 'channel';
  }
  if(peer._ === 'chat' || peer._ === 'chatForbidden') return 'group';
  return Number(peerId) < 0 ? 'group' : 'user';
}

function formatPeerTitle(peer, peerId, myId) {
  if(myId != null && String(peerId) === String(myId)) return 'Saved Messages';
  if(!peer) return 'Chat ' + peerId;
  if(typeof peer.title === 'string' && peer.title.trim()) return peer.title.trim();
  const full = [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
  if(full) return full;
  const u = extractUsername(peer);
  return u ? '@' + u : 'Chat ' + peerId;
}

async function getPeerObj(rs, peerId) {
  try {
    if(window.apiManagerProxy && typeof window.apiManagerProxy.getPeer === 'function') {
      const p = window.apiManagerProxy.getPeer(peerId);
      if(p) return p;
    }
  } catch(e) {}
  try {
    return await rs.managers.appPeersManager.getPeer(peerId);
  } catch(e) {
    return null;
  }
}

function normalizeUsernameInput(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^https?:\\/\\/(t\\.me|telegram\\.me|telegram\\.dog)\\//i, '');
  s = s.replace(/^(t\\.me|telegram\\.me|telegram\\.dog)\\//i, '');
  s = s.replace(/^@+/, '');
  s = s.split(/[/?#]/)[0];
  return s.trim();
}

async function resolvePeerSpec(rs, rawSpec) {
  const raw = String(rawSpec ?? '').trim();
  if(!raw) throw new Error('Peer identifier is required');
  const lower = raw.toLowerCase();

  if(lower === 'me' || lower === 'saved' || lower === 'self' || lower === 'saved messages') {
    const myId = rs.myId || (await rs.managers.appUsersManager.getSelf())?.id;
    if(!myId) throw new Error('Unable to determine logged-in Telegram user ID');
    return {peerId: Number(myId), title: 'Saved Messages', kind: 'saved', username: ''};
  }

  if(/^-?\\d+$/.test(raw)) {
    const peerId = Number(raw);
    const peer = await getPeerObj(rs, peerId);
    return {
      peerId,
      title: formatPeerTitle(peer, peerId, rs.myId),
      kind: classifyPeer(peer, peerId, rs.myId),
      username: extractUsername(peer)
    };
  }

  if(raw.startsWith('@') || /^(https?:\\/\\/)?(t\\.me|telegram\\.me|telegram\\.dog)\\//i.test(raw)) {
    const username = normalizeUsernameInput(raw);
    if(!username) throw new Error('Invalid username or link: ' + raw);
    const resolved = await rs.managers.appUsersManager.resolveUsername(username);
    const peerId = peerObjectToId(resolved);
    if(peerId == null) throw new Error('Could not resolve Telegram username: @' + username);
    return {
      peerId,
      title: formatPeerTitle(resolved, peerId, rs.myId),
      kind: classifyPeer(resolved, peerId, rs.myId),
      username: extractUsername(resolved) || username
    };
  }

  // Fuzzy match cached dialogs + dialog search
  const candidates = [];
  const seen = new Set();
  const addDialogList = async(list) => {
    if(!Array.isArray(list)) return;
    for(const dialog of list) {
      const peerId = dialog?.peerId;
      if(peerId == null || seen.has(String(peerId))) continue;
      seen.add(String(peerId));
      const peer = await getPeerObj(rs, peerId);
      candidates.push({
        peerId,
        title: formatPeerTitle(peer, peerId, rs.myId),
        kind: classifyPeer(peer, peerId, rs.myId),
        username: extractUsername(peer)
      });
    }
  };

  try {
    const cached = await rs.managers.dialogsStorage.getCachedDialogs(false);
    await addDialogList(cached);
  } catch(e) {}

  try {
    const searched = await rs.managers.dialogsStorage.getDialogs({query: raw, limit: 25});
    await addDialogList(searched?.dialogs);
  } catch(e) {}

  const exact = candidates.find((c) => c.title.toLowerCase() === lower || (c.username && c.username.toLowerCase() === lower));
  if(exact) return exact;
  const prefix = candidates.find((c) => c.title.toLowerCase().startsWith(lower));
  if(prefix) return prefix;
  const partial = candidates.find((c) => c.title.toLowerCase().includes(lower) || (c.username && c.username.toLowerCase().includes(lower)));
  if(partial) return partial;

  // Final fallback: attempt username resolution directly
  if(/^[a-zA-Z0-9_]{4,}$/.test(raw)) {
    try {
      const resolved = await rs.managers.appUsersManager.resolveUsername(raw);
      const peerId = peerObjectToId(resolved);
      if(peerId != null) {
        return {
          peerId,
          title: formatPeerTitle(resolved, peerId, rs.myId),
          kind: classifyPeer(resolved, peerId, rs.myId),
          username: extractUsername(resolved) || raw
        };
      }
    } catch(e) {}
  }

  throw new Error('Could not resolve Telegram peer: ' + raw);
}

function summarizeMessage(msg) {
  if(!msg) return null;
  let mediaType = null;
  let fileName = null;
  let fileSize = null;
  if(msg.media) {
    if(msg.media._ === 'messageMediaPhoto') {
      mediaType = 'photo';
    } else if(msg.media._ === 'messageMediaDocument' && msg.media.document) {
      const doc = msg.media.document;
      mediaType = doc.type || 'document';
      const fnAttr = Array.isArray(doc.attributes)
        ? doc.attributes.find((a) => a && a._ === 'documentAttributeFilename')
        : null;
      fileName = fnAttr?.file_name || doc.file_name || null;
      fileSize = doc.size != null ? Number(doc.size) : null;
    } else if(msg.media._ === 'messageMediaWebPage') {
      mediaType = 'webpage';
    } else {
      mediaType = msg.media._ || 'media';
    }
  }
  return {
    mid: msg.mid ?? msg.id ?? null,
    id: msg.id ?? msg.mid ?? null,
    peerId: msg.peerId ?? null,
    fromId: msg.fromId ?? null,
    date: msg.date ?? null,
    isOut: Boolean(msg.pFlags && msg.pFlags.out),
    text: typeof msg.message === 'string' ? msg.message : '',
    replyToMid: msg.reply_to?.reply_to_msg_id ?? null,
    mediaType,
    fileName,
    fileSize,
    views: msg.views ?? null
  };
}

async function fetchMessageOrLoad(rs, peerId, mid) {
  let msg = await rs.managers.appMessagesManager.getMessageByPeer(peerId, mid);
  if(msg) return msg;
  await rs.managers.appMessagesManager.getHistory({peerId, offsetId: mid + 1, limit: 10});
  msg = await rs.managers.appMessagesManager.getMessageByPeer(peerId, mid);
  return msg || null;
}
`;

async function evalTelegram(send, body, {timeoutMs = 30000} = {}) {
  const expression = `(async () => {
    ${TELEGRAM_HELPERS_SNIPPET}
    ${body}
  })()`;
  const res = await send('renderer.evaluate', {
    target: 'telegram',
    expression
  }, {timeoutMs});
  return res?.value;
}

export async function runTelegramCommand(send, argv) {
  const sub = argv[0];
  const rest = argv.slice(1);

  if(!sub || sub === '--help' || sub === '-h') {
    throw new Error([
      'Usage: ugram tg <subcommand> [args...]',
      'Subcommands:',
      '  me                                            Show logged-in profile',
      '  chats [--limit 30] [--query Q] [--folder 0]   List or filter chats',
      '  open <peer>                                   Open chat in UI',
      '  messages <peer> [--limit 20] [--offset-id 0]  Read messages from chat',
      '  send <peer> <text...> [--reply-to MID] [--silent]',
      '  send-file <peer> <filepath> [--caption TEXT] [--as-file|--as-media] [--reply-to MID] [--silent]',
      '  forward <from-peer> <mids> <to-peers> [--drop-author]',
      '  edit <peer> <mid> <text...>',
      '  delete <peer> <mids> [--revoke]',
      '  react <peer> <mid> <emoji>',
      '  read <peer>                                   Mark chat as read',
      '  search <query> [--peer PEER] [--limit 20]',
      '  resolve <@username|link>',
      '  download <peer> <mid> [--out PATH]',
      '  folders                                       List chat folders',
      '  call <manager> <method> [json-args...]        Call any rootScope.managers method'
    ].join('\n'));
  }

  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['silent', 'as-file', 'as-media', 'drop-author', 'revoke', 'switch'],
    valueFlags:   ['limit', 'query', 'folder', 'offset-id', 'reply-to', 'caption', 'peer', 'out', 'timeout']
  });

  if(sub === 'me') {
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const self = await rs.managers.appUsersManager.getSelf();
      if(!self) throw new Error('Not logged in to Telegram');
      return {
        id: Number(self.id),
        peerId: Number(rs.myId || self.id),
        username: extractUsername(self),
        phone: self.phone || '',
        firstName: self.first_name || '',
        lastName: self.last_name || '',
        premium: Boolean(self.pFlags && self.pFlags.premium)
      };
    `);
    return {
      data,
      human: (d) => [
        `${[d.firstName, d.lastName].filter(Boolean).join(' ') || d.username || d.id}`,
        `ID: ${d.id}${d.username ? ` | @${d.username}` : ''}${d.phone ? ` | +${d.phone}` : ''}${d.premium ? ' | Premium' : ''}`
      ].join('\n')
    };
  }

  if(sub === 'chats' || sub === 'list-chats') {
    const limit = parsePositiveInt(flags.limit, '--limit', 30);
    const query = flags.query || '';
    const folderId = parseNonNegativeInt(flags.folder, '--folder', 0);

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const query = ${JSON.stringify(query)};
      const limit = ${limit};
      const filterId = ${folderId};
      const res = await rs.managers.dialogsStorage.getDialogs({query, filterId, limit});
      const dialogs = Array.isArray(res?.dialogs) ? res.dialogs : [];
      const chats = [];
      for(const dialog of dialogs.slice(0, limit)) {
        const peerId = dialog.peerId;
        const peer = await getPeerObj(rs, peerId);
        let topMsg = null;
        if(dialog.top_message) {
          try {
            topMsg = await rs.managers.appMessagesManager.getMessageByPeer(peerId, dialog.top_message);
          } catch(e) {}
        }
        chats.push({
          peerId,
          title: formatPeerTitle(peer, peerId, rs.myId),
          username: extractUsername(peer),
          kind: classifyPeer(peer, peerId, rs.myId),
          unreadCount: dialog.unread_count || 0,
          topMessage: dialog.top_message || null,
          lastText: topMsg?.message || (topMsg?.media ? '[' + (topMsg.media._ || 'media') + ']' : ''),
          date: topMsg?.date || null
        });
      }
      return {count: chats.length, total: res?.count ?? chats.length, folderId: filterId, query, chats};
    `);
    return {
      data,
      human: (d) => formatTable(d.chats, [
        {label: 'Peer ID', get: (r) => r.peerId},
        {label: 'Kind', get: (r) => r.kind},
        {label: 'Title', get: (r) => r.title, maxWidth: 28},
        {label: 'Unread', get: (r) => r.unreadCount || ''},
        {label: 'Last Message', get: (r) => truncateText(r.lastText, 44), maxWidth: 44}
      ])
    };
  }

  if(sub === 'open') {
    const peerSpec = positional.join(' ').trim();
    if(!peerSpec) {
      throw new Error('Usage: ugram tg open <peer>');
    }
    await send('view.switch', {mode: 'telegram'}).catch(() => {});
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      if(!window.appImManager || typeof window.appImManager.setInnerPeer !== 'function') {
        throw new Error('window.appImManager is not available');
      }
      await window.appImManager.setInnerPeer({peerId: resolved.peerId});
      return {opened: true, ...resolved};
    `);
    return {
      data,
      human: (d) => `Opened chat: ${d.title} (${d.peerId})`
    };
  }

  if(sub === 'messages' || sub === 'history') {
    const peerSpec = positional.join(' ').trim();
    if(!peerSpec) {
      throw new Error('Usage: ugram tg messages <peer> [--limit 20] [--offset-id 0]');
    }
    const limit = parsePositiveInt(flags.limit, '--limit', 20);
    const offsetId = parseNonNegativeInt(flags['offset-id'], '--offset-id', 0);

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const res = await rs.managers.appMessagesManager.getHistory({
        peerId: resolved.peerId,
        offsetId: ${offsetId},
        limit: ${limit}
      });
      const mids = Array.isArray(res?.history) ? res.history.slice(0, ${limit}) : [];
      const messages = [];
      for(const mid of mids) {
        const msg = await rs.managers.appMessagesManager.getMessageByPeer(resolved.peerId, mid);
        const summary = summarizeMessage(msg);
        if(summary) messages.push(summary);
      }
      return {
        peerId: resolved.peerId,
        title: resolved.title,
        count: messages.length,
        messages
      };
    `);
    return {
      data,
      human: (d) => {
        if(!d.messages.length) return `No messages in ${d.title} (${d.peerId}).`;
        return d.messages.map((m) => {
          const mediaTag = m.mediaType ? ` [${m.mediaType}${m.fileName ? `: ${m.fileName}` : ''}]` : '';
          return `#${m.mid} ${formatTimestamp(m.date)} ${m.isOut ? '->' : '<-'}${mediaTag} ${truncateText(m.text, 140)}`.trim();
        }).join('\n');
      }
    };
  }

  if(sub === 'send') {
    const peerSpec = positional[0];
    const text = positional.slice(1).join(' ');
    if(!peerSpec || !text.trim()) {
      throw new Error('Usage: ugram tg send <peer> <text...> [--reply-to MID] [--silent]');
    }
    const replyToMsgId = flags['reply-to'] !== undefined ? parsePositiveInt(flags['reply-to'], '--reply-to') : undefined;
    const silent = Boolean(flags.silent);

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const text = ${JSON.stringify(text)};
      const sendOpts = {
        peerId: resolved.peerId,
        text,
        ${replyToMsgId !== undefined ? `replyToMsgId: ${replyToMsgId},` : ''}
        ${silent ? 'silent: true,' : ''}
        clearDraft: false
      };
      let sentMid = null;
      const onSent = (payload) => {
        const msg = payload?.message;
        if(msg && String(msg.peerId) === String(resolved.peerId)) {
          sentMid = payload?.mid ?? msg?.mid ?? msg?.id ?? sentMid;
        }
      };
      rs.addEventListener('message_sent', onSent);
      try {
        await rs.managers.appMessagesManager.sendText(sendOpts);
      } finally {
        rs.removeEventListener('message_sent', onSent);
      }
      if(sentMid == null) {
        const dialog = await rs.managers.dialogsStorage.getDialogOnly(resolved.peerId).catch(() => null);
        sentMid = dialog?.top_message ?? null;
      }
      return {
        sent: true,
        peerId: resolved.peerId,
        title: resolved.title,
        mid: sentMid,
        text
      };
    `);
    return {
      data,
      human: (d) => `Sent to ${d.title} (${d.peerId})${d.mid ? ` [mid ${d.mid}]` : ''}: ${truncateText(d.text, 80)}`
    };
  }

  if(sub === 'send-file') {
    const peerSpec = positional[0];
    const rawFilePath = positional[1];
    if(!peerSpec || !rawFilePath) {
      throw new Error('Usage: ugram tg send-file <peer> <filepath> [--caption TEXT] [--as-file|--as-media] [--reply-to MID] [--silent]');
    }
    if(flags['as-file'] && flags['as-media']) {
      throw new Error('Cannot combine --as-file and --as-media');
    }

    const resolvedPath = path.resolve(rawFilePath);
    const fileStats = await stat(resolvedPath).catch(() => null);
    if(!fileStats || !fileStats.isFile()) {
      throw new Error(`File not found: ${resolvedPath}`);
    }

    const caption = flags.caption || '';
    const replyToMsgId = flags['reply-to'] !== undefined ? parsePositiveInt(flags['reply-to'], '--reply-to') : undefined;
    const silent = Boolean(flags.silent);
    const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 300000);

    // Stage file on loopback dev-control server for zero-base64 streaming
    const staged = await send('file.stage', {
      path:  resolvedPath,
      ttlMs: Math.min(Math.max(timeoutMs, 120000), 600000)
    });

    const isMedia = flags['as-media']
      ? true
      : (flags['as-file']
        ? false
        : (staged.mime.startsWith('image/') || staged.mime.startsWith('video/')));

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const stagedUrl = ${JSON.stringify(staged.url)};
      const fileName = ${JSON.stringify(staged.name)};
      const mime = ${JSON.stringify(staged.mime || 'application/octet-stream')};
      const caption = ${JSON.stringify(caption)};
      const isMedia = ${JSON.stringify(isMedia)};
      const waitTimeoutMs = ${Math.max(30000, timeoutMs - 5000)};

      const resp = await fetch(stagedUrl);
      if(!resp.ok) {
        throw new Error('Failed to fetch staged file from loopback server: HTTP ' + resp.status);
      }
      const blob = await resp.blob();
      const file = new File([blob], fileName, {type: mime || 'application/octet-stream'});

      let width;
      let height;
      if(isMedia && mime.startsWith('image/') && typeof createImageBitmap === 'function') {
        try {
          const bmp = await createImageBitmap(blob);
          width = bmp.width;
          height = bmp.height;
          bmp.close?.();
        } catch(e) {}
      }

      let expectedTempId = null;
      let resolveUpload;
      let rejectUpload;
      const uploadDone = new Promise((resolve, reject) => {
        resolveUpload = resolve;
        rejectUpload = reject;
      });
      const bufferedSent = [];
      const bufferedErrors = [];

      const matchSent = (payload) => {
        if(!payload) return false;
        if(expectedTempId != null && (payload.tempId === expectedTempId || payload.tempMessage?.mid === expectedTempId)) {
          return true;
        }
        if(expectedTempId == null && payload.message && String(payload.message.peerId) === String(resolved.peerId)) {
          return true;
        }
        return false;
      };

      const onSent = (payload) => {
        if(expectedTempId == null) {
          bufferedSent.push(payload);
          return;
        }
        if(matchSent(payload)) {
          resolveUpload(payload);
        }
      };

      const onError = (payload) => {
        if(expectedTempId == null) {
          bufferedErrors.push(payload);
          return;
        }
        if(payload && (payload.tempId === expectedTempId || String(payload.peerId) === String(resolved.peerId))) {
          const errMsg = payload.error?.type || payload.error?.message || String(payload.error || 'Upload failed');
          rejectUpload(new Error('Telegram sendFile failed: ' + errMsg));
        }
      };

      rs.addEventListener('message_sent', onSent);
      rs.addEventListener('message_error', onError);

      let timer;
      try {
        const sendOpts = {
          peerId: resolved.peerId,
          file,
          caption,
          isMedia,
          ${replyToMsgId !== undefined ? `replyToMsgId: ${replyToMsgId},` : ''}
          ${silent ? 'silent: true,' : ''}
          ...(width && height ? {width, height} : {})
        };
        const sentRet = await rs.managers.appMessagesManager.sendFile(sendOpts);
        expectedTempId = sentRet?.message?.mid ?? sentRet?.message?.id ?? null;

        const alreadyErr = bufferedErrors.find((p) => expectedTempId == null || p.tempId === expectedTempId);
        if(alreadyErr) {
          const errMsg = alreadyErr.error?.type || alreadyErr.error?.message || String(alreadyErr.error || 'Upload failed');
          throw new Error('Telegram sendFile failed: ' + errMsg);
        }
        const alreadySent = bufferedSent.find((p) => expectedTempId == null
          ? (p.message && String(p.message.peerId) === String(resolved.peerId))
          : (p.tempId === expectedTempId || p.tempMessage?.mid === expectedTempId));

        let sentPayload = alreadySent;
        if(!sentPayload) {
          sentPayload = await Promise.race([
            uploadDone,
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('Timed out waiting for file upload confirmation')), waitTimeoutMs);
            })
          ]);
        }

        return {
          sent: true,
          peerId: resolved.peerId,
          title: resolved.title,
          mid: sentPayload?.mid ?? sentPayload?.message?.mid ?? null,
          tempId: expectedTempId,
          fileName,
          mime,
          size: file.size,
          caption,
          isMedia
        };
      } finally {
        clearTimeout(timer);
        rs.removeEventListener('message_sent', onSent);
        rs.removeEventListener('message_error', onError);
      }
    `, {timeoutMs: timeoutMs + 10000});

    return {
      data,
      human: (d) => `Sent ${d.fileName} (${formatBytes(d.size)}) to ${d.title} (${d.peerId})${d.mid ? ` [mid ${d.mid}]` : ''}`
    };
  }

  if(sub === 'forward') {
    const fromSpec = positional[0];
    const midsRaw = positional[1];
    const toRaw = positional[2];
    if(!fromSpec || !midsRaw || !toRaw) {
      throw new Error('Usage: ugram tg forward <from-peer> <mids> <to-peers> [--drop-author]');
    }
    const mids = parseMidList(midsRaw, 'mids');
    const toSpecs = toRaw.split(',').map((s) => s.trim()).filter(Boolean);
    if(!toSpecs.length) {
      throw new Error('At least one destination peer is required');
    }
    const dropAuthor = Boolean(flags['drop-author']);

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const fromPeer = await resolvePeerSpec(rs, ${JSON.stringify(fromSpec)});
      const mids = ${JSON.stringify(mids)};
      const toSpecs = ${JSON.stringify(toSpecs)};
      const dropAuthor = ${JSON.stringify(dropAuthor)};
      const targets = [];
      for(const spec of toSpecs) {
        const dest = await resolvePeerSpec(rs, spec);
        await rs.managers.appMessagesManager.forwardMessages({
          peerId: dest.peerId,
          fromPeerId: fromPeer.peerId,
          mids,
          dropAuthor
        });
        targets.push(dest);
      }
      return {
        forwarded: true,
        fromPeer,
        mids,
        targets,
        dropAuthor
      };
    `);
    return {
      data,
      human: (d) => `Forwarded ${d.mids.length} message(s) from ${d.fromPeer.title} -> ${d.targets.map((t) => t.title).join(', ')}`
    };
  }

  if(sub === 'edit') {
    const peerSpec = positional[0];
    const mid = parsePositiveInt(positional[1], 'mid');
    const text = positional.slice(2).join(' ');
    if(!peerSpec || !text.trim()) {
      throw new Error('Usage: ugram tg edit <peer> <mid> <text...>');
    }
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const msg = await fetchMessageOrLoad(rs, resolved.peerId, ${mid});
      if(!msg) throw new Error('Message not found: ' + ${mid});
      await rs.managers.appMessagesManager.editMessage(msg, ${JSON.stringify(text)});
      return {edited: true, peerId: resolved.peerId, title: resolved.title, mid: ${mid}, text: ${JSON.stringify(text)}};
    `);
    return {
      data,
      human: (d) => `Edited message #${d.mid} in ${d.title}`
    };
  }

  if(sub === 'delete') {
    const peerSpec = positional[0];
    const midsRaw = positional[1];
    if(!peerSpec || !midsRaw) {
      throw new Error('Usage: ugram tg delete <peer> <mids> [--revoke]');
    }
    const mids = parseMidList(midsRaw, 'mids');
    const revoke = Boolean(flags.revoke);
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      await rs.managers.appMessagesManager.deleteMessages(resolved.peerId, ${JSON.stringify(mids)}, ${JSON.stringify(revoke)});
      return {deleted: true, peerId: resolved.peerId, title: resolved.title, mids: ${JSON.stringify(mids)}, revoke: ${JSON.stringify(revoke)}};
    `);
    return {
      data,
      human: (d) => `Deleted ${d.mids.length} message(s) in ${d.title}${d.revoke ? ' (for everyone)' : ''}`
    };
  }

  if(sub === 'react') {
    const peerSpec = positional[0];
    const mid = parsePositiveInt(positional[1], 'mid');
    const emoji = positional[2];
    if(!peerSpec || !emoji) {
      throw new Error('Usage: ugram tg react <peer> <mid> <emoji>');
    }
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const msg = await fetchMessageOrLoad(rs, resolved.peerId, ${mid});
      if(!msg) throw new Error('Message not found: ' + ${mid});
      await rs.managers.appReactionsManager.sendReaction({
        message: msg,
        reaction: {_: 'reactionEmoji', emoticon: ${JSON.stringify(emoji)}}
      });
      return {reacted: true, peerId: resolved.peerId, title: resolved.title, mid: ${mid}, emoji: ${JSON.stringify(emoji)}};
    `);
    return {
      data,
      human: (d) => `Reacted ${d.emoji} to #${d.mid} in ${d.title}`
    };
  }

  if(sub === 'read') {
    const peerSpec = positional.join(' ').trim();
    if(!peerSpec) {
      throw new Error('Usage: ugram tg read <peer>');
    }
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const dialog = await rs.managers.dialogsStorage.getDialogOnly(resolved.peerId).catch(() => null);
      const maxId = dialog?.top_message || 0;
      await rs.managers.appMessagesManager.readHistory({
        peerId: resolved.peerId,
        maxId,
        force: true
      });
      return {read: true, peerId: resolved.peerId, title: resolved.title, maxId};
    `);
    return {
      data,
      human: (d) => `Marked ${d.title} (${d.peerId}) as read${d.maxId ? ` up to #${d.maxId}` : ''}`
    };
  }

  if(sub === 'search') {
    const query = positional.join(' ').trim();
    if(!query) {
      throw new Error('Usage: ugram tg search <query> [--peer PEER] [--limit 20]');
    }
    const limit = parsePositiveInt(flags.limit, '--limit', 20);
    const peerSpec = flags.peer || '';

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      let peerId;
      let peerTitle = null;
      if(${JSON.stringify(Boolean(peerSpec))}) {
        const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
        peerId = resolved.peerId;
        peerTitle = resolved.title;
      }
      const res = await rs.managers.appMessagesManager.getHistory({
        ...(peerId !== undefined ? {peerId} : {}),
        query: ${JSON.stringify(query)},
        inputFilter: {_: 'inputMessagesFilterEmpty'},
        limit: ${limit}
      });
      const rawMessages = Array.isArray(res?.messages) ? res.messages : [];
      const messages = rawMessages.slice(0, ${limit}).map(summarizeMessage).filter(Boolean);
      return {
        query: ${JSON.stringify(query)},
        peerId: peerId ?? null,
        peerTitle,
        count: messages.length,
        messages
      };
    `);
    return {
      data,
      human: (d) => {
        if(!d.messages.length) return `No matches for "${d.query}".`;
        return d.messages.map((m) => `[peer ${m.peerId}] #${m.mid} ${formatTimestamp(m.date)} ${truncateText(m.text, 120)}`).join('\n');
      }
    };
  }

  if(sub === 'resolve') {
    const spec = positional.join(' ').trim();
    if(!spec) {
      throw new Error('Usage: ugram tg resolve <@username|link|peer>');
    }
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      return await resolvePeerSpec(rs, ${JSON.stringify(spec)});
    `);
    return {
      data,
      human: (d) => `${d.title} (${d.kind}) | peerId: ${d.peerId}${d.username ? ` | @${d.username}` : ''}`
    };
  }

  if(sub === 'download') {
    const peerSpec = positional[0];
    const mid = parsePositiveInt(positional[1], 'mid');
    if(!peerSpec) {
      throw new Error('Usage: ugram tg download <peer> <mid> [--out PATH]');
    }
    const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 300000);

    const inspect = await evalTelegram(send, `
      const rs = getRootScope();
      const resolved = await resolvePeerSpec(rs, ${JSON.stringify(peerSpec)});
      const msg = await fetchMessageOrLoad(rs, resolved.peerId, ${mid});
      if(!msg) throw new Error('Message not found: ' + ${mid});
      if(!msg.media) throw new Error('Message #' + ${mid} + ' has no downloadable media');
      let defaultName = 'tg_' + resolved.peerId + '_' + ${mid};
      if(msg.media._ === 'messageMediaDocument' && msg.media.document) {
        const doc = msg.media.document;
        const fnAttr = Array.isArray(doc.attributes)
          ? doc.attributes.find((a) => a && a._ === 'documentAttributeFilename')
          : null;
        defaultName = fnAttr?.file_name || doc.file_name || (defaultName + '.bin');
      } else if(msg.media._ === 'messageMediaPhoto') {
        defaultName = defaultName + '.jpg';
      } else {
        throw new Error('Unsupported media type for download: ' + msg.media._);
      }
      return {peerId: resolved.peerId, title: resolved.title, mid: ${mid}, defaultName};
    `);

    const destPath = flags.out ? path.resolve(flags.out) : path.resolve(process.cwd(), inspect.defaultName);
    const stagedUpload = await send('file.stageUpload', {
      path:  destPath,
      ttlMs: Math.min(Math.max(timeoutMs, 120000), 600000)
    });

    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const msg = await fetchMessageOrLoad(rs, ${JSON.stringify(inspect.peerId)}, ${mid});
      if(!msg || !msg.media) throw new Error('Message media unavailable');
      let downloadOpts;
      if(msg.media._ === 'messageMediaDocument' && msg.media.document) {
        downloadOpts = {media: msg.media.document};
      } else if(msg.media._ === 'messageMediaPhoto' && msg.media.photo) {
        const sizes = Array.isArray(msg.media.photo.sizes) ? msg.media.photo.sizes : [];
        const thumb = sizes.slice().reverse().find((s) => s && (s._ === 'photoSize' || s._ === 'photoSizeProgressive')) || sizes[sizes.length - 1];
        downloadOpts = {media: msg.media.photo, thumb};
      } else {
        throw new Error('Unsupported media type');
      }
      const blob = await rs.managers.apiFileManager.downloadMedia(downloadOpts);
      const putRes = await fetch(${JSON.stringify(stagedUpload.url)}, {
        method: 'PUT',
        body: blob
      });
      if(!putRes.ok) {
        throw new Error('Failed to write downloaded media: HTTP ' + putRes.status);
      }
      const saved = await putRes.json();
      return {
        downloaded: true,
        peerId: ${JSON.stringify(inspect.peerId)},
        title: ${JSON.stringify(inspect.title)},
        mid: ${mid},
        path: saved.path,
        size: saved.size
      };
    `, {timeoutMs: timeoutMs + 10000});

    return {
      data,
      human: (d) => `Downloaded #${d.mid} from ${d.title} -> ${d.path} (${formatBytes(d.size)})`
    };
  }

  if(sub === 'folders') {
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const raw = await rs.managers.filtersStorage.getFilters();
      const list = Array.isArray(raw) ? raw : Object.values(raw || {});
      const folders = list.filter(Boolean).map((f) => ({
        id: f.id,
        title: typeof f.title === 'string' ? f.title : (f.title?.text || ''),
        pinnedPeers: Array.isArray(f.pinnedPeerIds) ? f.pinnedPeerIds.length : 0,
        includePeers: Array.isArray(f.includePeerIds) ? f.includePeerIds.length : 0
      }));
      return {count: folders.length, folders};
    `);
    return {
      data,
      human: (d) => formatTable(d.folders, [
        {label: 'ID', get: (r) => r.id},
        {label: 'Title', get: (r) => r.title || '(default)'},
        {label: 'Included', get: (r) => r.includePeers},
        {label: 'Pinned', get: (r) => r.pinnedPeers}
      ])
    };
  }

  if(sub === 'call') {
    const manager = positional[0];
    const method = positional[1];
    if(!manager || !method) {
      throw new Error('Usage: ugram tg call <manager> <method> [json-args...]');
    }
    const callArgs = positional.slice(2).map((raw) => {
      try {
        return JSON.parse(raw);
      } catch(error) {
        return raw;
      }
    });
    const data = await evalTelegram(send, `
      const rs = getRootScope();
      const mgr = rs.managers[${JSON.stringify(manager)}];
      if(!mgr) throw new Error('Unknown Telegram manager: ' + ${JSON.stringify(manager)});
      const fn = mgr[${JSON.stringify(method)}];
      if(typeof fn !== 'function') throw new Error('Unknown method: ' + ${JSON.stringify(manager)} + '.' + ${JSON.stringify(method)});
      const result = await fn.apply(mgr, ${JSON.stringify(callArgs)});
      return result === undefined ? null : JSON.parse(JSON.stringify(result));
    `);
    return {
      data,
      human: (d) => JSON.stringify(d, null, 2)
    };
  }

  throw new Error(`Unknown Telegram subcommand: ${sub}`);
}
