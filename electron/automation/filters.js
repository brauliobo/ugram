const {MAX_SEEN_KEYS} = require('./ruleNormalizer');

function extractUrlsFromText(text) {
  if(typeof text !== 'string' || !text.trim()) {
    return [];
  }
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi) || [];
  return matches.map((m) => m.replace(/[),.!?;:]+$/, ''));
}

function extractHostname(urlString) {
  if(typeof urlString !== 'string' || !urlString.trim()) {
    return '';
  }
  try {
    return new URL(urlString.trim()).hostname.toLowerCase();
  } catch(_error) {
    return '';
  }
}

function renderAutomationTemplate(template, event = {}) {
  const raw = typeof template === 'string' ? template : '';
  const values = {
    url:    typeof event?.url === 'string' ? event.url.trim() : '',
    text:   typeof event?.text === 'string' ? event.text.trim() : '',
    title:  typeof event?.title === 'string' ? event.title.trim() : '',
    author: typeof event?.author === 'string' ? event.author.trim() : '',
    source: typeof event?.source === 'string' ? event.source.trim() : ''
  };

  const rendered = raw.replace(/\{\{\s*(url|text|title|author|source)\s*\}\}/gi, (_match, key) => {
    return values[key.toLowerCase()] || '';
  });

  return rendered
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function matchesTrigger(rule, event) {
  if(!rule?.trigger || !event?.type) {
    return false;
  }

  if(rule.trigger.type !== event.type) {
    return false;
  }

  if(event.type === 'x.like' && event.fromLikesPage && !rule.trigger.scanLikesPage) {
    return false;
  }

  if(event.type === 'telegram.incoming') {
    const sourcePeerId = rule.trigger.sourcePeerId;
    if(sourcePeerId !== null && sourcePeerId !== undefined && sourcePeerId !== '') {
      if(String(event.peerId) !== String(sourcePeerId)) {
        return false;
      }
    }

    const mediaFilter = rule.trigger.mediaFilter || 'any';
    if(mediaFilter === 'media' && !event.hasMedia) {
      return false;
    }
    if(mediaFilter === 'video' && event.mediaType !== 'video') {
      return false;
    }
    if(mediaFilter === 'photo' && event.mediaType !== 'photo') {
      return false;
    }
    if(mediaFilter === 'document' && event.mediaType !== 'document') {
      return false;
    }
    if(mediaFilter === 'link') {
      const hasLink = Boolean(event.url) || extractUrlsFromText(event.text).length > 0;
      if(!hasLink) {
        return false;
      }
    }
  }

  if(event.type === 'whatsapp.incoming' && rule.trigger.sourceAuthor) {
    const needle = rule.trigger.sourceAuthor.toLowerCase();
    const author = String(event.author || '').toLowerCase();
    if(!author.includes(needle)) {
      return false;
    }
  }

  return true;
}

function matchesAutomationFilters(rule, event = {}) {
  const filters = rule?.filters || {};
  const urls = [];
  if(typeof event.url === 'string' && event.url.trim()) {
    urls.push(event.url.trim());
  }
  for(const extracted of extractUrlsFromText(event.text)) {
    if(!urls.includes(extracted)) {
      urls.push(extracted);
    }
  }

  if(filters.onlyWithLinks && urls.length === 0) {
    return {matched: false, reason: 'No link in event'};
  }

  if(filters.onlyWithMedia && !event.hasMedia) {
    return {matched: false, reason: 'No media in event'};
  }

  if(Array.isArray(filters.domains) && filters.domains.length > 0) {
    const hosts = urls.map(extractHostname).filter(Boolean);
    const matchesDomain = hosts.some((host) => filters.domains.some((rawDomain) => {
      const domain = rawDomain.toLowerCase().replace(/^\.+/, '');
      return host === domain || host.endsWith(`.${domain}`);
    }));
    if(!matchesDomain) {
      return {matched: false, reason: 'Domain did not match filter'};
    }
  }

  const haystack = [event.text, event.title, event.url, event.author]
    .filter((part) => typeof part === 'string' && part.trim())
    .join('\n')
    .toLowerCase();

  if(Array.isArray(filters.keywordIncludes) && filters.keywordIncludes.length > 0) {
    const includesMatch = filters.keywordIncludes.some((kw) => haystack.includes(kw.toLowerCase()));
    if(!includesMatch) {
      return {matched: false, reason: 'Missing required keyword'};
    }
  }

  if(Array.isArray(filters.keywordExcludes) && filters.keywordExcludes.length > 0) {
    const excluded = filters.keywordExcludes.find((kw) => haystack.includes(kw.toLowerCase()));
    if(excluded) {
      return {matched: false, reason: `Excluded keyword matched: ${excluded}`};
    }
  }

  return {matched: true, reason: null};
}

function buildSeenKey(ruleId, event = {}) {
  const raw = (typeof event.itemKey === 'string' && event.itemKey.trim()) ||
    (typeof event.url === 'string' && event.url.trim()) ||
    (event.peerId !== undefined && event.mid !== undefined ? `${event.peerId}:${event.mid}` : '') ||
    (typeof event.text === 'string' && event.text.trim().slice(0, 180));
  if(!raw) {
    return '';
  }
  return `${ruleId}::${raw}`;
}

function pruneSeenKeys(seenKeys, maxEntries = MAX_SEEN_KEYS) {
  const entries = Object.entries(seenKeys || {});
  if(entries.length <= maxEntries) {
    return seenKeys;
  }
  entries.sort((a, b) => (Number(a[1]) || 0) - (Number(b[1]) || 0));
  const keep = entries.slice(entries.length - maxEntries);
  const next = {};
  for(const [k, v] of keep) {
    next[k] = v;
  }
  return next;
}

function buildSyntheticTestEvent(rule, nowFn = () => Date.now()) {
  const type = rule?.trigger?.type || 'x.like';
  const ts = nowFn();
  if(type === 'x.like' || type === 'x.bookmark') {
    return {
      type,
      itemKey:   `https://x.com/ugram_demo/status/${ts}`,
      url:       `https://x.com/ugram_demo/status/${ts}`,
      text:      'Sample X post with video clip',
      title:     '',
      author:    '@ugram_demo',
      hasMedia:  true,
      source:    'x',
      timestamp: ts
    };
  }
  if(type === 'reddit.upvote' || type === 'reddit.save') {
    return {
      type,
      itemKey:   `https://www.reddit.com/r/programming/comments/demo_${ts}/sample_post/`,
      url:       `https://www.reddit.com/r/programming/comments/demo_${ts}/sample_post/`,
      text:      '',
      title:     'Sample Reddit Post',
      author:    'u/ugram_demo',
      hasMedia:  true,
      source:    'reddit',
      timestamp: ts
    };
  }
  if(type === 'whatsapp.incoming') {
    return {
      type,
      itemKey:   `wa:demo_${ts}`,
      url:       'https://example.com/shared',
      text:      'Sample WhatsApp message https://example.com/shared',
      title:     '',
      author:    rule?.trigger?.sourceAuthor || 'Demo Contact',
      hasMedia:  false,
      source:    'whatsapp',
      timestamp: ts
    };
  }
  if(type === 'telegram.incoming') {
    return {
      type,
      itemKey:   `tg:${rule?.trigger?.sourcePeerId ?? 1001}:${ts}`,
      peerId:    rule?.trigger?.sourcePeerId ?? 1001,
      mid:       1001,
      mids:      [1001],
      text:      'Sample Telegram message https://example.com/tg',
      url:       'https://example.com/tg',
      title:     rule?.trigger?.sourcePeerTitle || 'Demo Chat',
      author:    rule?.trigger?.sourcePeerTitle || 'Demo Chat',
      hasMedia:  true,
      mediaType: rule?.trigger?.mediaFilter && rule.trigger.mediaFilter !== 'any' && rule.trigger.mediaFilter !== 'media' && rule.trigger.mediaFilter !== 'link'
        ? rule.trigger.mediaFilter
        : 'video',
      source:    'telegram',
      timestamp: ts
    };
  }
  return {
    type,
    itemKey:   `https://x.com/ugram_demo/status/${ts}`,
    url:       `https://x.com/ugram_demo/status/${ts}`,
    text:      'Sample link from Ugram Automation test',
    title:     'Sample Item',
    author:    '@ugram_demo',
    hasMedia:  false,
    source:    type === 'clipboard.url' ? 'clipboard' : 'bridge',
    timestamp: ts
  };
}

module.exports = {
  buildSeenKey,
  buildSyntheticTestEvent,
  extractUrlsFromText,
  matchesAutomationFilters,
  matchesTrigger,
  pruneSeenKeys,
  renderAutomationTemplate
};
