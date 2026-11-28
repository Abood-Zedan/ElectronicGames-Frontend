import { ApiError } from '../api/ApiError.js';

export const bannerPositions = ['Left', 'Center', 'Right'];
export function bannerDraft(banner) {
  return { title: banner?.title ?? '', subtitle: banner?.subtitle ?? '', buttonText: banner?.buttonText ?? '', buttonLink: banner?.buttonLink ?? '', contentPosition: banner?.contentPosition ?? 'Left', displayOrder: String(banner?.displayOrder ?? 0), isActive: banner?.isActive ?? true };
}
// The server's external-host allowlist is not exposed. Preflight URL safety here;
// the backend remains authoritative for configured HTTPS hosts.
export function safeBannerLink(value) {
  const link = value.trim(); if (!link) return true;
  let decoded = link;
  const unsafe = text => text.includes('\\') || Array.from(text).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) >= 127 && character.charCodeAt(0) <= 159);
  try {
    for (let i = 0; i < 3; i++) { if (unsafe(decoded)) return false; decoded = decodeURIComponent(decoded); }
    if (unsafe(decoded)) return false;
    if (link.startsWith('/')) return decoded.startsWith('/') && !decoded.startsWith('//');
    const url = new URL(link); return /^https:\/\//i.test(link) && url.protocol === 'https:' && !url.username && !url.password && !url.port;
  } catch { return false; }
}
export async function validateBannerImage(file) {
  if (!file) return null;
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) return 'Use a non-empty image up to 5 MiB.';
  const ext = file.name.split('.').pop().toLowerCase(), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[ext];
  if (!mime || file.type.toLowerCase() !== mime) return 'Use PNG, JPG/JPEG or WebP with a matching file type.';
  try {
    const blob = file.slice(0, 12), buffer = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsArrayBuffer(blob); });
    const bytes = new Uint8Array(buffer), starts = signature => signature.every((value, index) => bytes[index] === value);
    const valid = ext === 'png' ? starts([137,80,78,71,13,10,26,10]) : ext === 'webp' ? bytes.length === 12 && starts([82,73,70,70]) && [87,69,66,80].every((value, index) => bytes[index + 8] === value) : starts([255,216,255]);
    return valid ? null : 'The file content does not match its image format.';
  } catch { return 'The selected image could not be read.'; }
}
export async function buildBannerForm(values, { existing, image, mobileImage, removeMobileImage = false } = {}) {
  const errors = {}, initial = bannerDraft(existing), form = new FormData();
  for (const [field, limit] of [['title',150],['subtitle',500],['buttonText',80],['buttonLink',2048]]) {
    if (typeof values[field] !== 'string' || values[field].length > limit) errors[field] = `Use at most ${limit} characters.`;
  }
  if (typeof values.buttonLink === 'string' && (!existing || values.buttonLink !== initial.buttonLink) && !safeBannerLink(values.buttonLink)) errors.buttonLink = 'Use a local /path or safe HTTPS URL. External hosts must be approved by the backend.';
  if (!bannerPositions.includes(values.contentPosition)) errors.contentPosition = 'Select Left, Center or Right.';
  if (!/^\d+$/.test(values.displayOrder) || Number(values.displayOrder) > 1000000) errors.displayOrder = 'Use a whole number from 0 to 1000000.';
  if (typeof values.isActive !== 'boolean') errors.isActive = 'Select a valid active status.';
  if (!existing && !image) errors.image = 'A desktop image is required.';
  for (const [field, file] of [['image',image],['mobileImage',mobileImage]]) { const error = await validateBannerImage(file); if (error) errors[field] = error; }
  if (mobileImage && removeMobileImage) errors.mobileImage = 'Choose mobile replacement or removal, not both.';
  if (Object.keys(errors).length) throw new ApiError('Please correct the highlighted banner fields.', { kind: 'validation', code: 'INVALID_BANNER_FORM', details: errors });
  for (const field of ['title','subtitle','buttonText','buttonLink','contentPosition','displayOrder','isActive']) {
    if (existing && (values[field] === initial[field] || field === 'displayOrder' && Number(values[field]) === existing.displayOrder)) continue;
    const name = field[0].toUpperCase() + field.slice(1);
    if (existing && ['title','subtitle','buttonText','buttonLink'].includes(field) && !values[field].trim()) form.append('Clear' + name, 'true');
    else form.append(name, String(values[field]));
  }
  if (image) form.append('Image', image); if (mobileImage) form.append('MobileImage', mobileImage); if (removeMobileImage) form.append('RemoveMobileImage', 'true');
  if (existing && ![...form.keys()].length) throw new ApiError('No changes to save.', { kind: 'validation', code: 'NO_BANNER_CHANGES' });
  return form;
}
export function bannerErrorMessage(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Do not repeat it. Close this dialog and reload banners to verify the saved state.';
  if (error?.code === 'BANNER_SAVE_CONFLICT' || error?.code === 'BANNER_DELETE_CONFLICT') return 'The banner changed or could not be saved. Close this dialog and reload banners before trying again.';
  if (error?.status === 401) return 'Your session has expired. Sign in again.';
  if (error?.status === 403) return 'You do not have permission to manage banners.';
  return error?.message || 'The banner request could not be completed.';
}
export const bannerNeedsReload = error => Boolean(error?.outcomeUnknown || ['BANNER_SAVE_CONFLICT','BANNER_DELETE_CONFLICT'].includes(error?.code));
