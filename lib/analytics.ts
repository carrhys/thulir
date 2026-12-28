/** Invitation tokens and plant ids are secrets in the path, so analytics only sees the kind of page. */
export function hideSecrets(url: string): string {
  const { origin, pathname } = new URL(url);
  return origin + pathname.replace(/^\/s\/.+/, '/s/[token]').replace(/^\/p\/.+/, '/p/[id]');
}
