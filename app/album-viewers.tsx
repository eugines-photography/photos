import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Album } from './albums';
import type { Photo } from './gallery';
import imageAssets from '../content/generated/images.json';
import type { ImageAsset } from './image-sources';
import OptimizedImage from './optimized-image';
import PanoramaCover from './panorama-cover';
import AlbumPhotoStrip from './album-photo-strip';
import { albumSlideIndex, albumViewerPhotos, attachAlbumDrag } from './album-viewer';
import { viewerHref, viewerLocation, viewerPhotoIndex } from './viewer-links';
import { trackAnalyticsEvent } from './analytics';

const imageDimensions = imageAssets as Record<string, ImageAsset>;

function AlbumViewer({
  album,
  photos,
  nextAlbum,
  onOpenAlbum,
  onOpenViewer,
}: {
  album: Album;
  photos: Photo[];
  nextAlbum?: Album;
  onOpenAlbum: (id: string) => void;
  onOpenViewer: (id: string) => void;
}) {
  const items = useMemo(() => albumViewerPhotos(photos, album), [photos, album]);
  const section = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const [index, setIndex] = useState(0);
  const [nearby, setNearby] = useState(false);
  const [inView, setInView] = useState(false);
  const lastTrackedPhoto = useRef<string | null>(null);
  const headingId = `viewer-heading-${album.id}`;
  const railId = `viewer-photos-${album.id}`;

  useEffect(() => {
    const element = section.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting && entry.intersectionRatio >= 0.6);
      },
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) {
      lastTrackedPhoto.current = null;
      return;
    }
    const photo = items[index];
    if (!photo) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      clearTimeout(timer);
      if (document.hidden || lastTrackedPhoto.current === photo.id) return;
      // Ignore slides passed during a quick swipe and viewers merely prefetched below the fold.
      timer = setTimeout(() => {
        const url = new URL(window.location.href);
        if (['album', 'photo', 'tags', 'q'].some((key) => url.searchParams.has(key))) return;
        if (url.searchParams.get('viewer') === album.id) writePhotoLocation(index);
        lastTrackedPhoto.current = photo.id;
        trackAnalyticsEvent('slideshow_photo', {
          viewer_id: album.id,
          photo_id: photo.id,
          position: index + 1,
        });
      }, 600);
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [inView, index, items, album.id]);

  function writePhotoLocation(target: number) {
    const photo = items[target];
    if (!photo) return;
    const before = new URL(window.location.href);
    const next = viewerLocation(before, album.id, photo.id);
    if (next.href !== before.href)
      window.history.replaceState(
        window.history.state,
        '',
        next.pathname + next.search + next.hash,
      );
  }

  function goTo(target: number, animate = true) {
    const element = rail.current;
    if (!element) return;
    const clamped = Math.max(0, Math.min(items.length - 1, target));
    writePhotoLocation(clamped);
    element.scrollTo({
      left: clamped * element.clientWidth,
      behavior:
        !animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
    });
  }

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    if (!('IntersectionObserver' in window)) {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setNearby(entry.isIntersecting);
      },
      { rootMargin: '250px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    let frame = 0;
    function restore() {
      const target = viewerPhotoIndex(new URL(window.location.href), album.id, items);
      if (target === null) return;
      current.current = target;
      setIndex(target);
      element!.scrollTo({ left: target * element!.clientWidth, behavior: 'instant' });
    }
    restore();
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        current.current = albumSlideIndex(element.scrollLeft, element.clientWidth, items.length);
        setIndex(current.current);
      });
    };
    const resize = new ResizeObserver(() => {
      element.scrollTo({ left: current.current * element.clientWidth, behavior: 'instant' });
    });
    resize.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    const detachDrag = attachAlbumDrag(element, () => {
      goTo(albumSlideIndex(element.scrollLeft, element.clientWidth, items.length));
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('popstate', restore);
      window.removeEventListener('hashchange', restore);
      resize.disconnect();
      element.removeEventListener('scroll', update);
      detachDrag();
    };
  }, [items, album.id]);

  if (!items.length) return null;

  return (
    <section
      className="album-viewer"
      id={`viewer-${album.id}`}
      data-home-section={`viewer-${album.id}`}
      data-viewer-photo={items[index]?.id}
      ref={section}
      aria-labelledby={headingId}
    >
      <div
        className="album-viewer-rail"
        id={railId}
        ref={rail}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label={`${album.title} photographs. Swipe or use left and right arrow keys.`}
        onKeyDown={(event) => {
          if (
            event.target !== event.currentTarget ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
          )
            return;
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          goTo(
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? items.length - 1
                : index + (event.key === 'ArrowLeft' ? -1 : 1),
          );
        }}
        onDragStart={(event) => event.preventDefault()}
      >
        {items.map((photo, position) => (
          <div
            className={
              'album-viewer-slide' +
              (imageDimensions[photo.src]?.height > imageDimensions[photo.src]?.width
                ? ' is-portrait'
                : '')
            }
            key={photo.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} of ${items.length}`}
            aria-hidden={position !== index}
          >
            {nearby &&
              Math.abs(position - index) <= 1 &&
              (album.id === 'panoramas' ? (
                <PanoramaCover
                  src={photo.src}
                  alt={photo.title || `${album.title} photograph ${position + 1}`}
                  fullScreen
                  previewOnly={position !== index || !inView}
                  panStart={photo.panStart}
                  autoPan={position === index}
                />
              ) : (
                <OptimizedImage
                  src={photo.src}
                  alt={photo.title || `${album.title} photograph ${position + 1}`}
                  sizes="100vw"
                />
              ))}
          </div>
        ))}
      </div>
      <header className="album-viewer-heading">
        <div>
          <p className="album-viewer-eyebrow">Explore the album</p>
          <h2 id={headingId}>
            <a
              className="viewer-permalink"
              href={viewerHref(import.meta.env.BASE_URL, album.id, items[index]?.id)}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                onOpenViewer(album.id);
              }}
            >
              {album.title}
            </a>
          </h2>
        </div>
        <a
          href={`${import.meta.env.BASE_URL}?album=${encodeURIComponent(album.id)}#gallery`}
          onClick={(event) => {
            if (
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            onOpenAlbum(album.id);
          }}
        >
          View album
        </a>
      </header>
      {items.length > 1 && (
        <>
          <button
            type="button"
            className="album-viewer-prev"
            aria-label={`Previous photo in ${album.title}`}
            aria-controls={railId}
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="album-viewer-next"
            aria-label={`Next photo in ${album.title}`}
            aria-controls={railId}
            disabled={index === items.length - 1}
            onClick={() => goTo(index + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </>
      )}
      <div className="album-viewer-bottom">
        <div className="album-viewer-caption">
          <div>
            {items[index]?.title && <p>{items[index].title}</p>}
            <span aria-live="polite" aria-atomic="true">
              {index + 1} / {items.length}
            </span>
            {items.length > 1 && (
              <span className="album-viewer-hint">Swipe or scroll sideways</span>
            )}
          </div>
          {nextAlbum && (
            <a
              href={viewerHref(import.meta.env.BASE_URL, nextAlbum.id)}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                onOpenViewer(nextAlbum.id);
              }}
            >
              Next album: {nextAlbum.title} <ChevronDown size={16} aria-hidden="true" />
            </a>
          )}
        </div>
        {items.length > 1 && (
          <AlbumPhotoStrip
            photos={items}
            index={index}
            albumTitle={album.title}
            railId={railId}
            nearby={nearby}
            onSelect={(target) => goTo(target, false)}
          />
        )}
      </div>
    </section>
  );
}

export default function AlbumViewers({
  albums,
  photos,
  onOpenAlbum,
  onOpenViewer,
}: {
  albums: Album[];
  photos: Photo[];
  onOpenAlbum: (id: string) => void;
  onOpenViewer: (id: string) => void;
}) {
  const enabled = albums.filter((album) => album.enabled !== false);
  return (
    <div className="album-viewers">
      {enabled.map((album, index) => (
        <AlbumViewer
          key={album.id}
          album={album}
          photos={photos}
          nextAlbum={enabled[index + 1]}
          onOpenAlbum={onOpenAlbum}
          onOpenViewer={onOpenViewer}
        />
      ))}
    </div>
  );
}
