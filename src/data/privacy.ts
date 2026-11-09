/**
 * Текст «Политики конфиденциальности» на трёх языках. Длинные абзацы держим здесь, а не в словарях i18n:
 * это документ, а не строки интерфейса. Меняя смысл, правьте все три языка.
 */
import type { Lang } from '@/i18n';

export interface PrivacySection {
  h: string;
  p?: string[];
  list?: string[];
}

export interface PrivacyDoc {
  updated: string;
  lead: string;
  sections: PrivacySection[];
}

const ru: PrivacyDoc = {
  updated: 'Редакция от 9 ноября 2026 г.',
  lead: 'Genesis — учебный проект. Здесь простыми словами описано, какие данные о вас собирает сайт, зачем и как их удалить. Документ составлен с учётом Закона Республики Казахстан «О персональных данных и их защите».',
  sections: [
    {
      h: 'Какие данные мы собираем',
      list: [
        'Имя и номер телефона — когда вы записываетесь или входите по коду.',
        'Данные записи: услуга, мастер, время, комментарий и фото-пример, если вы их добавили.',
        'Статус предоплаты и способ оплаты (Kaspi QR или карта). Номер карты мы не получаем и не храним.',
        'Избранные салоны и мастера.',
        'Сообщения ИИ-помощнику — только на время диалога.',
      ],
    },
    {
      h: 'Зачем они нужны',
      list: [
        'Чтобы салон или мастер знали, кто придёт, и могли связаться с вами.',
        'Чтобы отправлять код входа и напоминания о записи.',
        'Чтобы показать ваши записи, перенос, отмену и возврат предоплаты.',
      ],
      p: ['Мы не продаём данные, не показываем рекламу и не публикуем ваш номер.'],
    },
    {
      h: 'Кто видит ваши данные',
      list: [
        'Только тот салон или частный мастер, к которому вы записались, — и только по этой записи.',
        'Вы сами — в разделе «Мои записи» после входа по номеру или по секретной ссылке записи.',
        'ИИ-помощник получает текст вашего сообщения, чтобы подобрать окно. Номер телефона в запрос не передаётся.',
      ],
    },
    {
      h: 'Как мы их защищаем',
      list: [
        'Коды входа и токены хранятся только в виде хэшей — даже при утечке базы ими не воспользоваться.',
        'Код живёт 5 минут, на ввод — 5 попыток.',
        'Чужую запись открыть нельзя: сервер проверяет владельца при каждом запросе.',
        'Соединение с сайтом шифруется (HTTPS).',
      ],
    },
    {
      h: 'Сколько храним',
      list: [
        'Просроченные коды и сессии удаляются автоматически.',
        'Сессия входа действует 30 дней, после выхода — сразу удаляется.',
        'Записи хранятся, пока вы не удалите аккаунт.',
      ],
    },
    {
      h: 'Ваши права',
      p: ['Вы можете в любой момент посмотреть свои записи, отменить их и удалить аккаунт: «Мои записи» → «Удалить мои данные». Мы удалим аккаунт, избранное и коды, а в прошедших записях заменим имя, телефон, комментарий и фото обезличенными значениями — салону останется только факт визита для учёта.'],
    },
    {
      h: 'Согласие',
      p: ['Нажимая «Далее» при записи или «Получить код» при входе, вы соглашаетесь на обработку указанных данных для этих целей. Согласие можно отозвать, удалив аккаунт.'],
    },
    {
      h: 'Демо-режим',
      p: ['Сейчас сайт работает как демонстрация: салоны, мастера и отзывы вымышленные, деньги не списываются, SMS не отправляются. В версии без сервера данные хранятся только в вашем браузере. Для реального запуска данные будут храниться на серверах в Казахстане.'],
    },
  ],
};

