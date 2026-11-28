import { useState } from 'react';
import BundleImage from './BundleImage.jsx';
import ProductImage from './ProductImage.jsx';
import { resolveAssetUrl } from '../../utils/assets.js';

function Gallery({ bundle, images }) {
  const [selected, setSelected] = useState(0);
  return <div className="bundle-gallery" role="group" aria-label={`${bundle.name} image gallery`}>
    <BundleImage bundle={{ ...bundle, image: images[selected] || null }} />
    {images.length > 1 && <div className="bundle-gallery-thumbnails" role="group" aria-label="Choose a bundle image">
      {images.map((image, index) => <button type="button" key={image}
        className={`bundle-gallery-thumbnail${selected === index ? ' is-active' : ''}`}
        aria-label={`Show bundle image ${index + 1} of ${bundle.name}`} aria-pressed={selected === index}
        onClick={() => setSelected(index)}>
        <ProductImage product={{ image, name: bundle.name }} compact decorative width={64} height={64} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </button>)}
    </div>}
  </div>;
}

export default function BundleGallery({ bundle }) {
  const images = [...new Set([bundle.image, ...(bundle.subImages || []).map(image => image.imageUrl)]
    .map(image => resolveAssetUrl(image)).filter(Boolean))];
  return <Gallery key={JSON.stringify([bundle.id, images])} bundle={bundle} images={images} />;
}
