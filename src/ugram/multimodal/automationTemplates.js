export const AUTOMATION_SCHEMA_VERSION = 1;

export const AUTOMATION_TRIGGER_TYPES = Object.freeze([
  Object.freeze({
    id: 'x.like',
    label: 'X Like',
    platform: 'x',
    description: 'Triggers when you like a post on X (and optionally when scanning /likes).',
    supportsScanLikesPage: true
  }),
  Object.freeze({
    id: 'x.bookmark',
    label: 'X Bookmark',
    platform: 'x',
    description: 'Triggers when you bookmark a post on X.'
  }),
  Object.freeze({
    id: 'reddit.upvote',
    label: 'Reddit Upvote',
    platform: 'reddit',
    description: 'Triggers when you upvote a post on Reddit.'
  }),
  Object.freeze({
    id: 'reddit.save',
    label: 'Reddit Save',
    platform: 'reddit',
    description: 'Triggers when you save a post on Reddit.'
  }),
  Object.freeze({
    id: 'whatsapp.incoming',
    label: 'WhatsApp Message',
    platform: 'whatsapp',
    description: 'Triggers on incoming WhatsApp Web messages (optional sender/keyword filters).'
  }),
  Object.freeze({
    id: 'telegram.incoming',
    label: 'Telegram Message',
    platform: 'telegram',
    description: 'Triggers on incoming Telegram messages from a selected chat, bot, or channel.',
    supportsSourcePeer: true,
    supportsMediaFilter: true
  }),
  Object.freeze({
    id: 'clipboard.url',
    label: 'Copied URL',
    platform: 'clipboard',
    description: 'Triggers when you copy a matching HTTP/HTTPS URL to your clipboard.'
  }),
  Object.freeze({
    id: 'manual.bridge',
    label: 'Manual Share Bridge',
    platform: 'bridge',
    description: 'Triggers manually from the Share Bridge drawer or context menu.'
  })
]);

export const AUTOMATION_ACTION_TYPES = Object.freeze([
  Object.freeze({
    id: 'telegram.waitReplyAndForward',
    label: 'Send to Bot → Forward Reply',
    description: 'Send the item to a Telegram bot, wait for its media/album reply, and auto-forward to selected chats/channels.'
  }),
  Object.freeze({
    id: 'telegram.send',
    label: 'Send Telegram Message',
    description: 'Send a formatted message directly to a Telegram chat, Saved Messages, channel, or bot.'
  }),
  Object.freeze({
    id: 'telegram.forward',
    label: 'Forward Telegram Message',
    description: 'Forward the triggering Telegram message (including albums) to selected chats/channels.'
  }),
  Object.freeze({
    id: 'bridge.share',
    label: 'Route via Share Bridge',
    description: 'Send the formatted content through Ugram Share Bridge to Telegram, X, WhatsApp, or Reddit.'
  }),
  Object.freeze({
    id: 'clipboard.copy',
    label: 'Copy to Clipboard',
    description: 'Copy formatted text or URL to the system clipboard.'
  }),
  Object.freeze({
    id: 'notify',
    label: 'Desktop Notification',
    description: 'Show a desktop notification when this automation runs.'
  })
]);

export const AUTOMATION_MEDIA_FILTERS = Object.freeze([
  Object.freeze({id: 'any', label: 'Any message'}),
  Object.freeze({id: 'media', label: 'Any media'}),
  Object.freeze({id: 'video', label: 'Videos only'}),
  Object.freeze({id: 'photo', label: 'Photos only'}),
  Object.freeze({id: 'document', label: 'Files / Documents'}),
  Object.freeze({id: 'link', label: 'Messages with links'})
]);

export const AUTOMATION_TEMPLATE_VARIABLES = Object.freeze([
  '{{url}}',
  '{{text}}',
  '{{title}}',
  '{{author}}',
  '{{source}}'
]);

