import { test } from 'node:test';
import assert from 'node:assert/strict';
import { albumSlideIndex, albumViewerPhotos, attachAlbumDrag } from '../app/album-viewer.ts';
import { parsePhotos } from '../app/gallery.ts';

test('each viewer stays within its album, keeps highlights first, and omits disabled albums', () => {
  const photos = parsePhotos(
    ['a', 'b', 'c'].map((id) => ({ id, src: `photos/${id}.jpg`, tags: [], date: '2026-11-01' })),
  );
  const album = {
    id: 'first',
    title: 'First',
    photoIds: ['a', 'b'],
    coverPhotoId: 'a',
    highlightedPhotoIds: ['b'],
  };
  assert.deepEqual(
    albumViewerPhotos(photos, album).map((photo) => photo.id),
    ['b', 'a'],
  );
  assert.deepEqual(albumViewerPhotos(photos, { ...album, enabled: false }), []);
  const other = { ...album, id: 'second', photoIds: ['b', 'c'], highlightedPhotoIds: [] };
  assert.deepEqual(
    new Set(albumViewerPhotos(photos, other).map((photo) => photo.id)),
    new Set(['b', 'c']),
  );
});

test('slide selection follows viewport width and clamps overscroll and empty states', () => {
  assert.equal(albumSlideIndex(0, 400, 3), 0);
  assert.equal(albumSlideIndex(400, 400, 3), 1);
  assert.equal(albumSlideIndex(799, 400, 3), 2);
  assert.equal(albumSlideIndex(-60, 400, 3), 0);
  assert.equal(albumSlideIndex(1400, 400, 3), 2);
  assert.equal(albumSlideIndex(400, 0, 3), 0);
  assert.equal(albumSlideIndex(400, 400, 0), 0);
});

function dragFixture() {
  const rail = new EventTarget();
  const classes = new Set();
  const captures = new Set();
  rail.scrollLeft = 400;
  rail.classList = { add: (value) => classes.add(value), remove: (value) => classes.delete(value) };
  rail.setPointerCapture = (id) => captures.add(id);
  rail.hasPointerCapture = (id) => captures.has(id);
  rail.releasePointerCapture = (id) => captures.delete(id);
  let releases = 0;
  const cleanup = attachAlbumDrag(rail, () => releases++);
  const pointer = (type, extra = {}) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, {
      pointerType: 'mouse',
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: 300,
      ...extra,
    });
    rail.dispatchEvent(event);
    return event;
  };
  return { rail, classes, captures, pointer, cleanup, releases: () => releases };
}

test('mouse dragging moves the rail and releases capture before snapping', () => {
  const app = dragFixture();
  assert.equal(app.pointer('pointerdown').defaultPrevented, true);
  app.pointer('pointermove', { clientX: 100 });
  assert.equal(app.rail.scrollLeft, 600);
  assert.ok(app.classes.has('is-dragging'));
  app.pointer('pointerup');
  assert.equal(app.releases(), 1);
  assert.equal(app.captures.size, 0);
  assert.equal(app.classes.size, 0);
  app.cleanup();
  app.pointer('pointerdown');
  assert.equal(app.captures.size, 0);
});

test('touch keeps native scrolling and canceled mouse gestures clean up', () => {
  const app = dragFixture();
  assert.equal(app.pointer('pointerdown', { pointerType: 'touch' }).defaultPrevented, false);
  app.pointer('pointermove', { pointerType: 'touch', clientX: 100 });
  assert.equal(app.rail.scrollLeft, 400);
  assert.equal(app.captures.size, 0);
  app.pointer('pointerdown');
  app.pointer('pointercancel');
  assert.equal(app.releases(), 1);
  assert.equal(app.captures.size, 0);
  app.cleanup();
});
