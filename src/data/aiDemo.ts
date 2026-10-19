import type { LocalizedText } from '@/types';

/** Макет ленты «ИИ-администратора» (функциональности нет — только примеры для UI). */
const L = (ru: string, kk: string, en: string): LocalizedText => ({ ru, kk, en });

export interface AiDialogMessage {
  from: 'client' | 'assistant' | 'system';
  text: LocalizedText;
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
      { from: 'client', time: '14:02', text: L('Здравствуйте! Есть окно на маникюр с покрытием сегодня после работы?', 'Сәлеметсіз бе! Бүгін жұмыстан кейін жабынмен маникюрге бос уақыт бар ма?', 'Hi! Is there a slot for a gel manicure today after work?') },
      { from: 'assistant', time: '14:02', text: L('Здравствуйте, Айгерим! Сегодня к Жанне свободно в 18:30 и 19:00. Маникюр с гель-лаком — 1 ч 30 мин, 9 000 ₸. Какое время удобнее?', 'Сәлеметсіз бе, Айгерим! Бүгін Жаннада 18:30 және 19:00 бос. Гель-лак маникюр — 1 сағ 30 мин, 9 000 ₸. Қай уақыт ыңғайлы?', 'Hi Aigerim! Zhanna is free today at 18:30 and 19:00. Gel manicure takes 1 h 30 min, 9 000 ₸. Which time works for you?') },
      { from: 'client', time: '14:05', text: L('18:30 отлично', '18:30 жақсы', '18:30 is perfect') },
      { from: 'assistant', time: '14:05', text: L('Записала вас на сегодня, 18:30, к Жанне. Адрес: Толе би, 101. Напомню за 2 часа 💅', 'Сізді бүгін 18:30-ға Жаннаға жаздым. Мекенжай: Төле би, 101. 2 сағат бұрын еске саламын 💅', "You're booked with Zhanna today at 18:30. Address: Tole bi 101. I'll remind you 2 hours before 💅") },
      { from: 'system', time: '14:05', text: L('Запись создана · Genesis', 'Жазылу жасалды · Genesis', 'Booking created · Genesis') },
    ],
  },
  {
    id: 'ai-2',
    client: 'Камила Ш.',
    channel: 'instagram',
    outcome: 'rescheduled',
    messages: [
      { from: 'client', time: '09:41', text: L('Не успеваю на ламинирование завтра в 12, можно перенести?', 'Ертең 12-дегі ламинацияға үлгермеймін, ауыстыруға бола ма?', "I can't make the lamination tomorrow at 12, can I move it?") },
      { from: 'assistant', time: '09:41', text: L('Конечно! У Мадины завтра есть 15:00 и 17:30, в четверг — 11:00. Что подойдёт?', 'Әрине! Мадинада ертең 15:00 және 17:30, бейсенбіде — 11:00 бар. Қайсысы ыңғайлы?', 'Of course! Madina has 15:00 and 17:30 tomorrow, or 11:00 on Thursday. Which suits you?') },
      { from: 'client', time: '09:44', text: L('Давайте четверг', 'Бейсенбі болсын', "Thursday, please") },
      { from: 'assistant', time: '09:44', text: L('Перенесла на четверг, 11:00. Депозит 2 000 ₸ сохранён за новой датой.', 'Бейсенбі 11:00-ге ауыстырдым. 2 000 ₸ депозит жаңа күнге сақталды.', 'Moved to Thursday at 11:00. Your 2 000 ₸ deposit carries over to the new date.') },
      { from: 'system', time: '09:44', text: L('Запись перенесена · Genesis', 'Жазылу ауыстырылды · Genesis', 'Booking rescheduled · Genesis') },
    ],
  },
  {
    id: 'ai-3',
    client: 'Лейла Н.',
    channel: 'whatsapp',
    outcome: 'waitlist',
    messages: [
      { from: 'system', time: '11:20', text: L('Клиент отменил запись на 16:00 · окно освободилось', 'Клиент 16:00 жазылуын болдырмады · уақыт босады', 'A client cancelled the 16:00 booking · slot is free') },
      { from: 'assistant', time: '11:20', text: L('Лейла, добрый день! Освободилось окно на педикюр сегодня в 16:00 — вы были в листе ожидания. Записать?', 'Лейла, қайырлы күн! Бүгін 16:00-де педикюрге уақыт босады — сіз күту тізімінде едіңіз. Жазайын ба?', 'Hi Leila! A pedicure slot opened up today at 16:00 — you were on the waitlist. Shall I book it?') },
      { from: 'client', time: '11:23', text: L('Да, спасибо!!', 'Иә, рахмет!!', 'Yes, thank you!!') },
      { from: 'system', time: '11:23', text: L('Окно заполнено из листа ожидания · +10 000 ₸', 'Уақыт күту тізімінен толтырылды · +10 000 ₸', 'Slot filled from the waitlist · +10 000 ₸') },
    ],
  },
];

export const AI_REMINDERS = [
  { client: 'Мария П.', service: L('Коррекция бровей', 'Қасты түзету', 'Brow shaping'), when: L('завтра, 10:00', 'ертең, 10:00', 'tomorrow, 10:00'), sent: L('вчера, 19:00', 'кеше, 19:00', 'yesterday, 19:00'), status: 'confirmed' as const },
  { client: 'Данияр К.', service: L('Маникюр без покрытия', 'Жабынсыз маникюр', 'Manicure, no polish'), when: L('сегодня, 17:00', 'бүгін, 17:00', 'today, 17:00'), sent: L('сегодня, 15:00', 'бүгін, 15:00', 'today, 15:00'), status: 'confirmed' as const },
  { client: 'Асем Т.', service: L('Ламинирование ресниц', 'Кірпікті ламинациялау', 'Lash lift'), when: L('сегодня, 13:00', 'бүгін, 13:00', 'today, 13:00'), sent: L('сегодня, 11:00', 'бүгін, 11:00', 'today, 11:00'), status: 'no_reply' as const },
  { client: 'Зарина Б.', service: L('Педикюр', 'Педикюр', 'Pedicure'), when: L('пт, 12:00', 'жм, 12:00', 'Fri, 12:00'), sent: L('ср, 19:00', 'ср, 19:00', 'Wed, 19:00'), status: 'rescheduled' as const },
];

export const AI_WAITLIST = [
  { slot: L('Сегодня, 16:00 · Педикюр', 'Бүгін, 16:00 · Педикюр', 'Today, 16:00 · Pedicure'), from: L('Отмена — Татьяна В.', 'Болдырмау — Татьяна В.', 'Cancellation — Tatiana V.'), filled_by: 'Лейла Н.', minutes: 3, revenue: 10000 },
  { slot: L('Вчера, 11:30 · Ламинирование бровей', 'Кеше, 11:30 · Қасты ламинациялау', 'Yesterday, 11:30 · Brow lamination'), from: L('Отмена — Аида Р.', 'Болдырмау — Аида Р.', 'Cancellation — Aida R.'), filled_by: 'Ксения Л.', minutes: 12, revenue: 7000 },
  { slot: L('Пн, 18:00 · Маникюр гель-лак', 'Дс, 18:00 · Гель-лак маникюр', 'Mon, 18:00 · Gel manicure'), from: L('Неявка — Сабина Ю.', 'Келмеу — Сабина Ю.', 'No-show — Sabina Yu.'), filled_by: 'Алия М.', minutes: 7, revenue: 9000 },
];