export const AUTOMATION_STARTER_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'x-likes-bot-forward',
    name: 'X Likes → Telegram Bot → Forward Media to Channels',
    shortName: 'X Likes → Bot → Channels',
    description: 'When you like a post on X, send its link to a Telegram media downloader bot, wait for the media/album reply, and auto-forward to your channels.',
    badge: 'Popular',
    rule: Object.freeze({
      name: 'X Likes → Telegram Bot → Forward Media',
      description: 'Send liked X posts to a media bot and auto-forward the bot reply to target channels.',
      enabled: true,
      trigger: Object.freeze({
        type: 'x.like',
        scanLikesPage: false
      }),
      filters: Object.freeze({
        onlyWithLinks: false,
        onlyWithMedia: false,
        domains: Object.freeze(['x.com', 'twitter.com']),
        keywordIncludes: Object.freeze([]),
        keywordExcludes: Object.freeze([]),
        dedupe: true
      }),
      actions: Object.freeze([
        Object.freeze({
          type: 'telegram.waitReplyAndForward',
          botPeerId: null,
          botPeerTitle: '',
          template: '{{url}}',
          targetPeerIds: Object.freeze([]),
          targetPeers: Object.freeze([]),
          mediaOnly: true,
          dropAuthor: false,
          timeoutMs: 300000
        })
      ])
    })
  }),
  Object.freeze({
    id: 'x-bookmarks-telegram',
    name: 'X Bookmarks → Telegram Chat',
    shortName: 'X Bookmarks → Telegram',
    description: 'Automatically archive every bookmarked X post into Saved Messages or any Telegram chat.',
    badge: 'X',
    rule: Object.freeze({
      name: 'X Bookmarks → Telegram Chat',
      description: 'Send bookmarked X posts to a Telegram chat.',
      enabled: true,
      trigger: Object.freeze({
        type: 'x.bookmark'
      }),
      filters: Object.freeze({
        onlyWithLinks: false,
        onlyWithMedia: false,
        domains: Object.freeze(['x.com', 'twitter.com']),
        keywordIncludes: Object.freeze([]),
        keywordExcludes: Object.freeze([]),
        dedupe: true
      }),
      actions: Object.freeze([
        Object.freeze({
          type: 'telegram.send',
          peerId: null,
          peerTitle: '',
          template: '{{text}}\n{{url}}'
        })
      ])
    })
  }),
  Object.freeze({
    id: 'reddit-saves-telegram',
    name: 'Reddit Saves / Upvotes → Telegram Chat',
    shortName: 'Reddit Saves → Telegram',
    description: 'Send saved or upvoted Reddit posts directly to a Telegram chat or channel.',
    badge: 'Reddit',
    rule: Object.freeze({
      name: 'Reddit Saves → Telegram Chat',
      description: 'Forward saved Reddit posts to a Telegram chat.',
      enabled: true,
      trigger: Object.freeze({
        type: 'reddit.save'
      }),
      filters: Object.freeze({
        onlyWithLinks: false,
        onlyWithMedia: false,
        domains: Object.freeze([]),
        keywordIncludes: Object.freeze([]),
        keywordExcludes: Object.freeze([]),
        dedupe: true
      }),
      actions: Object.freeze([
        Object.freeze({
          type: 'telegram.send',
          peerId: null,
          peerTitle: '',
          template: '{{title}}\n{{url}}'
        })
      ])
    })
  }),
  Object.freeze({
    id: 'telegram-channel-relay',
    name: 'Telegram Chat / Bot → Auto-Forward to Channels',
    shortName: 'Telegram → Auto-Forward',
    description: 'Watch a Telegram chat, bot, or channel for incoming media and forward it automatically to one or more channels.',
    badge: 'Telegram',
    rule: Object.freeze({
      name: 'Telegram Media Relay',
      description: 'Automatically forward incoming Telegram media to target channels.',
      enabled: true,
      trigger: Object.freeze({
        type: 'telegram.incoming',
        sourcePeerId: null,
        sourcePeerTitle: '',
        mediaFilter: 'media'
      }),
      filters: Object.freeze({
        onlyWithLinks: false,
        onlyWithMedia: false,
        domains: Object.freeze([]),
        keywordIncludes: Object.freeze([]),
        keywordExcludes: Object.freeze([]),
        dedupe: true
      }),
      actions: Object.freeze([
        Object.freeze({
          type: 'telegram.forward',
          targetPeerIds: Object.freeze([]),
          targetPeers: Object.freeze([]),
          dropAuthor: false
        })
      ])
    })
  }),
  Object.freeze({
    id: 'clipboard-link-bot',
    name: 'Copied Link → Telegram Bot / Chat',
    shortName: 'Copied Link → Telegram',
    description: 'Automatically send copied URLs from your clipboard to a Telegram bot or Saved Messages.',
    badge: 'Clipboard',
    rule: Object.freeze({
      name: 'Copied Link → Telegram Chat',
      description: 'Send copied URLs to a Telegram bot or chat.',
      enabled: true,
      trigger: Object.freeze({
        type: 'clipboard.url'
      }),
      filters: Object.freeze({
        onlyWithLinks: true,
        onlyWithMedia: false,
        domains: Object.freeze([]),
        keywordIncludes: Object.freeze([]),
        keywordExcludes: Object.freeze([]),
        dedupe: true
      }),
      actions: Object.freeze([
        Object.freeze({
          type: 'telegram.send',
          peerId: null,
          peerTitle: '',
          template: '{{url}}'
        })
      ])
    })
  })
]);

export function createEmptyAutomationState() {
  return {
    version: AUTOMATION_SCHEMA_VERSION,
    masterEnabled: true,
    rules: [],
    pendingJobs: [],
    runs: [],
    seenCount: 0,
    hasTelegramWatchers: false
  };
}

