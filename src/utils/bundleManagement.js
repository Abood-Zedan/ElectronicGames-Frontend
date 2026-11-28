import { ApiError } from '../api/ApiError.js';

const integer = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647;
const positive = value => integer(value) && Number(value) > 0;
export function bundleDraft(bundle) {
  return { name: bundle?.name ?? '', description: bundle?.description ?? '', price: bundle ? String(bundle.price) : '',
    categoryId: bundle ? String(bundle.categoryId) : '', isActive: false, showOnHome: bundle?.showOnHome ?? false,
    displayOrder: String(bundle?.displayOrder ?? 0), expiryDate: bundle?.expiryDate?.slice(0, 19) ?? '', replaceComponents: !bundle,
    items: bundle ? bundle.components.map(item => ({ productId: String(item.productId), quantity: String(item.quantity) })) : [{ productId: '', quantity: '1' }, { productId: '', quantity: '1' }] };
}
export function sameBundleItems(items, components) {
  return Array.isArray(items) && items.length === components.length && items.every(item => components.some(component => component.productId === Number(item.productId) && component.quantity === Number(item.quantity)));
}
const cents = value => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole + fraction.padEnd(2, '0')); };
export async function validateBundleImage(file) {
  if (!file) return null;
  if (file.size < 12 || file.size > 5 * 1024 * 1024) return 'Images must contain at least 12 bytes and be at most 5 MiB.';
  const extension = file.name.split('.').pop().toLowerCase(), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[extension];
  if (!mime || file.type.toLowerCase() !== mime) return 'Use PNG, JPEG or WebP with matching file type.';
  try {
    const blob = file.slice(0, 12), buffer = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsArrayBuffer(blob);
    });
    const bytes = new Uint8Array(buffer), starts = signature => signature.every((byte, i) => bytes[i] === byte);
    const valid = bytes.length === 12 && (extension === 'png' ? starts([137,80,78,71,13,10,26,10]) : extension === 'webp' ? starts([82,73,70,70]) && [87,69,66,80].every((byte, i) => bytes[i + 8] === byte) : starts([255,216,255]));
    return valid ? null : 'The selected file is not a valid PNG, JPEG or WebP image.';
  } catch { return 'The selected image could not be read.'; }
}
export async function validateBundleDraft(values, { existing, image, subImages = [], products, categories, removeImage = false } = {}) {
  const errors = {};
  if (!values.name?.trim() || values.name.trim().length > 200) errors.name = 'Name is required (maximum 200 characters).';
  if (typeof values.description !== 'string' || values.description.trim().length > 4000) errors.description = 'Description must contain at most 4000 characters.';
  if (!/^\d+(?:\.\d{1,2})?$/.test(values.price)) errors.price = 'Enter a positive price with at most two decimal places.';
  else { const value = cents(values.price); if (value <= 0n || value > 999999999999999999n) errors.price = 'Price must be greater than zero and no more than 9999999999999999.99.'; }
  if (!positive(values.categoryId)) errors.categoryId = 'Select a valid category.';
  if ((!existing || Number(values.categoryId) !== existing.categoryId) && categories && !categories.some(category => category.id === Number(values.categoryId))) errors.categoryId = 'Select a category from the loaded Admin catalog.';
  if (!integer(values.displayOrder)) errors.displayOrder = 'Display order must be a whole number from 0 to 2147483647.';
  if (typeof values.showOnHome !== 'boolean' || !existing && typeof values.isActive !== 'boolean') errors.status = 'Select valid visibility options.';
  if (values.expiryDate && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(values.expiryDate) || !Number.isFinite(Date.parse(values.expiryDate + 'Z')) || values.expiryDate.slice(0, 4) === '0000')) errors.expiryDate = 'Enter a valid UTC expiry date.';
  if (values.expiryDate && !errors.expiryDate && new Date(values.expiryDate + 'Z').toISOString().slice(0, values.expiryDate.length) !== values.expiryDate) errors.expiryDate = 'Enter a valid UTC expiry date.';
  if (!existing || values.replaceComponents && !sameBundleItems(values.items, existing.components)) {
    if (!Array.isArray(values.items) || values.items.length < 2 || values.items.some(item => !positive(item.productId) || !positive(item.quantity)) || new Set(values.items.map(item => Number(item.productId))).size !== values.items.length) errors.items = 'Select at least two distinct products with positive whole-number quantities.';
    else if (!products || values.items.some(item => !products.some(product => product.id === Number(item.productId)))) errors.items = 'Load product choices and replace deleted or missing products before saving components.';
  }
  if (removeImage && image) errors.image = 'Choose main image replacement or removal, not both.';
  const imageError = await validateBundleImage(image); if (imageError) errors.image = imageError;
  for (const file of subImages) { const error = await validateBundleImage(file); if (error) { errors.subImages = error; break; } }
  return errors;
}
export async function buildBundleForm(values, options = {}) {
  const errors = await validateBundleDraft(values, options);
  if (Object.keys(errors).length) throw new ApiError('Please correct the highlighted bundle fields.', { kind: 'validation', code: 'INVALID_BUNDLE_FORM', details: errors });
  const { existing, image, subImages = [], removeImage = false } = options, initial = bundleDraft(existing), form = new FormData();
  for (const field of ['name', 'description', 'price', 'categoryId', 'showOnHome', 'displayOrder']) {
    const sameNumber = field === 'price' ? cents(values.price) === cents(initial.price) : ['categoryId', 'displayOrder'].includes(field) && Number(values[field]) === Number(initial[field]);
    if (existing && (values[field] === initial[field] || sameNumber)) continue;
    form.append(field[0].toUpperCase() + field.slice(1), String(['name','description'].includes(field) ? values[field].trim() : values[field]));
  }
  if (!existing) form.append('IsActive', String(values.isActive));
  if (values.expiryDate !== initial.expiryDate) {
    if (values.expiryDate) form.append('ExpiryDate', new Date(values.expiryDate + 'Z').toISOString());
    else if (existing?.expiryDate) form.append('ClearExpiryDate', 'true');
  }
  if (!existing || values.replaceComponents && !sameBundleItems(values.items, existing.components)) form.append('Items', JSON.stringify(values.items.map(item => ({ ProductId: Number(item.productId), Quantity: Number(item.quantity) }))));
  if (image) form.append('Image', image);
  if (removeImage) form.append('RemoveImage', 'true');
  for (const file of subImages) form.append('SubImages', file);
  if (existing && ![...form.keys()].length) throw new ApiError('No changes to save.', { kind: 'validation', code: 'NO_BUNDLE_CHANGES' });
  return form;
}
export function filterManagedBundles(bundles, { search = '', status = '', availability = '', category = '' }) {
  return bundles.filter(bundle => bundle.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && (!status || bundle.isActive === (status === 'active')) && (!availability || bundle.availability === availability) && (!category || bundle.categoryId === Number(category)));
}
export function bundleManagementError(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Close this dialog and successfully reload bundles before making another change. Do not resubmit automatically.';
  if (error?.status === 403) return 'You do not have permission to manage bundles.';
  return error?.message || 'The bundle request failed. Please try again.';
}
