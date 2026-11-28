import { usePublicCatalog } from '../../context/PublicCatalogContext.js';
import { productBadges } from '../../utils/productBadges.js';
import '../../styles/product-badges.css';

export default function ProductBadges({ product, condition = false, inline = false }) {
  const catalog = usePublicCatalog();
  const { promotional, condition: conditionBadge } = productBadges(product, {
    trendingIds: new Set((catalog?.offers.data || []).map(offer => offer.id)),
  });
  const badges = condition ? (conditionBadge ? [conditionBadge] : []) : promotional;
  if (!badges.length) return null;
  return <span className={`product-badges${condition ? ' product-badges-condition' : inline ? ' product-badges-inline' : ' product-badges-overlay'}`} aria-label={condition ? 'Product condition' : 'Product promotions'}>
    {badges.map(badge => <span className={`product-badge product-badge--${badge.kind}`} key={badge.kind}>{badge.label}</span>)}
  </span>;
}
