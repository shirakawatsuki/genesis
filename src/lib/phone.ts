/**
 * Телефоны Казахстана: +7 7XX XXX XX XX (мобильные коды 700–708, 747, 75x, 76x, 771, 775–778,
 * городской Алматы 727). Храним в нормализованном виде "+77771234567".
 */

export function phoneDigits(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length > 0 && !d.startsWith('7')) d = '7' + d;
  return d.slice(0, 11);
}

/** Маска для поля ввода: "+7 (777) 123-45-67" */
export function formatPhoneInput(raw: string): string {
  const d = phoneDigits(raw);
  if (!d) return '';
  const rest = d.slice(1);
  let out = '+7';
  if (rest.length > 0) out += ' (' + rest.slice(0, 3);
  if (rest.length >= 3) out += ')';
  if (rest.length > 3) out += ' ' + rest.slice(3, 6);
  if (rest.length > 6) out += '-' + rest.slice(6, 8);
  if (rest.length > 8) out += '-' + rest.slice(8, 10);
  return out;
}

export function normalizePhone(raw: string): string {
  return '+' + phoneDigits(raw);
}

export type PhoneError = 'required' | 'incomplete' | 'operator' | null;

export function validateKzPhone(raw: string): PhoneError {
  const d = phoneDigits(raw);
  if (d.length <= 1) return 'required';
  if (d.length < 11) return 'incomplete';
  if (d[1] !== '7') return 'operator';
  return null;
}

export function displayPhone(normalized: string): string {
  return formatPhoneInput(normalized);
}