const kk: PrivacyDoc = {
  updated: '2026 жылғы 9 қарашадағы редакция.',
  lead: 'Genesis — оқу жобасы. Мұнда сайт сіз туралы қандай деректерді жинайтыны, не үшін және оларды қалай жоюға болатыны қарапайым тілмен жазылған. Құжат Қазақстан Республикасының «Дербес деректер және оларды қорғау туралы» Заңын ескеріп жасалған.',
  sections: [
    {
      h: 'Қандай деректер жинаймыз',
      list: [
        'Аты мен телефон нөмірі — жазылғанда немесе кодпен кіргенде.',
        'Жазылу деректері: қызмет, шебер, уақыт, пікір және қосқан болсаңыз — үлгі фото.',
        'Алдын ала төлем мәртебесі және төлем тәсілі (Kaspi QR немесе карта). Карта нөмірін алмаймыз және сақтамаймыз.',
        'Таңдаулы салондар мен шеберлер.',
        'ЖИ-көмекшіге жазған хабарламалар — тек диалог кезінде.',
      ],
    },
    {
      h: 'Не үшін керек',
      list: [
        'Салон немесе шебер кім келетінін біліп, сізбен байланыса алуы үшін.',
        'Кіру кодын және жазылу туралы еске салғыштарды жіберу үшін.',
        'Жазылуларыңызды, ауыстыруды, бас тартуды және алдын ала төлемді қайтаруды көрсету үшін.',
      ],
      p: ['Деректерді сатпаймыз, жарнама көрсетпейміз және нөміріңізді жарияламаймыз.'],
    },
    {
      h: 'Деректерді кім көреді',
      list: [
        'Тек сіз жазылған салон немесе жеке шебер — және тек осы жазылу бойынша.',
        'Сіз өзіңіз — нөмір арқылы кіргеннен кейін «Менің жазылуларым» бөлімінде немесе жазылудың құпия сілтемесі арқылы.',
        'ЖИ-көмекші уақыт таңдау үшін хабарламаңыздың мәтінін алады. Телефон нөмірі сұрауға берілмейді.',
      ],
    },
    {
      h: 'Қалай қорғаймыз',
      list: [
        'Кіру кодтары мен токендер тек хэш түрінде сақталады — база тарап кетсе де, оларды пайдалану мүмкін емес.',
        'Код 5 минут жарамды, енгізуге 5 мүмкіндік.',
        'Басқа біреудің жазылуын ашу мүмкін емес: сервер әр сұрауда иесін тексереді.',
        'Сайтпен байланыс шифрланады (HTTPS).',
      ],
    },
    {
      h: 'Қанша уақыт сақтаймыз',
      list: [
        'Мерзімі өткен кодтар мен сессиялар автоматты түрде жойылады.',
        'Кіру сессиясы 30 күн жарамды, шыққаннан кейін бірден жойылады.',
        'Жазылулар аккаунтты жойғанша сақталады.',
      ],
    },
    {
      h: 'Сіздің құқықтарыңыз',
      p: ['Кез келген уақытта жазылуларыңызды көріп, бас тартып, аккаунтты жоя аласыз: «Менің жазылуларым» → «Деректерімді жою». Аккаунт, таңдаулылар мен кодтар жойылады, ал өткен жазылулардағы аты, телефоны, пікірі мен фотосы иесіз мәндерге ауыстырылады — салонға тек есеп үшін келу фактісі қалады.'],
    },
    {
      h: 'Келісім',
      p: ['Жазылғанда «Әрі қарай» немесе кіргенде «Код алу» батырмасын басу арқылы көрсетілген деректерді осы мақсаттарда өңдеуге келісесіз. Келісімді аккаунтты жою арқылы қайтарып алуға болады.'],
    },
    {
      h: 'Демо режимі',
      p: ['Қазір сайт демонстрация ретінде жұмыс істейді: салондар, шеберлер мен пікірлер ойдан алынған, ақша есептен шығарылмайды, SMS жіберілмейді. Серверсіз нұсқада деректер тек браузеріңізде сақталады. Нақты іске қосқанда деректер Қазақстандағы серверлерде сақталады.'],
    },
  ],
};

const en: PrivacyDoc = {
  updated: 'Version of 9 November 2026.',
  lead: 'Genesis is a university project. This page explains in plain words what data the site collects about you, why, and how to delete it. It follows the Law of the Republic of Kazakhstan “On Personal Data and Its Protection”.',
  sections: [
    {
      h: 'What we collect',
      list: [
        'Your name and phone number — when you book or sign in with a code.',
        'Booking details: service, specialist, time, and the comment and reference photo if you add them.',
        'Prepayment status and method (Kaspi QR or card). We never receive or store card numbers.',
        'Your favourite salons and specialists.',
        'Messages to the AI assistant — only for the duration of the chat.',
      ],
    },
    {
      h: 'Why we need it',
      list: [
        'So the salon or specialist knows who is coming and can contact you.',
        'To send sign-in codes and booking reminders.',
        'To show your bookings and handle rescheduling, cancellation and deposit refunds.',
      ],
      p: ['We do not sell data, show ads or publish your number.'],
    },
    {
      h: 'Who can see it',
      list: [
        'Only the salon or independent specialist you booked with — and only for that booking.',
        'You — in “My bookings” after signing in with your number, or via the booking’s secret link.',
        'The AI assistant receives the text of your message to find a slot. Your phone number is not sent.',
      ],
    },
    {
      h: 'How we protect it',
      list: [
        'Sign-in codes and tokens are stored only as hashes, useless even if the database leaks.',
        'A code is valid for 5 minutes, with 5 attempts.',
        'Nobody can open someone else’s booking: the server checks the owner on every request.',
        'The connection to the site is encrypted (HTTPS).',
      ],
    },
    {
      h: 'How long we keep it',
      list: [
        'Expired codes and sessions are deleted automatically.',
        'A sign-in session lasts 30 days and is deleted as soon as you sign out.',
        'Bookings are kept until you delete your account.',
      ],
    },
    {
      h: 'Your rights',
      p: ['At any time you can view and cancel your bookings and delete your account: “My bookings” → “Delete my data”. We delete the account, favourites and codes, and replace the name, phone, comment and photos in past bookings with anonymous values — the salon keeps only the fact of the visit for its records.'],
    },
    {
      h: 'Consent',
      p: ['By tapping “Next” when booking or “Get code” when signing in, you agree to the processing of this data for these purposes. You can withdraw consent by deleting your account.'],
    },
    {
      h: 'Demo mode',
      p: ['The site currently runs as a demo: salons, specialists and reviews are fictional, no money is charged and no SMS is sent. In the serverless version your data stays only in your browser. For a real launch the data will be stored on servers in Kazakhstan.'],
    },
  ],
};

export const PRIVACY: Record<Lang, PrivacyDoc> = { ru, kk, en };