export function getStarterTemplate(templateId) {
  return AUTOMATION_STARTER_TEMPLATES.find((tpl) => tpl.id === templateId) || null;
}

function cloneAction(action) {
  return {
    ...action,
    ...(Array.isArray(action?.targetPeerIds) ? {targetPeerIds: [...action.targetPeerIds]} : {}),
    ...(Array.isArray(action?.targetPeers) ? {targetPeers: action.targetPeers.map((p) => ({...p}))} : {})
  };
}

export function normalizeAutomationRule(input = {}) {
  const trigger = {
    type: input?.trigger?.type || 'x.like',
    sourcePeerId: input?.trigger?.sourcePeerId ?? null,
    sourcePeerTitle: input?.trigger?.sourcePeerTitle || '',
    sourceAuthor: input?.trigger?.sourceAuthor || '',
    mediaFilter: input?.trigger?.mediaFilter || 'any',
    scanLikesPage: Boolean(input?.trigger?.scanLikesPage)
  };

  const filters = {
    onlyWithLinks: Boolean(input?.filters?.onlyWithLinks),
    onlyWithMedia: Boolean(input?.filters?.onlyWithMedia),
    domains: Array.isArray(input?.filters?.domains) ? [...input.filters.domains] : [],
    keywordIncludes: Array.isArray(input?.filters?.keywordIncludes) ? [...input.filters.keywordIncludes] : [],
    keywordExcludes: Array.isArray(input?.filters?.keywordExcludes) ? [...input.filters.keywordExcludes] : [],
    dedupe: input?.filters?.dedupe !== false
  };

  const actions = Array.isArray(input?.actions) && input.actions.length
    ? input.actions.map(cloneAction)
    : [{type: 'telegram.send', peerId: null, peerTitle: '', template: '{{url}}'}];

  return {
    ...(input?.id ? {id: input.id} : {}),
    name: typeof input?.name === 'string' && input.name.trim() ? input.name.trim() : 'Untitled Automation',
    description: typeof input?.description === 'string' ? input.description.trim() : '',
    enabled: input?.enabled !== false,
    templateId: input?.templateId || null,
    trigger,
    filters,
    actions,
    stats: {
      triggered: Number(input?.stats?.triggered) || 0,
      succeeded: Number(input?.stats?.succeeded) || 0,
      skipped: Number(input?.stats?.skipped) || 0,
      failed: Number(input?.stats?.failed) || 0,
      lastRunAt: input?.stats?.lastRunAt ?? null
    }
  };
}

export function createRuleFromTemplate(templateId, overrides = {}) {
  const tpl = getStarterTemplate(templateId) || AUTOMATION_STARTER_TEMPLATES[0];
  return normalizeAutomationRule({
    ...tpl.rule,
    templateId: tpl.id,
    ...overrides,
    trigger: {
      ...tpl.rule.trigger,
      ...(overrides.trigger || {})
    },
    filters: {
      ...tpl.rule.filters,
      ...(overrides.filters || {})
    },
    actions: Array.isArray(overrides.actions) ? overrides.actions : tpl.rule.actions.map(cloneAction)
  });
}

export function createBlankAutomationRule(overrides = {}) {
  return normalizeAutomationRule({
    name: 'New Automation',
    description: '',
    enabled: true,
    trigger: {type: 'x.like', scanLikesPage: false},
    filters: {
      onlyWithLinks: false,
      onlyWithMedia: false,
      domains: [],
      keywordIncludes: [],
      keywordExcludes: [],
      dedupe: true
    },
    actions: [{type: 'telegram.send', peerId: null, peerTitle: '', template: '{{url}}'}],
    ...overrides
  });
}

export function validateAutomationRule(rule) {
  const errors = [];
  if(!rule || typeof rule !== 'object') {
    return {valid: false, errors: ['Rule is required']};
  }
  if(!rule.name || !String(rule.name).trim()) {
    errors.push('Rule name is required');
  }
  if(!rule.trigger?.type) {
    errors.push('Trigger type is required');
  }
  if(!Array.isArray(rule.actions) || rule.actions.length === 0) {
    errors.push('At least one action is required');
  } else {
    for(const action of rule.actions) {
      if(action.type === 'telegram.send' && (action.peerId === null || action.peerId === undefined || action.peerId === '')) {
        errors.push('Select a destination Telegram chat for Send Message');
      }
      if(action.type === 'telegram.waitReplyAndForward') {
        if(action.botPeerId === null || action.botPeerId === undefined || action.botPeerId === '') {
          errors.push('Select a Telegram bot to send links to');
        }
        if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
          errors.push('Select at least one destination chat or channel to forward bot replies to');
        }
      }
      if(action.type === 'telegram.forward') {
        if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
          errors.push('Select at least one destination chat or channel to forward messages to');
        }
      }
    }
  }

  return {valid: errors.length === 0, errors};
}
