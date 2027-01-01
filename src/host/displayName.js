export function fullName(first, last) {
  return [first, last].filter(Boolean).join(' ').trim();
}

export function displayName({title, name, username, fallback}) {
  const label = typeof title === 'string' ? title.trim() : '';
  const handle = typeof username === 'string' ? username.trim() : '';
  return label || name || handle || fallback;
}
