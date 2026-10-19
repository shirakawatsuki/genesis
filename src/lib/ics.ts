/** Файл .ics для «Добавить в календарь». Время в UTC — календари сами переведут в пояс устройства. */
function utcStamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}00Z`;
}
const esc = (s: string) => s.replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');

export function downloadIcs(opts: { id: string; title: string; starts_at: string; ends_at: string; location: string; description: string }) {
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Genesis//Booking//RU',
    'BEGIN:VEVENT',
    `UID:${opts.id}@genesis.demo`,
    `DTSTAMP:${utcStamp(new Date().toISOString())}`,
    `DTSTART:${utcStamp(opts.starts_at)}`,
    `DTEND:${utcStamp(opts.ends_at)}`,
    `SUMMARY:${esc(opts.title)}`,
    `LOCATION:${esc(opts.location)}`,
    `DESCRIPTION:${esc(opts.description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Напоминание о записи',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  // в артефакте Claude файлы так не скачиваются (и .ics не в списке разрешённых) — открываем событие календаря ссылкой
  if (import.meta.env?.VITE_ROUTER === 'memory') {
    const q = new URLSearchParams({ action: 'TEMPLATE', text: opts.title, dates: `${utcStamp(opts.starts_at)}/${utcStamp(opts.ends_at)}`, location: opts.location, details: opts.description });
    window.open(`https://calendar.google.com/calendar/render?${q}`, '_blank', 'noopener');
    return;
  }
  try {
    const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'genesis-booking.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    /* ignore */
  }
}
