export const checkoutKey = userId => 'electronicgames.checkout.v1:' + encodeURIComponent(userId);
export const completedCheckoutKey = (userId, requestId) => checkoutKey(userId) + ':completed:' + requestId;
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const unresolvedCheckout = attempt => ['pending', 'uncertain'].includes(attempt?.status);

function preserveCompletedCheckout(storage, attempt) {
  const key = completedCheckoutKey(attempt.userId, attempt.request.requestId);
  const existing = storage.getItem(key);
  if (existing) {
    const completed = JSON.parse(existing);
    if (completed.userId !== attempt.userId || completed.status !== 'succeeded' ||
        JSON.stringify(completed.request) !== JSON.stringify(attempt.request) || completed.receipt?.orderId !== attempt.receipt.orderId) {
      throw new Error('The saved completed checkout conflicts with this attempt. Contact the store; no completed receipt was overwritten.');
    }
    return; // Keep the original confirmed snapshot immutable, including on resume.
  }
  storage.setItem(key, JSON.stringify(attempt));
}

export function validateCheckout({ city, street }) {
  const errors = {};
  for (const [field, label, limit] of [['city', 'City', 200], ['street', 'Street', 300]]) {
    const value = field === 'city' ? city : street;
    if (typeof value !== 'string' || !value.trim()) errors[field] = `Enter your ${label.toLowerCase()}.`;
    else if (value.trim().length > limit) errors[field] = `${label} must be ${limit} characters or fewer.`;
  }
  return errors;
}

function validRequest(body) {
  return body && typeof body.requestId === 'string' && guid.test(body.requestId) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(body.requestId) &&
    body.paymentMethod === 1 && Object.keys(validateCheckout(body)).length === 0 &&
    Object.keys(body).every(key => ['requestId', 'paymentMethod', 'city', 'street', 'bundleIds'].includes(key)) &&
    (body.bundleIds == null || (Array.isArray(body.bundleIds) && body.bundleIds.every(id => Number.isSafeInteger(id) && id > 0)));
}

export function readCheckoutAttempt(storage, userId) {
  const raw = storage.getItem(checkoutKey(userId));
  if (!raw) return null;
  let attempt;
  try { attempt = JSON.parse(raw); } catch { throw new Error('The saved checkout attempt cannot be read. Contact the store before placing another order.'); }
  if (attempt?.userId !== userId || !['pending', 'uncertain', 'rejected', 'succeeded'].includes(attempt.status) || !validRequest(attempt.request) ||
      (attempt.status === 'succeeded' && (!Number.isSafeInteger(attempt.receipt?.orderId) || attempt.receipt.orderId <= 0 ||
        !Array.isArray(attempt.receipt.items) || !attempt.receipt.items.length || attempt.receipt.paymentMethod !== 'Cash' ||
        attempt.receipt.city !== attempt.request.city || attempt.receipt.street !== attempt.request.street ||
        !Number.isFinite(attempt.receipt.totalAmount) || attempt.receipt.totalAmount < 0 ||
        attempt.receipt.items.some(item => !item || typeof item.name !== 'string' || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.lineTotal) || item.lineTotal < 0)))) {
    throw new Error('The saved checkout attempt is invalid. It was retained; contact the store before placing another order.');
  }
  return attempt;
}

export function checkoutError(error) {
  const known = {
    EMPTY_CART: 'Your server cart is empty. Review your cart before placing an order.',
    BUNDLE_VERSION_CHANGED: 'A bundle changed. Reload the cart, review its current contents and price, and acknowledge the new version.',
    BUNDLE_UNAVAILABLE: 'A bundle is unavailable. Review or remove it in your cart.',
    BUNDLE_NOT_IN_CART: 'The selected bundles changed. Reload your cart.',
    PRODUCT_UNAVAILABLE: 'A product is unavailable. Review or remove it in your cart.',
    INSUFFICIENT_STOCK: 'There is not enough stock for these quantities. Review your cart.',
    INVALID_PRODUCT_PRICE: 'A product price cannot be processed. Contact the store.',
    INVALID_QUANTITY: 'A cart quantity is invalid. Review your cart.',
    ORDER_TOTAL_TOO_LARGE: 'The order exceeds the supported total. Reduce your cart.',
    PROFILE_UPDATE_FAILED: 'Your delivery information could not be saved. No successful order was confirmed.',
    CHECKOUT_CONFLICT: 'Checkout conflicted with another update. Resume only with the saved request.',
    CHECKOUT_REQUEST_CONFLICT: 'This RequestId is associated with different checkout details. Contact the store; do not start another order.',
    INVALID_REQUEST_ID: 'The checkout RequestId was rejected. Contact the store.',
    INVALID_BUNDLE_SELECTION: 'The bundle selection is invalid. Reload your cart.',
    PAYMENT_METHOD_NOT_SUPPORTED: 'Only Cash on Delivery is supported.',
    ACCOUNT_DISABLED: 'Your account is disabled. Contact the store.',
    CUSTOMER_NOT_FOUND: 'Your customer account could not be found.',
    FORBIDDEN: 'Only customer accounts can place orders.',
    UNAUTHENTICATED: 'Sign in as a customer to place your order.',
  };
  return known[error?.code] || error?.message || 'Checkout could not be completed.';
}

