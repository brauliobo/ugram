export const SNAKE_TL_RIGHT_NAMES = new Set([
  // chatBannedRights
  'view_messages', 'send_messages', 'send_media', 'send_stickers', 'send_gifs',
  'send_games', 'send_inline', 'embed_links', 'send_polls', 'change_info',
  'invite_users', 'pin_messages', 'manage_topics', 'send_photos', 'send_videos',
  'send_roundvideos', 'send_audios', 'send_voices', 'send_docs', 'send_plain',
  'edit_rank', 'send_reactions', 'manage_linked_peers',
  // chatAdminRights
  'post_messages', 'edit_messages', 'delete_messages', 'ban_users', 'add_admins',
  'manage_call', 'post_stories', 'edit_stories', 'delete_stories',
  'manage_direct_messages', 'manage_ranks', 'manage_welcome_messages',
  // synthetic hasRights actions
  'just_admin', 'invite_links', 'change_permissions', 'view_participants',
  'toggle_forum', 'change_type', 'delete_chat', 'create_giveaway',
  // businessBotRights
  'read_messages', 'delete_sent_messages', 'delete_received_messages',
  'edit_name', 'edit_bio', 'edit_profile_photo', 'edit_username',
  'view_gifts', 'sell_gifts', 'change_gift_settings',
  'transfer_and_upgrade_gifts', 'transfer_stars', 'manage_stories'
]);

const AMBIGUOUS_RIGHT_NAMES = new Set(['anonymous', 'other', 'reply']);

const RIGHT_CALL_METHODS = new Set([
  'hasRights', 'canSend', 'canSendFromPeer', 'hasAdminRight', 'hasBannedRight',
  'hasDefaultBannedRight', 'hasRightsFlag', 'hasBusinessBotRight', 'hasRightFlag', 'buildAdminRights',
  'chatAdminRights', 'chatBannedRights', 'createBusinessBotRights', 'canGrant',
  'getFlagValue', 'setRights', 'toggleRight', 'refreshRights'
]);

const isCall = (node) => node?.type === 'CallExpression' || node?.type === 'OptionalCallExpression';
const isMember = (node) => node?.type === 'MemberExpression' || node?.type === 'OptionalMemberExpression';
const isFunction = (node) => /Function|Method/.test(node?.type || '');

function getCalleeName(callee) {
  if(!callee) return null;
  if(callee.type === 'Identifier') return callee.name;
  if(isMember(callee) && !callee.computed && callee.property?.type === 'Identifier') {
    return callee.property.name;
  }
  return null;
}

function getStringValue(node) {
  if(!node) return null;
  if(node.type === 'StringLiteral') return node.value;
  if(node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return null;
}

function getPropKey(node) {
  if(!node || (node.type !== 'ObjectProperty' && node.type !== 'Property')) return null;
  if(!node.computed && node.key?.type === 'Identifier') return node.key.name;
  return getStringValue(node.key);
}

function hasRightsAncestorContext(ancestors) {
  for(let i = ancestors.length - 1; i >= 0; --i) {
    const node = ancestors[i];
    if(isFunction(node)) break;
    if(isCall(node)) {
      const name = getCalleeName(node.callee);
      if(name && RIGHT_CALL_METHODS.has(name)) return true;
    }
    if((node.type === 'ObjectProperty' || node.type === 'Property') && !node.computed) {
      const k = getPropKey(node);
      if(k === 'flags' || k === 'visibleFlags' || k === 'chatRightsActions' || k === 'rights') return true;
    }
    if(node.type === 'VariableDeclarator' && node.id?.type === 'Identifier') {
      if(/Right|Rights|Permissions/i.test(node.id.name)) return true;
    }
  }
  return false;
}

/** AST visitor reporting Telegram right names used as strings or map keys in UI code. */
export function createRightNameVisitor(report) {
  return (node, ancestors) => {
    const str = getStringValue(node);
    if(str !== null) {
      const parent = ancestors[ancestors.length - 1];
      if(parent?.type === 'ImportDeclaration' || parent?.type === 'ExportNamedDeclaration' || parent?.type === 'ExportAllDeclaration') {
        return;
      }
      if(SNAKE_TL_RIGHT_NAMES.has(str)) {
        report(node, `'${str}'`);
        return;
      }
      if(AMBIGUOUS_RIGHT_NAMES.has(str) && hasRightsAncestorContext(ancestors)) {
        report(node, `'${str}'`);
      }
      return;
    }

    if(node.type === 'ObjectProperty' || node.type === 'Property') {
      if(node.computed) return;
      const key = node.key?.type === 'Identifier' ? node.key.name : null;
      if(!key) return;
      if(SNAKE_TL_RIGHT_NAMES.has(key)) {
        report(node.key, `${key}:`);
      } else if(AMBIGUOUS_RIGHT_NAMES.has(key) && hasRightsAncestorContext(ancestors)) {
        report(node.key, `${key}:`);
      }
    }
  };
}

const TEMPLATE_RIGHT_RE = new RegExp(`['"\`](${[...SNAKE_TL_RIGHT_NAMES].join('|')})['"\`]`, 'g');

export function templateRightNames(line) {
  const out = [];
  TEMPLATE_RIGHT_RE.lastIndex = 0;
  let match;
  while((match = TEMPLATE_RIGHT_RE.exec(line)) !== null) {
    out.push(match[1]);
  }
  return out;
}
