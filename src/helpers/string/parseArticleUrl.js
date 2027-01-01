export default function parseArticleUrl(value) {
  const url = URL.parse(value);
  if(url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url;
}
