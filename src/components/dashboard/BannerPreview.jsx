import { useEffect, useRef, useState } from 'react';
import { resolveAssetUrl } from '../../utils/assets.js';
import { safeBannerLink } from '../../utils/bannerManagement.js';

export function BannerImage({ source, file, label }) {
  const image = useRef(null), [loadedSource, setLoadedSource] = useState(null), [failedSource, setFailedSource] = useState(null);
  const sourceKey = file || source, safeSource = resolveAssetUrl(source);
  useEffect(() => {
    if (!file || !window.URL.createObjectURL) return;
    const url = window.URL.createObjectURL(file); image.current.src = url;
    return () => window.URL.revokeObjectURL(url);
  }, [file]);
  const missing = !file && !safeSource, failed = failedSource === sourceKey;
  return <div className="banner-image">
    {!missing && !failed && <img ref={image} src={file ? undefined : safeSource} alt={label} onLoad={() => setLoadedSource(sourceKey)} onError={() => setFailedSource(sourceKey)} />}
    {(missing || failed) ? <span role="img" aria-label={`${label}: image unavailable`}>Image unavailable</span> : loadedSource !== sourceKey && <span role="status" className="banner-image-loading" aria-label={`Loading ${label}`}>Loading image…</span>}
  </div>;
}

export default function BannerPreview({ banner, image, mobileImage, removeMobileImage = false, draft = false }) {
  const mobileSource = removeMobileImage ? banner.image : banner.mobileImage || banner.image;
  return <section className="banner-previews" aria-label={draft ? 'Unsaved draft previews' : 'Saved banner previews'}>
    <h3>{draft ? 'Unsaved draft previews' : 'Saved banner previews'}</h3>
    <p>Layout preview of editable overlays. The storefront retains its existing slider design.</p>
    {['Desktop','Mobile'].map(size => <figure key={size} className={`banner-preview ${size.toLowerCase()}`} data-content-position={banner.contentPosition.toLowerCase()}>
      <figcaption>{size}{size === 'Mobile' && !mobileImage && (removeMobileImage || !banner.mobileImage) ? ' — uses desktop image' : ''}</figcaption>
      <div className="banner-preview-scene">
        <BannerImage key={size === 'Mobile' ? mobileImage || (!removeMobileImage && banner.mobileImage) || image || banner.image : image || banner.image} source={size === 'Desktop' ? banner.image : mobileSource} file={size === 'Desktop' ? image : mobileImage || (!removeMobileImage && banner.mobileImage ? null : image)} label={`${size} banner`} />
        <div className="banner-preview-copy">{banner.title && <h4>{banner.title}</h4>}{banner.subtitle && <p>{banner.subtitle}</p>}{banner.buttonText && banner.buttonLink && safeBannerLink(banner.buttonLink) && <span className="banner-preview-cta">{banner.buttonText}</span>}</div>
      </div>
    </figure>)}
  </section>;
}
