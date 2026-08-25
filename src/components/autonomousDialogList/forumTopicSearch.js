export function normalizeForumTopicSearchQuery(query) {
  return query.trim();
}

export function getForumTopicDialogsOptions(options, query) {
  return Object.assign(options, {query: query || undefined});
}
