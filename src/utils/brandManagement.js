import { ApiError } from '../api/ApiError.js';

export function brandDraft(brand) {
  return { name:brand?.name || '',isActive:brand?.isActive ?? true,categoryIds:[...(brand?.categoryIds || [])] };
}
export function sameCategoryIds(left,right) {
  return left.length === right.length && left.every(id => right.includes(id));
}
export async function validateBrandLogo(file) {
  if (!file) return null;
  if (file.size <= 0 || file.size > 2 * 1024 * 1024) return 'Logo must be non-empty and at most 2 MiB.';
  const extension = file.name.split('.').pop().toLowerCase();
  const mime = { png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp' }[extension];
  if (!mime || file.type.toLowerCase() !== mime) return 'Use PNG, JPEG, GIF or WebP with a matching file type. SVG logos are not supported.';
  try {
    const blob = file.slice(0,12);
    const buffer = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise((resolve,reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsArrayBuffer(blob);
    });
    const bytes = new Uint8Array(buffer), starts = signature => signature.every((value,index) => bytes[index] === value);
    const valid = extension === 'png' ? starts([137,80,78,71,13,10,26,10]) : ['jpg','jpeg'].includes(extension) ? starts([255,216,255]) : extension === 'gif'
      ? ['GIF87a','GIF89a'].includes(new TextDecoder().decode(bytes.slice(0,6))) : bytes.length === 12 && starts([82,73,70,70]) && [87,69,66,80].every((value,index) => bytes[index+8] === value);
    return valid ? null : 'The file content does not match its image format.';
  } catch { return 'The selected logo could not be read.'; }
}
export async function validateBrandDraft(values, { logo, existing } = {}) {
  const errors = {};
  if (typeof values.name !== 'string' || !values.name.trim() || values.name.length > 100) errors.name = 'Brand name is required and must contain at most 100 characters.';
  if (!existing && typeof values.isActive !== 'boolean') errors.isActive = 'Choose an activation status.';
  if (!Array.isArray(values.categoryIds) || values.categoryIds.some(id => !Number.isInteger(id) || id <= 0 || id > 2147483647) || new Set(values.categoryIds).size !== values.categoryIds.length) errors.categoryIds = 'Select valid, distinct category IDs.';
  const error = await validateBrandLogo(logo); if (error) errors.logo = error;
  return errors;
}
export async function buildBrandForm(values, { logo, existing } = {}) {
  const details = await validateBrandDraft(values,{ logo,existing });
  if (Object.keys(details).length) throw new ApiError('Please correct the highlighted fields.',{ kind:'validation',code:'INVALID_BRAND_FORM',details });
  const form = new FormData();
  if (!existing || (values.name !== existing.name && values.name.trim() !== existing.name.trim())) form.append('Name',values.name.trim());
  if (!existing) form.append('IsActive',String(values.isActive));
  if (!existing || !sameCategoryIds(values.categoryIds,existing.categoryIds)) {
    if (existing && !values.categoryIds.length) form.append('ClearCategories','true');
    else for (const id of values.categoryIds) form.append('CategoryIds',String(id));
  }
  if (logo) form.append('Logo',logo);
  if (existing && ![...form.keys()].length) throw new ApiError('No changes to save.',{ kind:'validation',code:'NO_BRAND_CHANGES' });
  return form;
}
export function filterManagedBrands(brands, { search='',status='',category='' }) {
  return brands.filter(brand => brand.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (!status || brand.isActive === (status === 'active')) && (!category || brand.categoryIds.includes(Number(category))));
}
export function brandErrorMessage(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Do not repeat it. Close the dialog and reload brands to check the saved state first.';
  if (error?.status === 401) return 'Your session has expired. Sign in again.';
  if (error?.status === 403) return 'You do not have permission to perform this operation.';
  if (error?.kind === 'timeout') return 'Loading brands timed out. Please retry.';
  return error?.message && error.message !== '...' ? error.message : 'The brand request could not be completed.';
}
