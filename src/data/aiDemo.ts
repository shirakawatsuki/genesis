/** Макет ленты «ИИ-администратора» (функциональности нет — только примеры для UI). */
export interface AiDialogMessage {
  from: 'client' | 'assistant' | 'system';
  text: string;
  time: string;
}
export interface AiDialog {
  id: string;
  client: string;
  channel: 'whatsapp' | 'instagram';
  outcome: 'booked' | 'rescheduled' | 'waitlist';
  messages: AiDialogMessage[];
}

export const AI_DIALOGS: AiDialog[] = [
  {
    id: 'ai-1',
    client: 'Айгерим Н.',
    channel: 'whatsapp',
    outcome: 'booked',
    messages: [
      { from: 'client', text: 'Здравствуйте! Есть окно на маникюр с покрытием сегодня после работы?', time: '14:02' },
      { from: 'assistant', text: 'Здравствуйте, Айгерим! Сегодня к Жанне свободно в 18:30 и 19:00. Маникюр с гель-лаком — 1 ч 30 мин, 8 000 ₸. Какое время удобнее?', time: '14:02' },
      { from: 'client', text: '18:30 отлично', time: '14:05' },
      { from: 'assistant', text: 'Записала вас на сегодня, 18:30, к Жанне. Адрес: Толе би, 101. Напомню за 2 часа 💅', time: '14:05' },
      { from: 'system', text: 'Запись создана · Genesis', time: '14:05' },
    ],
  },
  {
    id: 'ai-2',
    client: 'Камила Ш.',
    channel: 'instagram',
    outcome: 'rescheduled',
    messages: [
      { from: 'client', text: 'Не успеваю на ламинирование завтра в 12, можно перенести?', time: '09:41' },
      { from: 'assistant', text: 'Конечно! У Мадины завтра есть 15:00 и 17:30, в четверг — 11:00. Что подойдёт?', time: '09:41' },
      { from: 'client', text: 'Давайте четверг', time: '09:44' },
      { from: 'assistant', text: 'Перенесла на четверг, 11:00. Депозит 2 000 ₸ сохранён за новой датой.', time: '09:44' },
      { from: 'system', text: 'Запись перенесена · Genesis', time: '09:44' },
    ],
  },
  {
    id: 'ai-3',
    client: 'Лейла Н.',
    channel: 'whatsapp',
    outcome: 'waitlist',
    messages: [
      { from: 'system', text: 'Клиент отменил запись на 16:00 · окно освободилось', time: '11:20' },
      { from: 'assistant', text: 'Лейла, добрый день! Освободилось окно на педикюр сегодня в 16:00 — вы были в листе ожидания. Записать?', time: '11:20' },
      { from: 'client', text: 'Да, спасибо!!', time: '11:23' },
      { from: 'system', text: 'Окно заполнено из листа ожидания · +10 000 ₸', time: '11:23' },
    ],
  },
];

export const AI_REMINDERS = [
  { client: 'Мария П.', service: 'Коррекция бровей', when: 'завтра, 10:00', sent: 'вчера, 19:00', status: 'confirmed' as const },
  { client: 'Данияр К.', service: 'Маникюр без покрытия', when: 'сегодня, 17:00', sent: 'сегодня, 15:00', status: 'confirmed' as const },
  { client: 'Асем Т.', service: 'Ламинирование ресниц', when: 'сегодня, 13:00', sent: 'сегодня, 11:00', status: 'no_reply' as const },
  { client: 'Зарина Б.', service: 'Педикюр', when: 'пт, 12:00', sent: 'ср, 19:00', status: 'rescheduled' as const },
];

export const AI_WAITLIST = [
  { slot: 'Сегодня, 16:00 · Педикюр', from: 'Отмена — Татьяна В.', filled_by: 'Лейла Н.', minutes: 3, revenue: 10000 },
  { slot: 'Вчера, 11:30 · Ламинирование бровей', from: 'Отмена — Аида Р.', filled_by: 'Ксения Л.', minutes: 12, revenue: 8000 },
  { slot: 'Пн, 18:00 · Маникюр гель-лак', from: 'Неявка — Сабина Ю.', filled_by: 'Алия М.', minutes: 7, revenue: 8000 },
];
