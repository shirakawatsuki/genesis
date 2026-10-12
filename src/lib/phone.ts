/**
 * Телефоны Казахстана: +7 7XX XXX XX XX (мобильные коды 700–708, 747, 75x, 76x, 771, 775–778,
 * городской Алматы 727). Храним в нормализованном виде "+77771234567".
 */

/**
 * Нормализация к 11 цифрам "7XXXXXXXXXX".
 * Понимает "+7 777…", "8 777…", "7777…" и случай, когда после автоподставленного "+7 (" человек
 * по привычке набирает номер целиком с 8 или 7 впереди.
 */
export function phoneDigits(raw: string): string {
  const all = raw.replace(/\D/g, '');
  if (!all) return '';
  let national = raw.trim().startsWith('+7') ? all.slice(1) : all;
  if (!raw.trim().startsWith('+') && national.length === 11 && (national[0] === '8' || national[0] === '7')) national = national.slice(1);
  // уже отформатированное поле ("+7 (777) …") — лишние цифры в конце просто отбрасываем
  if (raw.includes(')')) return ('7' + national).slice(0, 11);
  if (national.length > 10 && (national[0] === '8' || national[0] === '7')) national = national.slice(1);
  return ('7' + national).slice(0, 11);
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
