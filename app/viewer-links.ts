export function viewerHref(base: string, albumId: string): string {
  return `${base}?viewer=${encodeURIComponent(albumId)}#viewer-${albumId}`;
}

export function viewerLocation(url: URL, albumId: string): URL {
  const next = new URL(url);
  for (const key of ['album', 'photo', 'tags', 'q', 'samples']) next.searchParams.delete(key);
  next.searchParams.set('viewer', albumId);
  next.hash = `viewer-${albumId}`;
  return next;
}
