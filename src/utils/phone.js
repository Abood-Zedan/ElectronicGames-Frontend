export const PHONE_PREFIXES = ['+970', '+972'];

// Keep editing values intact. Only the submitted phone is composed; the form
// previews this value and offers exact-format login for existing accounts.
export function composePhoneNumber(prefix, input) {
  if (!PHONE_PREFIXES.includes(prefix)) throw new Error('Select a supported calling code.');
  const value = input.trim();
  if (!value || !/^(?:\+|00)?[\d\s().-]+$/.test(value)) throw new Error('Enter a valid local phone number.');
  let digits = value.replace(/[\s().-]/g, '');
  const international = digits.startsWith('+') || digits.startsWith('00');
  if (international) digits = digits.replace(/^(?:\+|00)/, '');
  const suppliedPrefix = PHONE_PREFIXES.find(code => digits.startsWith(code.slice(1)));
  if (international && !suppliedPrefix) throw new Error('Enter a phone number with +970 or +972.');
  if (suppliedPrefix) {
    if (suppliedPrefix !== prefix) throw new Error(`Select ${suppliedPrefix} to match the entered phone number.`);
    digits = digits.slice(3);
  }
  digits = digits.replace(/^0/, '');
  if (!/^[1-9]\d*$/.test(digits) || PHONE_PREFIXES.some(code => digits.startsWith(code.slice(1)))) {
    throw new Error('Enter a local phone number without a repeated country code.');
  }
  return prefix + digits;
}
