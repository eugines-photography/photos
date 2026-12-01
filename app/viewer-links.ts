export function viewerHref(base: string, albumId: string, photoId?: string): string {
  const query = new URLSearchParams({ viewer: albumId });
  if (photoId) query.set('slide', photoId);
  return `${base}?${query}#viewer-${albumId}`;
}

// A slideshow selection is separate from ?photo=, which opens the gallery modal.
export function viewerLocation(url: URL, albumId: string, photoId?: string): URL {
  const next = new URL(url);
  if (next.searchParams.get('viewer') !== albumId) next.searchParams.delete('slide');
  for (const key of ['album', 'photo', 'tags', 'q', 'samples', 'section'])
    next.searchParams.delete(key);
  next.searchParams.set('viewer', albumId);
  if (photoId) next.searchParams.set('slide', photoId);
  next.hash = `viewer-${albumId}`;
  return next;
}

export function viewerPhotoIndex(
  url: URL,
  albumId: string,
  photos: { id: string }[],
): number | null {
  const viewer = url.hash.startsWith('#viewer-')
    ? url.hash.slice('#viewer-'.length)
    : url.searchParams.get('viewer');
  if (
    viewer !== albumId ||
    ['album', 'photo', 'tags', 'q'].some((key) => url.searchParams.has(key))
  )
    return null;
  return Math.max(
    0,
    photos.findIndex((photo) => photo.id === url.searchParams.get('slide')),
  );
}
