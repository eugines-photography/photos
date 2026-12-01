import { viewerLocation } from './viewer-links.ts';

export type HomeSection = 'home' | 'albums' | 'footer' | `album-${string}` | `viewer-${string}`;
export type HomeRegion = { section: HomeSection; top: number; bottom: number };

export function visibleHomeSection(
  regions: HomeRegion[],
  height: number,
  atBottom: boolean,
  preferred?: string,
): HomeSection | null {
  if (height <= 0) return null;
  const footer = regions.find((region) => region.section === 'footer');
  if (atBottom && footer && footer.top < height && footer.bottom > 0) return 'footer';
  const middle = height / 2;
  const containing = regions.filter((region) => region.top <= middle && region.bottom > middle);
  const covers = containing.filter((region) => region.section.startsWith('album-'));
  // Two covers can share a row. Preserve an explicitly chosen cover in that row.
  return (
    covers.find((region) => region.section === preferred)?.section ??
    covers[0]?.section ??
    containing[0]?.section ??
    null
  );
}

export function homepageLocation(url: URL, section: HomeSection): URL {
  if (section.startsWith('viewer-')) return viewerLocation(url, section.slice('viewer-'.length));
  const next = new URL(url);
  for (const key of ['album', 'photo', 'tags', 'q', 'samples', 'viewer', 'slide', 'section'])
    next.searchParams.delete(key);
  if (section !== 'home')
    next.searchParams.set('section', section === 'footer' ? 'footer' : 'albums');
  next.hash = section;
  return next;
}

export function trackHomepageScroll(browser: Window, document: Document) {
  const elements = [...document.querySelectorAll<HTMLElement>('[data-home-section]')];
  let frame: number | undefined;
  let timer: number | undefined;
  let pending: HomeSection | null = null;
  function clear() {
    if (timer !== undefined) browser.clearTimeout(timer);
    timer = undefined;
    pending = null;
  }
  function current() {
    return visibleHomeSection(
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          section: element.dataset.homeSection as HomeSection,
          top: rect.top,
          bottom: rect.bottom,
        };
      }),
      browser.innerHeight,
      browser.scrollY + browser.innerHeight >= document.documentElement.scrollHeight - 2,
      new URL(browser.location.href).hash.slice(1),
    );
  }
  function measure() {
    frame = undefined;
    if (document.hidden) {
      clear();
      return;
    }
    const section = current();
    if (section === pending) return;
    clear();
    if (!section) return;
    pending = section;
    timer = browser.setTimeout(() => {
      timer = undefined;
      if (document.hidden || current() !== section) {
        clear();
        return;
      }
      const url = new URL(browser.location.href);
      if (
        ['album', 'photo', 'tags', 'q'].some((key) => url.searchParams.has(key)) ||
        url.hash === '#gallery'
      )
        return;
      const photoId = elements.find((element) => element.dataset.homeSection === section)?.dataset
        .viewerPhoto;
      const next =
        section.startsWith('viewer-') && photoId
          ? viewerLocation(url, section.slice('viewer-'.length), photoId)
          : homepageLocation(url, section);
      if (next.href !== url.href)
        browser.history.replaceState(
          browser.history.state,
          '',
          next.pathname + next.search + next.hash,
        );
    }, 600);
  }
  function schedule() {
    if (frame === undefined) frame = browser.requestAnimationFrame(measure);
  }
  browser.addEventListener('scroll', schedule, { passive: true });
  browser.addEventListener('resize', schedule);
  browser.addEventListener('popstate', schedule);
  browser.addEventListener('hashchange', schedule);
  document.addEventListener('visibilitychange', schedule);
  const resize = new ResizeObserver(schedule);
  elements.forEach((element) => resize.observe(element));
  schedule();
  return () => {
    clear();
    if (frame !== undefined) browser.cancelAnimationFrame(frame);
    resize.disconnect();
    browser.removeEventListener('scroll', schedule);
    browser.removeEventListener('resize', schedule);
    browser.removeEventListener('popstate', schedule);
    browser.removeEventListener('hashchange', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}