// Exclusive across tabs; never dispatch unless a durable pending record exists.
// No retries occur here. A resume is an explicit user action using the saved body.
export async function submitCheckout({ storage, locks, userId, service, signal, values, resume = false, expectedRequestId = null, uuid = () => crypto.randomUUID() }) {
  if (!locks?.request) throw new Error('Safe checkout requires browser locking support. Use a supported browser; no order was sent.');
  // Web Locks forbids signal together with ifAvailable. Keep cancellation in
  // the acquired-lock check and HTTP request, holding the lock until it settles.
  return locks.request('electronicgames.checkout:' + userId, { mode: 'exclusive', ifAvailable: true }, async lock => {
    if (!lock) throw new Error('Checkout is already running in another tab. No additional request was sent.');
    if (signal?.aborted) throw new Error('Your session ended. No order was sent.');
    const previous = readCheckoutAttempt(storage, userId);
    if (!resume && (previous?.request.requestId ?? null) !== expectedRequestId) throw new Error('Checkout changed in another tab. Reload this page before placing an order.');
    if (unresolvedCheckout(previous) && !resume) throw new Error('Resume the saved checkout attempt before starting another order.');
    if (resume && !unresolvedCheckout(previous)) throw new Error('There is no unresolved checkout to resume. Reload this page.');
    const request = resume ? previous.request : { requestId: uuid(), paymentMethod: 1, city: values.city.trim(), street: values.street.trim() };
    if (!validRequest(request)) throw new Error('Enter valid delivery details before checkout.');
    if (!resume && (request.requestId === previous?.request.requestId || storage.getItem(completedCheckoutKey(userId, request.requestId)))) {
      throw new Error('A new checkout requires a fresh RequestId. No order was sent.');
    }
    // Preserve legacy success records before replacing the active journal slot.
    // Unresolved attempts never reach this rollover path.
    if (!resume && previous?.status === 'succeeded') preserveCompletedCheckout(storage, previous);
    const pending = { userId, status: 'pending', request, startedAt: previous && resume ? previous.startedAt : new Date().toISOString() };
    // A failed write prevents dispatch. Keep all guest keys entirely separate.
    storage.setItem(checkoutKey(userId), JSON.stringify(pending));
    let receipt;
    try { receipt = await service.placeOrder(request, { signal }); }
    catch (error) {
      const uncertain = resume || error.outcomeUnknown !== false || ['CHECKOUT_CONFLICT', 'CHECKOUT_REQUEST_CONFLICT'].includes(error.code);
      const attempt = { ...pending, status: uncertain ? 'uncertain' : 'rejected', error: checkoutError(error), code: error.code || null,
        httpStatus: error.status || null, details: error.details || null };
      let persistenceError = '';
      try { storage.setItem(checkoutKey(userId), JSON.stringify(attempt)); }
      catch { persistenceError = 'The attempt update could not be saved. The persisted pending request must be resumed unchanged.'; }
      return { attempt, persistenceError };
    }
    const attempt = { ...pending, status: 'succeeded', receipt };
    let persistenceError = '';
    try {
      preserveCompletedCheckout(storage, attempt);
      storage.setItem(checkoutKey(userId), JSON.stringify(attempt));
    }
    catch { persistenceError = 'Your order succeeded, but the receipt could not be saved in this browser. Keep the order ID. The saved pending request must be reconciled before another order.'; }
    return { attempt, persistenceError };
  });
}
