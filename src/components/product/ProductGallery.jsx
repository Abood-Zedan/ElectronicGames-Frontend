import { useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductImage from './ProductImage';
import ProductBadges from './ProductBadges';
import { resolveAssetUrl } from '../../utils/assets.js';
import '../../styles/product-gallery.css';

const previewCount = 6;

function GalleryImage({ source, name, thumbnail = false }) {
  const [state, setState] = useState(source ? 'loading' : 'missing');
  return <div className={`product-gallery-media${state === 'loading' ? ' is-loading' : ''}`}
    onLoadCapture={() => setState('loaded')} onErrorCapture={() => setState('failed')}>
    <ProductImage product={{ image: source, name }} eager={!thumbnail} compact={thumbnail} decorative={thumbnail}
      width={thumbnail ? 80 : 600} height={thumbnail ? 80 : 600} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    {state === 'loading' && <span className="product-gallery-loading" role={thumbnail ? undefined : 'status'}
      aria-label={thumbnail ? undefined : 'Loading product image'} aria-hidden={thumbnail || undefined}>
      {thumbnail ? '' : 'Loading image…'}
    </span>}
  </div>;
}

function Gallery({ product, images }) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const gesture = useRef(null);
  const thumbnailsId = useId();
  const multiple = images.length > 1;
  function select(index) {
    const next = (index + images.length) % images.length;
    setSelected(next);
    if (next >= previewCount) setExpanded(true);
  }
  function keyDown(event) {
    if (!multiple || event.target !== event.currentTarget) return;
    const next = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: images.length - 1 }[event.key];
    if (next !== undefined) { event.preventDefault(); select(next); }
  }
  function pointerDown(event) {
    if (!multiple || (event.pointerType === 'mouse' && event.button !== 0) || event.target.closest('button')) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function pointerUp(event) {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3) select(selected + (dx < 0 ? 1 : -1));
  }
  return <section className="product-gallery" aria-label={`${product.name} image gallery`}>
    <div className="details-image product-gallery-stage" role="group" aria-label="Product image viewer"
      tabIndex={multiple ? 0 : undefined} onKeyDown={keyDown}
      onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={() => { gesture.current = null; }}>
      <GalleryImage key={images[selected] || 'missing'} source={images[selected]} name={product.name} />
      <ProductBadges product={product} />
      {multiple && <>
        <button type="button" className="product-gallery-arrow is-previous" aria-label="Previous product image" onClick={() => select(selected - 1)}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <button type="button" className="product-gallery-arrow is-next" aria-label="Next product image" onClick={() => select(selected + 1)}>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </>}
    </div>
    {multiple && <>
      <p className="sr-only" aria-live="polite" aria-atomic="true">Image {selected + 1} of {images.length}</p>
      <div className="product-gallery-thumbnails" id={thumbnailsId} role="group" aria-label="Choose a product image">
        {(expanded ? images : images.slice(0, previewCount)).map((source, index) => <button type="button" key={source}
          className={`product-gallery-thumbnail${selected === index ? ' is-selected' : ''}`}
          aria-label={`Show ${index === 0 ? 'main image' : 'image ' + (index + 1)} of ${product.name}`} aria-pressed={selected === index}
          onClick={() => select(index)}>
          <GalleryImage source={source} name={product.name} thumbnail />
        </button>)}
      </div>
      {images.length > previewCount && <button type="button" className="text-button product-gallery-more" aria-expanded={expanded} aria-controls={thumbnailsId}
        onClick={() => { if (expanded && selected >= previewCount) setSelected(0); setExpanded(!expanded); }}>
        {expanded ? 'View fewer images' : `View more (${images.length - previewCount})`}
      </button>}
    </>}
  </section>;
}

export default function ProductGallery({ product }) {
  const images = [...new Set([product.image, ...(product.subImages || [])].map(source => resolveAssetUrl(source)).filter(Boolean))];
  return <Gallery key={JSON.stringify([product.id, images])} product={product} images={images} />;
}
