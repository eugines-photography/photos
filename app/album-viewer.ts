import { photosForAlbum, prioritizeAlbumHighlights, type Album } from './albums.ts';
import { selectPhotos, type Photo } from './gallery.ts';

export function albumViewerPhotos(photos: Photo[], album: Album): Photo[] {
  if (album.enabled === false) return [];
  return prioritizeAlbumHighlights(
    selectPhotos(photosForAlbum(photos, album), {
      tags: [],
      query: '',
      sort: 'tag-variety',
      showSamples: true,
    }),
    album,
  );
}

export function albumSlideIndex(scrollLeft: number, width: number, count: number): number {
  if (width <= 0 || count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(scrollLeft / width)));
}

// Touch and trackpad gestures use the browser's native scrolling. Mouse dragging
// needs explicit pointer capture so it keeps working outside the image bounds.
export function attachAlbumDrag(rail: HTMLElement, onRelease: () => void) {
  let drag: { pointerId: number; x: number; left: number } | null = null;
  function down(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary) return;
    drag = { pointerId: event.pointerId, x: event.clientX, left: rail.scrollLeft };
    rail.classList.add('is-dragging');
    rail.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  function move(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    rail.scrollLeft = drag.left + drag.x - event.clientX;
  }
  function end(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointerId = drag.pointerId;
    drag = null;
    rail.classList.remove('is-dragging');
    if (rail.hasPointerCapture(pointerId)) rail.releasePointerCapture(pointerId);
    onRelease();
  }
  rail.addEventListener('pointerdown', down);
  rail.addEventListener('pointermove', move);
  rail.addEventListener('pointerup', end);
  rail.addEventListener('pointercancel', end);
  rail.addEventListener('lostpointercapture', end);
  return () => {
    rail.removeEventListener('pointerdown', down);
    rail.removeEventListener('pointermove', move);
    rail.removeEventListener('pointerup', end);
    rail.removeEventListener('pointercancel', end);
    rail.removeEventListener('lostpointercapture', end);
    rail.classList.remove('is-dragging');
    if (drag && rail.hasPointerCapture(drag.pointerId)) rail.releasePointerCapture(drag.pointerId);
  };
}
