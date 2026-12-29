export const NAMESPACE_COMMENTS = {
  account: 'Account, session, security and profile lifecycle',
  auth: 'Authorization, login and signup lifecycle',
  bots: 'Bot ownership, recommendations and mini-app surfaces',
  channels: 'Channel, community and forum administration',
  contacts: 'Contacts, privacy, presence and suggestions',
  dialogs: 'Dialog folders, pins, drafts and unread state',
  document: 'Document and media metadata operations',
  ephemeral: 'Ephemeral and welcome-message lifecycle',
  fragment: 'Collectible username and identity resolution',
  help: 'Service support, deep links and app configuration',
  langpack: 'Language catalog and localization selection',
  messages: 'Messaging, search, media and forum operations',
  payments: 'Invoices, gifts, Stars and monetization',
  phone: 'Private and group call transport and controls',
  photos: 'Profile and chat photo operations',
  polls: 'Poll creation, answers and statistics',
  premium: 'Premium entitlement and promotional state',
  stickers: 'Sticker, emoji and reaction catalogs',
  stories: 'Story publishing, privacy, viewers and albums',
  updates: 'Server update synchronization',
  upload: 'File and media upload transport',
  users: 'User profile and saved-content operations'
};

export function namespaceComment(value) {
  return NAMESPACE_COMMENTS[value] || (value === '(root)' ? 'Root-level protocol operation' : `${value} API operations`);
}

export function markdown(registry) {
  const lines = [
    '# Ugram API registry',
    '',
    `Schema layer **${registry.schema.layer}** · ${registry.summary.schema_methods} methods · ${registry.summary.call_occurrences} production call occurrences`,
    '',
    `Used **${registry.summary.used}** · unused **${registry.summary.unused}** · excluded **${registry.summary.excluded}** · indirect **${registry.summary.indirect}** · dynamic **${registry.summary.dynamic}** · transport **${registry.summary.transport}** · reference gaps **${registry.summary.reference_gaps}**`,
    '',
    '| Method | Layer | Status | Tags | Ugram calls | References |',
    '| --- | ---: | --- | --- | ---: | --- |'
  ];
  for(const record of registry.methods) {
    lines.push(`| \`${record.method}\` | ${record.layer ?? '—'} | ${record.status} | ${record.tags.join(', ')} | ${record.call_count} | ${record.reference_tags.join(', ') || '—'} |`);
  }
  lines.push('', '## Check diagnostics', '');
  const checks = registry.checks;
  lines.push(`- Unknown methods: ${checks.unknown_methods.length}`);
  lines.push(`- Unknown exclusions: ${checks.unknown_exclusions.length}`);
  lines.push(`- UI raw invokeApi calls: ${checks.ui_raw_invoke_api.length}`);
  lines.push(`- Unresolved non-forwarding dynamic calls: ${checks.unresolved_dynamic.length}`);
  return `${lines.join('\n')}\n`;
}

export function contextsMarkdown(registry) {
  const lines = [
    '# Ugram API contexts',
    '',
    `Schema layer **${registry.schema.layer}** · ${Object.keys(registry.context_breakdown).length} owning contexts`,
    '',
    'Each row is an owning class/module derived from production callsites. Methods retain the `used`, `unused`, `excluded`, `indirect`, `dynamic`, `transport`, and `reference-gap` tags in the JSON registry.',
    '',
    '| Context | Kind | Calls | Methods |',
    '| --- | --- | ---: | --- |'
  ];
  for(const context of Object.values(registry.context_breakdown)) {
    lines.push(`| \`${context.file} :: ${context.class}\` | ${context.kind} | ${context.call_count} | ${context.methods.map(method => `\`${method}\``).join(', ')} |`);
  }
  lines.push('', '## Namespace comments', '', '| Namespace | Comment |', '| --- | --- |');
  const namespaces = [...new Set(registry.methods.map(record => record.namespace))].sort();
  for(const value of namespaces) lines.push(`| \`${value}\` | ${namespaceComment(value)} |`);
  return `${lines.join('\n')}\n`;
}

export function buildDiff(registry, baseline) {
  const previous = new Map((baseline?.methods || []).map(record => [record.method, record]));
  const current = new Map(registry.methods.map(record => [record.method, record]));
  const added = [...current.keys()].filter(method => !previous.has(method)).sort();
  const removed = [...previous.keys()].filter(method => !current.has(method)).sort();
  const statusChanged = [];
  const tagChanged = [];
  for(const method of [...current.keys()].filter(value => previous.has(value)).sort()) {
    const next = current.get(method);
    const old = previous.get(method);
    if(next.status !== old.status) statusChanged.push({method, from: old.status, to: next.status});
    if(JSON.stringify(next.tags) !== JSON.stringify(old.tags)) tagChanged.push({method, from: old.tags || [], to: next.tags || []});
  }
  return {
    from_layer: baseline?.schema?.layer ?? null,
    to_layer: registry.schema.layer,
    from_input_hash: baseline?.input_hash || null,
    to_input_hash: registry.input_hash,
    added,
    removed,
    status_changed: statusChanged,
    tag_changed: tagChanged
  };
}
