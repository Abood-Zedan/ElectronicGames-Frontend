// Cart merge is additive, not idempotent. A persisted journal is a replay guard,
// not a receipt lookup. Never resend an unresolved or partially accepted snapshot.
export const GUEST_KEY = 'electronicgames.store.v1';
export const MERGE_KEY = 'electronicgames.merge.v1';
const id = value => /^[1-9]\d*$/.test(String(value)) && Number(value) <= 2147483647;
const json = value => JSON.stringify(value);

export function readGuest(storage) {
  try { const value = JSON.parse(storage.getItem(GUEST_KEY)); return { cart: value?.cart || {}, wishlist: value?.wishlist || [], bundleVersions: value?.bundleVersions || {} }; }
  catch { return { cart: {}, wishlist: [], bundleVersions: {} }; }
}
function journal(storage) {
  const raw = storage.getItem(MERGE_KEY);
  // An unreadable journal must block dispatch, never become an empty journal.
  return raw ? JSON.parse(raw) : {};
}
function writeJournal(storage, accountId, domain, entry) {
  const all = journal(storage);
  all[accountId] = { ...all[accountId], [domain]: entry };
  storage.setItem(MERGE_KEY, json(all));
}

export function buildMerge(snapshot, requestId) {
  const items = [], bundles = [], productIds = [], bundleIds = [];
  for (const [key, count] of Object.entries(snapshot.cart)) {
    if (!Number.isInteger(count) || count < 1) continue;
    if (id(key) && count <= 100) items.push({ productId: Number(key), count });
    else if (key.startsWith('bundle:') && id(key.slice(7)) && Number.isSafeInteger(snapshot.bundleVersions[key]) && snapshot.bundleVersions[key] > 0) {
      bundles.push({ bundleId: Number(key.slice(7)), count, version: snapshot.bundleVersions[key] });
    }
  }
  for (const key of new Set(snapshot.wishlist)) {
    if (id(key)) productIds.push(Number(key));
    else if (String(key).startsWith('bundle:') && id(String(key).slice(7))) bundleIds.push(Number(String(key).slice(7)));
  }
  // Do not silently truncate snapshots or invent bundle acknowledgement versions.
  return { cart: items.length + bundles.length > 0 && items.length + bundles.length <= 200 ? { requestId, items, bundles } : null,
    wishlist: productIds.length + bundleIds.length > 0 && productIds.length + bundleIds.length <= 200
      ? { productIds: [...new Set(productIds)], bundleIds: [...new Set(bundleIds)] } : null };
}

function acknowledged(body, response, domain) {
  if (domain === 'cart') {
    if (response?.requestId !== body.requestId || !Array.isArray(response.added) || !Array.isArray(response.updated) || !Array.isArray(response.mergedBundles) || !Array.isArray(response.skipped) || !Array.isArray(response.skippedBundles)) throw new Error('Invalid cart merge acknowledgement.');
    const accepted = {};
    for (const item of [...response.added, ...response.updated]) {
      const sent = body.items.find(line => line.productId === item.productId);
      if (!sent || sent.count !== item.guestCount || accepted[item.productId]) throw new Error('Unmatched cart acknowledgement.');
      accepted[item.productId] = item.guestCount;
    }
    for (const item of response.mergedBundles) {
      const sent = body.bundles.find(line => line.bundleId === item.bundleId);
      if (!sent || sent.count !== item.guestCount) throw new Error('Unmatched bundle acknowledgement.');
      accepted['bundle:' + item.bundleId] = item.guestCount;
    }
    return accepted;
  }
  for (const field of ['addedProductIds', 'alreadyPresentProductIds', 'addedBundleIds', 'alreadyPresentBundleIds', 'skippedItems', 'skippedBundles']) {
    if (!Array.isArray(response?.[field])) throw new Error('Invalid wishlist merge acknowledgement.');
  }
  const accepted = [...response.addedProductIds, ...response.alreadyPresentProductIds].map(Number);
  const acceptedBundles = [...response.addedBundleIds, ...response.alreadyPresentBundleIds];
  if (accepted.some(value => !body.productIds.includes(value)) || acceptedBundles.some(value => !body.bundleIds.includes(value))) throw new Error('Unmatched wishlist acknowledgement.');
  return [...accepted.map(String), ...acceptedBundles.map(value => 'bundle:' + value)];
}

