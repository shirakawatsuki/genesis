import type { Lang } from '@/types';
import { currentLang } from '@/lib/locale';

/**
 * Тексты ошибок api-слоя ({ detail }) на трёх языках. Ключ — русский текст.
 * Бэкенд будет выбирать язык по заголовку Accept-Language, который фронтенд отправляет в http().
 */
const M: Record<string, Record<Exclude<Lang, 'ru'>, string>> = {
  'Можно загрузить до 4 фото': { kk: '4 фотоға дейін жүктеуге болады', en: 'You can upload up to 4 photos' },
  'Не удалось сохранить фото на устройстве': { kk: 'Фотоны құрылғыда сақтау мүмкін болмады', en: 'Could not save the photo on this device' },
  'Не удалось открыть фото': { kk: 'Фотоны ашу мүмкін болмады', en: 'Could not open the photo' },
  'Визит уже прошёл': { kk: 'Келу уақыты өтіп кетті', en: 'This visit is already in the past' },
  'Выберите хотя бы один рабочий день': { kk: 'Кемінде бір жұмыс күнін таңдаңыз', en: 'Choose at least one working day' },
  'Для этой услуги нужна предоплата': { kk: 'Бұл қызметке алдын ала төлем қажет', en: 'This service requires a prepayment' },
  'Бесплатный перенос уже использован. Отмените запись или свяжитесь с салоном.': { kk: 'Тегін ауыстыру пайдаланылды. Жазылуды болдырмаңыз немесе салонмен байланысыңыз.', en: 'The free reschedule has already been used. Cancel the booking or contact the salon.' },
  'Предоплата уже внесена или не требуется': { kk: 'Алдын ала төлем енгізілген немесе қажет емес', en: 'The prepayment is already paid or not required' },
  'Предоплата не может быть больше цены услуги': { kk: 'Алдын ала төлем қызмет бағасынан аспауы керек', en: 'The prepayment cannot exceed the service price' },
  'Фиксированная предоплата — от 500 до 20 000 ₸': { kk: 'Тіркелген алдын ала төлем — 500-ден 20 000 ₸-ге дейін', en: 'A fixed prepayment must be between 500 and 20 000 ₸' },
  'Процент предоплаты — от 10 до 50': { kk: 'Алдын ала төлем пайызы — 10-нан 50-ге дейін', en: 'The prepayment percentage must be between 10 and 50' },
  'Запись не найдена': { kk: 'Жазылу табылмады', en: 'Booking not found' },
  'Запись уже не активна': { kk: 'Жазылу енді белсенді емес', en: 'This booking is no longer active' },
  'Мастер не найден': { kk: 'Шебер табылмады', en: 'Specialist not found' },
  'Можно прикрепить до 3 фото': { kk: '3 фотоға дейін тіркеуге болады', en: 'You can attach up to 3 photos' },
  'Начало рабочего дня должно быть раньше конца': { kk: 'Жұмыс күнінің басы аяқталуынан ерте болуы керек', en: 'The working day must start before it ends' },
  'Нельзя записаться на прошедшее время': { kk: 'Өткен уақытқа жазылуға болмайды', en: 'You cannot book a time in the past' },
  'Отметить визит можно только после его начала': { kk: 'Келуді тек басталғаннан кейін белгілеуге болады', en: 'A visit can be marked only after it starts' },
  'Перенести можно только активную запись': { kk: 'Тек белсенді жазылуды ауыстыруға болады', en: 'Only an active booking can be rescheduled' },
  'Перерыв указан неверно': { kk: 'Үзіліс дұрыс көрсетілмеген', en: 'The break time is invalid' },
  'Салон не найден': { kk: 'Салон табылмады', en: 'Salon not found' },
  'Укажите имя — минимум 2 буквы': { kk: 'Атыңызды енгізіңіз — кемінде 2 әріп', en: 'Enter a name — at least 2 letters' },
  'Укажите название салона или имя': { kk: 'Салон атауын немесе атыңызды көрсетіңіз', en: 'Enter the salon name or your name' },
  'Укажите телефон в формате +7 7XX XXX XX XX': { kk: 'Телефонды +7 7XX XXX XX XX форматында көрсетіңіз', en: 'Enter a phone number as +7 7XX XXX XX XX' },
  'Услуга не найдена или больше не оказывается': { kk: 'Қызмет табылмады немесе енді көрсетілмейді', en: 'Service not found or no longer offered' },
  'Услуга не найдена': { kk: 'Қызмет табылмады', en: 'Service not found' },
  'Это время только что заняли. Выберите другое окно.': { kk: 'Бұл уақытты жаңа ғана біреу алды. Басқа уақыт таңдаңыз.', en: 'Someone just took this time. Please pick another slot.' },
  'Это время уже занято. Выберите другое окно.': { kk: 'Бұл уақыт бос емес. Басқа уақыт таңдаңыз.', en: 'This time is already taken. Please pick another slot.' },
  'Этот мастер не выполняет выбранную услугу': { kk: 'Бұл шебер таңдалған қызметті орындамайды', en: 'This specialist does not offer the selected service' },
  'Подтвердите, что вам есть 18 лет': { kk: 'Жасыңыз 18-ден асқанын растаңыз', en: 'Please confirm you are 18 or older' },
  'Не удалось сохранить запись на устройстве': { kk: 'Жазылуды құрылғыда сақтау мүмкін болмады', en: 'Could not save the booking on this device' },
  'Нет соединения с сервером': { kk: 'Сервермен байланыс жоқ', en: 'No connection to the server' },
  'Неизвестная ошибка': { kk: 'Белгісіз қате', en: 'Unknown error' },
  'Укажите название услуги': { kk: 'Қызмет атауын көрсетіңіз', en: 'Enter the service name' },
  'Цена — целое число тенге больше нуля': { kk: 'Баға — нөлден үлкен бүтін теңге', en: 'Price must be a whole number of tenge above zero' },
  'Длительность — от 15 минут, шаг 15 минут': { kk: 'Ұзақтығы — 15 минуттан, қадамы 15 минут', en: 'Duration: at least 15 minutes, in 15-minute steps' },
  'Назначьте хотя бы одного мастера': { kk: 'Кемінде бір шеберді тағайындаңыз', en: 'Assign at least one specialist' },
  "Войдите по номеру телефона": { kk: "Телефон нөмірі арқылы кіріңіз", en: "Please sign in with your phone number" },
  "Сессия истекла. Войдите заново.": { kk: "Сессия аяқталды. Қайта кіріңіз.", en: "Your session has expired. Please sign in again." },
  "Кабинет доступен только владельцу салона": { kk: "Кабинет тек салон иесіне қолжетімді", en: "The dashboard is available to the salon owner only" },
  "Нет доступа к этой записи. Войдите по номеру, на который она сделана.": { kk: "Бұл жазылуға рұқсат жоқ. Жазылу жасалған нөмірмен кіріңіз.", en: "No access to this booking. Sign in with the number it was made for." },
  "Отметить визит может только салон": { kk: "Келуді тек салон белгілей алады", en: "Only the salon can mark a visit" },
  "Код уже отправлен. Повторно — через 30 секунд.": { kk: "Код жіберілді. Қайта — 30 секундтан кейін.", en: "A code has already been sent. Try again in 30 seconds." },
  "Код истёк. Запросите новый.": { kk: "Кодтың мерзімі өтті. Жаңасын сұраңыз.", en: "The code has expired. Please request a new one." },
  "Слишком много попыток. Запросите новый код.": { kk: "Тым көп әрекет. Жаңа код сұраңыз.", en: "Too many attempts. Please request a new code." },
  "Неверный код": { kk: "Код қате", en: "Wrong code" },
  "Фото слишком большое — до 1 МБ": { kk: "Фото тым үлкен — 1 МБ-қа дейін", en: "The photo is too large — up to 1 MB" },
  "Окно уже в прошлом": { kk: "Бұл уақыт өтіп кетті", en: "This slot is already in the past" },
  "Нет клиентов салона с такими номерами": { kk: "Мұндай нөмірлі салон клиенттері жоқ", en: "No salon clients with these numbers" },
  "Мастер не из этого салона": { kk: "Шебер бұл салоннан емес", en: "This specialist is not from this salon" },
  "Кабинет доступен только владельцу салона или частному мастеру": { kk: "Кабинет тек салон иесіне немесе жеке шеберге қолжетімді", en: "The dashboard is available to salon owners and independent specialists only" },
  "Отметить визит может только салон или мастер": { kk: "Келуді тек салон немесе шебер белгілей алады", en: "Only the salon or the specialist can mark a visit" },
  "Мастер не из этого кабинета": { kk: "Шебер бұл кабинеттен емес", en: "This specialist does not belong to this dashboard" },
  "Нет клиентов с такими номерами": { kk: "Мұндай нөмірлі клиенттер жоқ", en: "No clients with these numbers" },
  "Фото салона загружает только салон": { kk: "Салон фотосын тек салон жүктейді", en: "Only a salon can upload salon photos" },
  "Аккаунт с этим номером уже есть — войдите или восстановите пароль": { kk: "Бұл нөмірмен аккаунт бар — кіріңіз немесе құпиясөзді қалпына келтіріңіз", en: "An account with this number already exists — sign in or reset the password" },
  "Аккаунт с этим номером не найден — зарегистрируйтесь": { kk: "Бұл нөмірмен аккаунт табылмады — тіркеліңіз", en: "No account with this number — please sign up" },
  "Аккаунт с этим номером не найден": { kk: "Бұл нөмірмен аккаунт табылмады", en: "No account with this number" },
  "Неверный логин или пароль": { kk: "Логин немесе құпиясөз қате", en: "Wrong login or password" },
  "Проверьте e-mail": { kk: "E-mail-ді тексеріңіз", en: "Check the e-mail address" },
  "Этот e-mail уже привязан к другому аккаунту": { kk: "Бұл e-mail басқа аккаунтқа байланған", en: "This e-mail is already linked to another account" },
  "Пароль — минимум 8 символов": { kk: "Құпиясөз — кемінде 8 таңба", en: "Password must be at least 8 characters" },
  "Пароль слишком длинный": { kk: "Құпиясөз тым ұзын", en: "Password is too long" },
  "Пароль должен содержать буквы и цифры": { kk: "Құпиясөзде әріптер мен сандар болуы керек", en: "Password must contain letters and digits" },
  "Текущий пароль указан неверно": { kk: "Қазіргі құпиясөз қате", en: "The current password is wrong" },
  "Номер мастера указывает владелец салона": { kk: "Шебер нөмірін салон иесі көрсетеді", en: "Only the salon owner sets a specialist's number" },
  "Этот номер уже у другого мастера": { kk: "Бұл нөмір басқа шеберде", en: "This number belongs to another specialist" },
  "Это номер владельца салона": { kk: "Бұл салон иесінің нөмірі", en: "This is the salon owner's number" },
  "Это меняет владелец салона": { kk: "Мұны салон иесі өзгертеді", en: "Only the salon owner can change this" },
  "Только для администратора платформы": { kk: "Тек платформа әкімшісіне", en: "Platform admins only" },
  "Подтверждает запись мастер или салон": { kk: "Жазылуды шебер немесе салон растайды", en: "Only the specialist or salon can confirm a booking" },
  "Отменённую запись нельзя вернуть — создайте новую": { kk: "Болдырылмаған жазылуды қайтаруға болмайды — жаңасын жасаңыз", en: "A cancelled booking cannot be restored — create a new one" },
  "Конец должен быть позже начала": { kk: "Соңы басынан кеш болуы керек", en: "The end must be after the start" },
  "Закрыть можно не больше 60 дней подряд": { kk: "Қатарынан 60 күннен артық жабуға болмайды", en: "You can block at most 60 days in a row" },
  "Это время уже прошло": { kk: "Бұл уақыт өтіп кетті", en: "This time has already passed" },
  "Не найдено": { kk: "Табылмады", en: "Not found" },
  "Время в формате ISO 8601": { kk: "Уақыт ISO 8601 форматында", en: "Time must be in ISO 8601 format" },
  "Доступно при работе с сервером": { kk: "Сервермен жұмыс істегенде қолжетімді", en: "Available when working with the server" },
  "Клиент не найден": { kk: "Клиент табылмады", en: "Client not found" },
};

/** Сообщения с числом внутри */
const PATTERNS: Array<{ re: RegExp; kk: string; en: string }> = [
  { re: /^На это время есть записи \((\d+)\)\. Сначала перенесите или отмените их\.$/, kk: 'Бұл уақытта жазылулар бар ($1). Алдымен оларды ауыстырыңыз немесе болдырмаңыз.', en: 'There are bookings in this time ($1). Move or cancel them first.' },
  { re: /^Слишком много неудачных попыток\. Попробуйте через (\d+) мин или восстановите пароль\.$/, kk: 'Сәтсіз әрекеттер тым көп. $1 минуттан кейін көріңіз немесе құпиясөзді қалпына келтіріңіз.', en: 'Too many failed attempts. Try again in $1 min or reset your password.' },
];

/** Перевод текста ошибки на текущий язык (если перевода нет — исходный текст) */
export function apiMessage(ru: string): string {
  const lang = currentLang();
  if (lang === 'ru') return ru;
  if (M[ru]) return M[ru][lang];
  for (const p of PATTERNS) if (p.re.test(ru)) return ru.replace(p.re, p[lang]);
  return ru;
}

export const API_MESSAGE_KEYS = Object.keys(M);
