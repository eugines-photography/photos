export type UmamiConfig = { websiteId: string; scriptUrl: string };
export type UmamiPayload = Record<string, unknown>;
export type AnalyticsData = Record<string, string | number | boolean>;
export type UmamiTracker = {
  track: (payload: (defaults: UmamiPayload) => UmamiPayload) => unknown;
};

let eventReporter: (name: string, data: AnalyticsData) => void = () => {};
export function configureAnalyticsEvents(reporter: typeof eventReporter) {
  eventReporter = reporter;
}
export function trackAnalyticsEvent(name: string, data: AnalyticsData) {
  eventReporter(name, data);
}

export function createAnalyticsEventQueue(
  getTracker: () => UmamiTracker | undefined,
  getContext: (data: AnalyticsData) => UmamiPayload,
) {
  const pending: UmamiPayload[] = [];
  function flush() {
    const tracker = getTracker();
    if (!tracker) return;
    for (const event of pending.splice(0)) {
      try {
        void Promise.resolve(tracker.track((defaults) => ({ ...defaults, ...event }))).catch(
          () => {},
        );
      } catch {
        /* Analytics must not interrupt the viewer. */
      }
    }
  }
  return {
    record(name: string, data: AnalyticsData) {
      // Bound memory if the tracker is blocked; retain each event's original photo context.
      if (pending.length === 50) pending.shift();
      pending.push({
        ...getContext(data),
        name,
        data: { ...data },
        timestamp: Math.floor(Date.now() / 1000),
      });
      flush();
    },
    flush,
    clear() {
      pending.length = 0;
    },
  };
}

// Reporting paths only: the browser continues using GitHub Pages-compatible query URLs.
export function labelGalleryPageview(
  type: string,
  payload: UmamiPayload,
  base: string,
): UmamiPayload {
  if (type !== 'event' || payload.name || typeof payload.url !== 'string') return payload;
  let url: URL;
  try {
    url = new URL(payload.url, 'https://gallery.invalid');
  } catch {
    return payload;
  }
  const prefix = base.replace(/\/$/, '') + '/';
  if (url.pathname !== prefix && url.pathname !== prefix + 'index.html') return payload;
  const album = url.searchParams.get('album');
  const viewer = url.searchParams.get('viewer');
  const photo =
    url.searchParams.get('photo') ?? (viewer && !album ? url.searchParams.get('slide') : null);
  const section = url.searchParams.get('section');
  if (!album && !photo && !viewer && (section === 'albums' || section === 'footer')) {
    url.searchParams.delete('section');
    return {
      ...payload,
      url: prefix + 'section/' + section + '/' + url.search,
      title: section === 'albums' ? 'Explore albums' : 'Homepage footer',
    };
  }
  if (!album && !photo && !viewer) return payload;
  let path = prefix;
  if (viewer && !album) path += 'viewer/' + encodeURIComponent(viewer) + '/';
  else if (album) path += 'album/' + encodeURIComponent(album) + '/';
  if (photo) path += 'photo/' + encodeURIComponent(photo) + '/';
  const context = viewer && !album ? `Slideshow ${viewer}` : album ? `Album ${album}` : '';
  const title = photo ? `Photo ${photo}${context ? ' · ' + context : ''}` : context;
  url.searchParams.delete('album');
  url.searchParams.delete('photo');
  url.searchParams.delete('slide');
  url.searchParams.delete('viewer');
  url.searchParams.delete('section');
  return { ...payload, url: path + url.search, title };
}

export function parseUmamiConfig(input: unknown): UmamiConfig | null {
  if (input === undefined) return null;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('content/site.json umami must be an object.');
  const row = input as Record<string, unknown>;
  if (typeof row.websiteId !== 'string')
    throw new Error('Umami websiteId must be a string; leave it empty to disable analytics.');
  const websiteId = row.websiteId.trim();
  if (!websiteId) return null;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(websiteId))
    throw new Error('Umami websiteId must be the website UUID from your tracking code.');
  if (typeof row.scriptUrl !== 'string')
    throw new Error('Umami scriptUrl must be the HTTPS script URL from your tracking code.');
  let url: URL;
  try {
    url = new URL(row.scriptUrl);
  } catch {
    throw new Error('Umami scriptUrl must be a valid HTTPS URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Umami scriptUrl must use HTTPS without credentials.');
  return { websiteId, scriptUrl: url.href };
}

// Loaded once per document, independently of React renders and Strict Mode.
export function installUmami(
  config: UmamiConfig | null,
  document: Pick<Document, 'getElementById' | 'createElement' | 'head'>,
  hostname: string,
  production: boolean,
) {
  const local =
    /^(?:localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/i.test(hostname) ||
    hostname.toLowerCase().endsWith('.localhost');
  if (!production || local || !config || document.getElementById('umami-analytics')) return;
  const script = document.createElement('script');
  script.id = 'umami-analytics';
  script.async = true;
  script.src = config.scriptUrl;
  script.setAttribute('data-website-id', config.websiteId);
  // Keep album/photo/tag query parameters, but ignore scroll anchors.
  script.setAttribute('data-exclude-hash', 'true');
  script.setAttribute('data-before-send', 'stillframeUmamiBeforeSend');
  document.head.appendChild(script);
  return script;
}