function applyAcknowledgement(storage, accountId, domain, entry) {
  const current = readGuest(storage);
  // Atomic guest-key replacement plus before/after journal snapshots permits safe
  // recovery after a crash between local cleanup and journal finalization.
  if (json(current) !== json(entry.before) && json(current) !== json(entry.after)) throw new Error('Guest data changed during merge. Keep the snapshot for reconciliation.');
  if (json(current) === json(entry.before)) storage.setItem(GUEST_KEY, json(entry.after));
  writeJournal(storage, accountId, domain, { ...entry, status: 'complete' });
}

export async function mergeGuest({ storage, accountId, service, signal, domains = ['cart', 'wishlist'], uuid = () => crypto.randomUUID() }) {
  const notes = [];
  for (const domain of domains) {
    if (!['cart', 'wishlist'].includes(domain)) throw new Error('Invalid guest merge domain.');
    try {
      if (signal?.aborted) break;
      const previous = journal(storage)[accountId]?.[domain];
      if (Object.entries(journal(storage)).some(([id, entries]) => id !== accountId && ['pending', 'acknowledged'].includes(entries[domain]?.status))) {
        notes.push(`${domain}: an unresolved merge for another account must be reconciled first. Saved data was kept.`);
        continue;
      }
      if (previous?.status === 'acknowledged') {
        applyAcknowledgement(storage, accountId, domain, previous);
        continue;
      }
      if (previous && previous.status !== 'complete') {
        notes.push(`${domain}: a previous merge needs review; saved guest data was retained. No request was resent.`);
        continue;
      }
      // Partial responses remain blocked even on a later login.
      if (previous?.remaining) {
        notes.push(`${domain}: some guest items were not merged and remain saved for review.`);
        continue;
      }
      const snapshot = readGuest(storage);
      const body = buildMerge(snapshot, uuid())[domain];
      if (!body) {
        if (domain === 'cart' ? Object.keys(snapshot.cart).length : snapshot.wishlist.length) notes.push(`${domain}: some saved items cannot be submitted and have been kept.`);
        continue;
      }
      // Must persist before dispatch. If storage fails, do not send anything.
      writeJournal(storage, accountId, domain, { status: 'pending', body, snapshot });
      let response;
      try { response = await (domain === 'cart' ? service.mergeCart(body, { signal }) : service.mergeWishlist(body, { signal })); }
      catch (error) {
        // Retain the guard for all failures. No automatic retries, including after reload.
        notes.push(`${domain}: ${error.message} Guest data was kept; the merge will not be resent automatically.`);
        continue;
      }
      const accepted = acknowledged(body, response, domain);
      const before = readGuest(storage);
      const after = structuredClone(before);
      if (domain === 'cart') {
        for (const [key, count] of Object.entries(accepted)) {
          const remaining = (after.cart[key] || 0) - count;
          if (remaining > 0) after.cart[key] = remaining;
          else { delete after.cart[key]; delete after.bundleVersions[key]; }
        }
      } else after.wishlist = after.wishlist.filter(key => !accepted.includes(String(key)));
      const remaining = domain === 'cart' ? Object.keys(after.cart).length > 0 : after.wishlist.length > 0;
      const entry = { status: 'acknowledged', body, accepted, before, after, remaining };
      writeJournal(storage, accountId, domain, entry);
      applyAcknowledgement(storage, accountId, domain, entry);
      if (remaining) notes.push(`${domain}: some guest items were not accepted and remain saved for review.`);
    } catch (error) {
      notes.push(`${domain}: ${error.message} Saved data was retained; automatic merge is blocked.`);
    }
  }
  return notes;
}
