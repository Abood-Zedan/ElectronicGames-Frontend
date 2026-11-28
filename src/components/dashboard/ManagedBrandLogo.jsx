import { useState } from 'react';
import { ImageOff } from 'lucide-react';

export default function ManagedBrandLogo({ brand, size = 56 }) {
  const [failedSource,setFailedSource] = useState(null);
  return brand.logoUrl && failedSource !== brand.logoUrl ? <img className="managed-brand-logo" src={brand.logoUrl} alt={`${brand.name} logo`} width={size} height={size} onError={() => setFailedSource(brand.logoUrl)} /> :
    <span className="managed-brand-logo managed-brand-logo-fallback" role="img" aria-label={`${brand.name}: logo unavailable`} style={{ width:size,height:size }}><ImageOff size={size * .4} aria-hidden="true" /></span>;
}
