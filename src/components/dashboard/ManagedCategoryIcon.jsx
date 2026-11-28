import { useState } from 'react';
import CategoryIcon from '../product/CategoryIcon.jsx';

export default function ManagedCategoryIcon({ category, size = 48 }) {
  const [failedSource, setFailedSource] = useState(null);
  const source = category.iconUrl;
  return source && failedSource !== source ? <img className="managed-category-icon" src={source} alt={`${category.name} icon`} width={size} height={size} onError={() => setFailedSource(source)} /> :
    <span className="managed-category-icon category-icon-fallback" role="img" aria-label={`${category.name}: icon unavailable`} style={{ width:size,height:size }}><CategoryIcon category="Accessories" size={size * .7} /></span>;
}
