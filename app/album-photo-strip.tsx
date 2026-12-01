import { useLayoutEffect, useRef } from 'react';
import type { Photo } from './gallery';
import OptimizedImage from './optimized-image';

export default function AlbumPhotoStrip({
  photos,
  index,
  albumTitle,
  railId,
  nearby,
  onSelect,
}: {
  photos: Photo[];
  index: number;
  albumTitle: string;
  railId: string;
  nearby: boolean;
  onSelect: (index: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = strip.current;
    const active = element?.children[index] as HTMLElement | undefined;
    if (!element || !active) return;
    // Scroll only the thumbnail strip, never the page or the full-size viewer.
    const center = () =>
      element.scrollTo({
        left: active.offsetLeft + active.offsetWidth / 2 - element.clientWidth / 2,
        behavior: 'instant',
      });
    center();
    const resize = new ResizeObserver(center);
    resize.observe(element);
    resize.observe(active);
    return () => resize.disconnect();
  }, [index]);

  return (
    <div
      className="album-photo-strip"
      ref={strip}
      role="group"
      aria-label={`Choose a photo in ${albumTitle}`}
    >
      {photos.map((photo, position) => (
        <button
          key={photo.id}
          type="button"
          className={'album-photo-thumb' + (position === index ? ' is-current' : '')}
          aria-label={`View photo ${position + 1} of ${photos.length}${photo.title ? `: ${photo.title}` : ''}`}
          aria-current={position === index ? 'true' : undefined}
          aria-controls={railId}
          tabIndex={position === index ? 0 : -1}
          title={photo.title || `Photo ${position + 1}`}
          onClick={() => onSelect(position)}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const target =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? photos.length - 1
                  : Math.max(
                      0,
                      Math.min(photos.length - 1, position + (event.key === 'ArrowLeft' ? -1 : 1)),
                    );
            (strip.current?.children[target] as HTMLElement | undefined)?.focus({
              preventScroll: true,
            });
            onSelect(target);
          }}
        >
          {nearby && <OptimizedImage src={photo.src} alt="" sizes="128px" thumbnail />}
        </button>
      ))}
    </div>
  );
}
