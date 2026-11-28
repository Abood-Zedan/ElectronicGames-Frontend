import { adaptBundle } from './bundleAdapter.js';
import { array, boolean, invalidResponse, quantity, record, text } from './contract.js';
import { adaptPageTotal, orderDate } from './dashboardOverviewAdapter.js';

export function adaptAdminBundle(dto) {
  const bundle = adaptBundle(dto);
  const isActive = boolean(dto.isActive, 'effective bundle activation');
  if (!['Available', 'ComingSoon', 'Unavailable'].includes(dto.availability)) invalidResponse('bundle availability');
  if (bundle.available !== (dto.availability === 'Available') || isActive !== (dto.availability !== 'Unavailable') ||
    (dto.availability === 'Available' ? bundle.availableQuantity <= 0 : bundle.availableQuantity !== 0)) invalidResponse('bundle availability consistency');
  for (const value of [bundle.price, bundle.combinedPrice, bundle.savings]) {
    if (value != null && !Number.isSafeInteger(Math.round(value * 100))) invalidResponse('bundle currency precision');
  }
  const components = bundle.components.map(component => ({ ...component, isDeleted: boolean(component.isDeleted, 'deleted component') }));
  if (new Set(components.map(item => item.productId)).size !== components.length || new Set(bundle.subImages.map(image => image.id)).size !== bundle.subImages.length) invalidResponse('duplicate bundle component or image identifiers');
  return { id: bundle.id, name: bundle.name, description: bundle.description, image: bundle.image, hasMainImage: dto.imageUrl != null,
    subImages: bundle.subImages, price: bundle.price, combinedPrice: bundle.combinedPrice, savings: bundle.savings,
    categoryId: bundle.categoryId, categoryName: text(dto.categoryName, 'bundle category name'), isActive,
    availability: dto.availability, availableQuantity: bundle.availableQuantity,
    deactivationReason: dto.deactivationReason == null ? null : text(dto.deactivationReason, 'deactivation reason'),
    showOnHome: boolean(dto.showOnHome, 'homepage visibility'), displayOrder: quantity(dto.displayOrder, 'display order'),
    createdAt: orderDate(dto.createdAt).toISOString(), updatedAt: orderDate(dto.updatedAt).toISOString(),
    expiryDate: dto.expiryDate == null ? null : orderDate(dto.expiryDate).toISOString(), version: bundle.version, components };
}
export function adaptAdminBundlePage(dto) {
  record(dto, 'bundle page');
  const totalCount = adaptPageTotal(dto);
  if (dto.pageSize !== 20) invalidResponse('bundle management page size');
  const items = array(dto.items).map(adaptAdminBundle);
  if (items.length !== Math.min(20, Math.max(0, totalCount - (dto.page - 1) * 20))) invalidResponse('bundle page completeness');
  return { items, totalCount, page: dto.page, pageSize: dto.pageSize };
}
