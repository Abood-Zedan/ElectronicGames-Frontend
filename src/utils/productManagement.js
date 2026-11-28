import { ApiError } from '../api/ApiError.js';

const positiveId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2147483647;
const decimal = value => /^\d+(?:\.\d{1,2})?$/.test(String(value));

export function productDraft(product) {
  return { name: product?.name ?? '', description: product?.detail ?? '', price: product ? String(product.originalPrice) : '',
    discount: product ? String(product.discountPercent) : '0', quantity: product ? String(product.stockQuantity) : '0',
    condition: product?.condition == null ? (product ? '' : '1') : String(product.condition),
    categoryId: '', brandId: product?.brandId == null ? '' : String(product.brandId) };
}

export async function imageError(file) {
  if (!file || file.size <= 0 || file.size > 5 * 1024 * 1024) return 'Images must be non-empty and at most 5 MiB each.';
  const extension = file.name.split('.').pop().toLowerCase();
  const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[extension];
  if (!mime || file.type.toLowerCase() !== mime) return 'Use PNG, JPEG or WebP images with a matching file type.';
  try {
    const blob = file.slice(0, 12);
    const buffer = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsArrayBuffer(blob);
    });
    const bytes = new Uint8Array(buffer);
    const starts = signature => signature.every((byte, index) => bytes[index] === byte);
    const valid = extension === 'png' ? starts([137, 80, 78, 71, 13, 10, 26, 10]) : ['jpg', 'jpeg'].includes(extension)
      ? starts([255, 216, 255]) : bytes.length === 12 && starts([82, 73, 70, 70]) && [87, 69, 66, 80].every((byte, index) => bytes[index + 8] === byte);
    return valid ? null : 'The file content is not a valid PNG, JPEG or WebP image.';
  } catch { return 'The selected image could not be read.'; }
}

export async function validateProductDraft(values, { existing, mainImage, subImages = [] } = {}) {
  const errors = {};
  if (!values.name?.trim()) errors.name = 'Product name is required.';
  if (!values.description?.trim()) errors.description = 'Description is required.';
  // The database stores decimal(18,2); keep decimal strings intact in multipart bodies.
  if (!decimal(values.price) || values.price.split('.')[0].replace(/^0+/, '').length > 16) errors.price = 'Enter a non-negative price with at most 16 integer digits and 2 decimal places.';
  if (!decimal(values.discount) || Number(values.discount) > 100) errors.discount = 'Discount must be between 0 and 100, with at most 2 decimal places.';
  if (!/^\d+$/.test(values.quantity) || Number(values.quantity) > 2147483647) errors.quantity = 'Quantity must be a whole number from 0 to 2147483647.';
  if ((!existing || values.condition !== '') && !['1', '2'].includes(values.condition)) errors.condition = 'Select New or Used.';
  if ((!existing || values.categoryId !== '') && !positiveId(values.categoryId)) errors.categoryId = 'Select a valid category.';
  if (values.brandId !== '' && !positiveId(values.brandId)) errors.brandId = 'Select a valid brand.';
  if (!existing && !mainImage) errors.mainImage = 'A main image is required.';
  if (mainImage) { const error = await imageError(mainImage); if (error) errors.mainImage = error; }
  for (const image of subImages) { const error = await imageError(image); if (error) { errors.subImages = error; break; } }
  return errors;
}

export async function buildProductForm(values, options = {}) {
  if (options.existing && options.subImages?.length) throw new ApiError('Use the dedicated additional-image upload action.', { kind: 'validation', code: 'SEPARATE_PRODUCT_IMAGE_UPLOAD' });
  const errors = await validateProductDraft(values, options);
  if (Object.keys(errors).length) throw new ApiError('Please correct the highlighted fields.', { kind: 'validation', code: 'INVALID_PRODUCT_FORM', details: errors });
  const { existing, mainImage, subImages = [] } = options;
  const initial = productDraft(existing);
  const form = new FormData();
  for (const key of ['name', 'description', 'price', 'discount', 'quantity', 'condition', 'categoryId']) {
    const sameNumber = ['price', 'discount', 'quantity', 'condition'].includes(key) && initial[key] !== '' && Number(values[key]) === Number(initial[key]);
    if (existing && (values[key] === initial[key] || sameNumber || (key === 'categoryId' && values[key] === ''))) continue;
    form.append(key[0].toUpperCase() + key.slice(1), values[key]);
  }
  if (!existing || values.brandId !== initial.brandId) {
    if (values.brandId) form.append('BrandId', values.brandId);
    else if (existing) form.append('ClearBrand', 'true');
  }
  if (mainImage) form.append('MainImage', mainImage);
  for (const image of subImages) form.append('SubImages', image);
  return form;
}

export async function buildProductSubImagesForm(images) {
  if (!Array.isArray(images) || !images.length) throw new ApiError('Select at least one additional image.', { kind: 'validation', code: 'INVALID_PRODUCT_IMAGES' });
  for (const file of images) {
    const error = await imageError(file);
    if (error) throw new ApiError(error, { kind: 'validation', code: 'INVALID_PRODUCT_IMAGES' });
  }
  const form = new FormData();
  for (const image of images) form.append('images', image);
  return form;
}

export function filterManagedProducts(products, { search = '', brand = '', stock = '' }) {
  const query = search.trim().toLocaleLowerCase();
  return products.filter(product => (!query || product.name.toLocaleLowerCase().includes(query)) &&
    (!brand || (brand === 'none' ? product.brandId === null : product.brandId === Number(brand))) &&
    (!stock || (stock === 'in' ? product.stockQuantity > 0 : product.stockQuantity === 0)));
}

export function productErrorMessage(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Do not repeat it. Close this dialog and reload the catalog to check the saved state first.';
  if (error?.status === 401) return 'Your session has expired. Sign in again.';
  if (error?.status === 403) return 'You do not have permission to perform this operation.';
  if (error?.kind === 'timeout') return 'The request timed out. Please try loading again.';
  return error?.message && error.message !== '...' ? error.message : 'The product request could not be completed.';
}
