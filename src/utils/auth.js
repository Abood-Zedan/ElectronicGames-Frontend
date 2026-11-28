import { ApiError } from '../api/ApiError.js';
import { composePhoneNumber } from './phone.js';
import { getDashboardPath } from '../config/dashboardNavigation.js';

export const SESSION_KEY = 'electronicgames.auth.v1';
export const canCustomerCheckout = user => Array.isArray(user?.roles) && user.roles.includes('Customer') && !user.roles.some(role => ['Admin', 'SuperAdmin'].includes(role));
const claim = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/';
const roleClaim = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

// Claims support presentation and routing only. The API verifies signatures and permissions.
export function readToken(token, now = Date.now()) {
  try {
    if (typeof token !== 'string' || token.split('.').length !== 3) throw new Error();
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0))));
    const id = claims[claim + 'nameidentifier'] || claims.sub;
    if (typeof id !== 'string' || !id || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now ||
        (claims.nbf != null && claims.nbf * 1000 > now)) throw new Error();
    const roles = claims[roleClaim] ?? claims.role ?? [];
    return { token, expiresAt: claims.exp * 1000, user: { id, name: claims[claim + 'name'] ?? claims.name ?? '',
      email: claims[claim + 'emailaddress'] ?? claims.email ?? null,
      phoneNumber: claims[claim + 'mobilephone'] ?? null,
      roles: (Array.isArray(roles) ? roles : [roles]).filter(role => typeof role === 'string') } };
  } catch {
    throw new ApiError('Your session is invalid or expired. Please sign in again.', { kind: 'auth', status: 401, code: 'INVALID_SESSION' });
  }
}

export function restoreSession(storage) {
  try { return readToken(storage.getItem(SESSION_KEY)); }
  catch { try { storage.removeItem(SESSION_KEY); } catch { /* Storage may be disabled. */ } return null; }
}

export function safeDestination(value, fallback = '/account') {
  return typeof value === 'string' && /^\/(?!\/)/.test(value) && !/[\\\s]/.test(value) && ![...value].some(char => char.charCodeAt(0) < 32) &&
    !/^\/(login|register|forgot-password)(?:[/?#]|$)/i.test(value) ? value : fallback;
}

export function loginDestination(user, returnTo) {
  const dashboard = getDashboardPath(user);
  const fallback = dashboard || '/';
  const destination = safeDestination(returnTo, fallback);
  try {
    const pathname = decodeURIComponent(new URL(destination, 'https://store.invalid').pathname);
    if (/^\/checkout(?:\/|$)/i.test(pathname) && !canCustomerCheckout(user)) return fallback;
    const administrative = pathname.match(/^\/(admin|superadmin)(?:\/|$)/i);
    if (administrative && !user?.roles?.includes(administrative[1].toLowerCase() === 'admin' ? 'Admin' : 'SuperAdmin')) return fallback;
  } catch { return fallback; }
  return destination;
}

export const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
// Match the permissive PhoneAttribute input shape; do not invent a country-specific prefix.
export const validPhone = value => /^\+?[\d\s().-]+$/.test(value) && /\d/.test(value);
export function passwordError(value) {
  return value.length < 6 || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value)
    ? 'Use at least 6 characters, including an uppercase letter, a lowercase letter and a number.' : '';
}

export function validateAuthForm(values, register = false) {
  const errors = {};
  if (register) {
    if (!values.fullName.trim()) errors.fullName = 'Enter your full name.';
    if (values.phonePrefix !== undefined) {
      try { composePhoneNumber(values.phonePrefix, values.phoneNumber); }
      catch (error) { errors.phoneNumber = error.message; }
    } else if (!validPhone(values.phoneNumber.trim())) errors.phoneNumber = 'Enter a valid phone number.';
    if (values.email.trim() && !validEmail(values.email.trim())) errors.email = 'Enter a valid email address.';
    if (passwordError(values.password)) errors.password = passwordError(values.password);
    if (!values.confirmPassword || values.confirmPassword !== values.password) errors.confirmPassword = 'Passwords must match.';
  } else {
    const identifier = values.identifier.trim();
    if (!identifier.includes('@') && values.phonePrefix !== undefined && !values.legacyPhone) {
      try { composePhoneNumber(values.phonePrefix, identifier); }
      catch (error) { errors.identifier = error.message; }
    } else if (!(identifier.includes('@') ? validEmail(identifier) : validPhone(identifier))) errors.identifier = 'Enter a valid phone number or email.';
    if (!values.password) errors.password = 'Enter your password.';
  }
  return errors;
}

export function authError(error, registration = false) {
  if (error.outcomeUnknown) return registration
    ? 'The request outcome could not be confirmed. Please try signing in before submitting registration again.'
    : 'The request outcome could not be confirmed. No request was retried. Please check your connection before trying again.';
  const known = { ACCOUNT_DISABLED: 'This account is disabled. Contact the store for help.',
    LOGIN_NOT_ALLOWED: 'Sign-in is not allowed. If your account requires email confirmation, confirm your email before signing in.',
    INVALID_CREDENTIALS: 'The phone number/email or password is incorrect.' };
  return known[error.code] || error.message || 'Unable to complete your request.';
}

export function authFieldErrors(error) {
  const fields = { FullName: 'fullName', PhoneNumber: 'phoneNumber', Email: 'email', Password: 'password', EmailOrPhoneNumber: 'identifier' };
  const result = {};
  for (const [key, messages] of Object.entries(error.details || {})) {
    const name = key.split('.').at(-1);
    const field = fields[name] || Object.values(fields).find(value => value.toLowerCase() === name.toLowerCase());
    if (field) result[field] = Array.isArray(messages) ? messages.join(' ') : String(messages);
  }
  const field = { DUPLICATE_PHONE: 'phoneNumber', INVALID_PHONE: 'phoneNumber', DUPLICATE_EMAIL: 'email', INVALID_FULL_NAME: 'fullName' }[error.code];
  if (field) result[field] = error.message;
  return result;
}
