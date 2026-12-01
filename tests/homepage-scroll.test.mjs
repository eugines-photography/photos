import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  homepageLocation,
  visibleHomeSection,
  trackHomepageScroll,
} from '../app/homepage-scroll.ts';
import { galleryScrollTarget } from '../app/gallery-scroll.ts';
import { defaultGalleryState, writeGalleryUrl } from '../app/gallery-url.ts';
import { labelGalleryPageview } from '../app/analytics.ts';

test('homepage tracking chooses the center section and preserves a chosen cover in a shared row', () => {
  const regions = [
    { section: 'home', top: -900, bottom: -100 },
    { section: 'albums', top: -100, bottom: 1200 },
    { section: 'album-left', top: 200, bottom: 600 },
    { section: 'album-right', top: 200, bottom: 600 },
    { section: 'viewer-left', top: 1200, bottom: 2000 },
  ];
  assert.equal(visibleHomeSection(regions, 800, false), 'album-left');
  assert.equal(visibleHomeSection(regions, 800, false, 'album-right'), 'album-right');
  assert.equal(visibleHomeSection([{ section: 'home', top: 0, bottom: 800 }], 800, false), 'home');
  assert.equal(
    visibleHomeSection([{ section: 'viewer-left', top: 0, bottom: 800 }], 800, false),
    'viewer-left',
  );
  assert.equal(visibleHomeSection([], 800, false), null);
});

test('the short footer becomes active at the bottom even if a viewer occupies the viewport center', () => {
  const regions = [
    { section: 'viewer-last', top: -100, bottom: 700 },
    { section: 'footer', top: 700, bottom: 800 },
  ];
  assert.equal(visibleHomeSection(regions, 800, false), 'viewer-last');
  assert.equal(visibleHomeSection(regions, 800, true), 'footer');
});

test('homepage URLs clear stale viewer context, retain campaign data, and restore each section', () => {
  const source = new URL(
    'https://example.com/photos/?viewer=urban&slide=two&utm_source=friend#viewer-urban',
  );
  for (const section of ['home', 'albums', 'album-urban', 'footer', 'viewer-urban']) {
    const url = homepageLocation(source, section);
    assert.equal(galleryScrollTarget(url), section);
    assert.equal(url.searchParams.get('utm_source'), 'friend');
    assert.equal(url.searchParams.has('viewer'), section === 'viewer-urban');
    assert.equal(url.searchParams.has('slide'), section === 'viewer-urban');
    assert.equal(url.searchParams.has('section'), section !== 'home' && section !== 'viewer-urban');
  }
  assert.equal(
    galleryScrollTarget(new URL('https://example.com/photos/?section=footer')),
    'footer',
  );
  const viewer = homepageLocation(
    new URL('https://example.com/photos/?section=albums#albums'),
    'viewer-urban',
  );
  assert.equal(viewer.searchParams.has('section'), false);
});

test('explicit gallery navigation clears homepage analytics context', () => {
  const url = new URL('https://example.com/photos/?section=footer#footer');
  const next = writeGalleryUrl(url, defaultGalleryState(), [], [], 'gallery');
  assert.equal(next.searchParams.has('section'), false);
  assert.equal(next.hash, '#gallery');
  const cover = writeGalleryUrl(url, defaultGalleryState(), [], [], 'album-urban');
  assert.equal(cover.searchParams.get('section'), 'albums');
});

test('homepage sections get distinct analytics paths', () => {
  for (const section of ['albums', 'footer']) {
    const result = labelGalleryPageview(
      'event',
      { url: `/photos/?section=${section}#${section}` },
      '/photos/',
    );
    assert.equal(result.url, `/photos/section/${section}/`);
  }
});

test('scroll tracking waits for a settled section, replaces history without scrolling, and cleans up', () => {
  const PreviousResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  try {
    const frames = new Map();
    const timers = new Map();
    let handle = 0;
    let active = 'home';
    const replacements = [];
    const browser = Object.assign(new EventTarget(), {
      innerHeight: 800,
      scrollY: 0,
      location: { href: 'https://example.com/photos/' },
      requestAnimationFrame(fn) {
        frames.set(++handle, fn);
        return handle;
      },
      cancelAnimationFrame(id) {
        frames.delete(id);
      },
      setTimeout(fn) {
        timers.set(++handle, fn);
        return handle;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    });
    browser.history = {
      state: { keep: true },
      replaceState(state, _, url) {
        replacements.push({ state, url });
        browser.location.href = new URL(url, browser.location.href).href;
      },
    };
    const document = Object.assign(new EventTarget(), {
      hidden: false,
      documentElement: { scrollHeight: 4000 },
      querySelectorAll() {
        return ['home', 'albums', 'viewer-urban', 'footer'].map((section) => ({
          dataset: {
            homeSection: section,
            viewerPhoto: section === 'viewer-urban' ? 'two' : undefined,
          },
          getBoundingClientRect() {
            return section === active ? { top: 0, bottom: 800 } : { top: 1600, bottom: 2400 };
          },
        }));
      },
    });
    const flush = (queue) => {
      const callbacks = [...queue.values()];
      queue.clear();
      callbacks.forEach((fn) => fn());
    };
    const dispose = trackHomepageScroll(browser, document);
    flush(frames);
    assert.equal(replacements.length, 0);
    active = 'albums';
    browser.dispatchEvent(new Event('scroll'));
    flush(frames);
    flush(timers);
    assert.deepEqual(replacements, [
      { state: { keep: true }, url: '/photos/?section=albums#albums' },
    ]);
    active = 'viewer-urban';
    browser.dispatchEvent(new Event('scroll'));
    flush(frames);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    flush(frames);
    flush(timers);
    assert.equal(replacements.length, 1);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    flush(frames);
    flush(timers);
    assert.equal(replacements.at(-1).url, '/photos/?viewer=urban&slide=two#viewer-urban');
    active = 'footer';
    browser.dispatchEvent(new Event('scroll'));
    flush(frames);
    dispose();
    flush(timers);
    assert.equal(replacements.length, 2);
  } finally {
    globalThis.ResizeObserver = PreviousResizeObserver;
  }
});
