import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewerHref, viewerLocation } from '../app/viewer-links.ts';
import { defaultGalleryState, writeGalleryUrl } from '../app/gallery-url.ts';
import { labelGalleryPageview } from '../app/analytics.ts';

const albums = [
  { id: 'panoramas', enabled: true },
  { id: 'hidden', enabled: false },
];

test('viewer links support root and project hosting and retain campaign parameters', () => {
  assert.equal(viewerHref('/', 'panoramas'), '/?viewer=panoramas#viewer-panoramas');
  assert.equal(viewerHref('/photos/', 'panoramas'), '/photos/?viewer=panoramas#viewer-panoramas');
  const source = new URL(
    'https://example.com/photos/?album=urban&photo=one&tags=city&q=night&samples=0&utm_source=friend#gallery',
  );
  const next = viewerLocation(source, 'panoramas');
  assert.equal(
    next.href,
    'https://example.com/photos/?utm_source=friend&viewer=panoramas#viewer-panoramas',
  );
  assert.equal(source.searchParams.get('album'), 'urban');
});

test('viewer navigation is normalized and removed when returning to the gallery or albums', () => {
  const initial = new URL('https://example.com/photos/');
  const state = defaultGalleryState();
  const viewer = writeGalleryUrl(initial, state, [], albums, 'viewer-panoramas');
  assert.equal(viewer.searchParams.get('viewer'), 'panoramas');
  assert.equal(viewer.hash, '#viewer-panoramas');
  assert.equal(writeGalleryUrl(viewer, state, [], albums).href, viewer.href);
  for (const section of ['gallery', 'albums', 'album-panoramas']) {
    assert.equal(
      writeGalleryUrl(viewer, state, [], albums, section).searchParams.has('viewer'),
      false,
    );
  }
  for (const id of ['missing', 'hidden']) {
    const invalid = new URL(`https://example.com/photos/?viewer=${id}#viewer-${id}`);
    assert.equal(writeGalleryUrl(invalid, state, [], albums).searchParams.has('viewer'), false);
  }
});

test('viewer visits and viewer photo events have distinct analytics paths', () => {
  const visit = labelGalleryPageview(
    'event',
    { url: '/photos/?viewer=panoramas#viewer-panoramas' },
    '/photos/',
  );
  assert.deepEqual(visit, { url: '/photos/viewer/panoramas/', title: 'Slideshow panoramas' });
  const photo = labelGalleryPageview(
    'event',
    { url: '/photos/?viewer=heritage&photo=one' },
    '/photos/',
  );
  assert.deepEqual(photo, {
    url: '/photos/viewer/heritage/photo/one/',
    title: 'Photo one · Slideshow heritage',
  });
  const event = {
    ...photo,
    name: 'slideshow_photo',
    data: { viewer_id: 'heritage', photo_id: 'one' },
  };
  assert.equal(labelGalleryPageview('event', event, '/photos/'), event);
});
