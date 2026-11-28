import { ApiError } from '../api/ApiError.js';

export function validateTrendingPosition(value, maximum = 1000000) {
  return /^\d+$/.test(String(value)) && Number(value) >= 1 && Number(value) <= Math.min(maximum, 1000000);
}
export function trendingOfferNeedsReload(error) {
  return Boolean(error?.outcomeUnknown || ['TRENDING_OFFER_ORDERING_CONFLICT', 'TRENDING_OFFER_EXISTS', 'TRENDING_OFFER_NOT_FOUND', 'PRODUCT_NOT_FOUND'].includes(error?.code));
}
export function trendingOfferErrorMessage(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Do not repeat it. Close this dialog and reload offers to verify the saved state.';
  if (trendingOfferNeedsReload(error)) return `${error.message || 'The offer collection changed.'} Close this dialog and reload offers before making further changes.`;
  if (error?.status === 401) return 'Your session has expired. Sign in again.';
  if (error?.status === 403) return 'You do not have permission to manage Trending Offers.';
  if (error?.kind === 'timeout') return 'Loading Trending Offers timed out. Please retry.';
  return error?.message && error.message !== '...' ? error.message : 'The Trending Offers request could not be completed.';
}
export function trendingFormError(details) {
  return new ApiError('Please correct the highlighted fields.', { kind: 'validation', code: 'INVALID_TRENDING_OFFER_FORM', details });
}
