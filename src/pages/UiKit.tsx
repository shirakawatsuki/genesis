import { useState } from 'react';
import s from './UiKit.module.css';
import { useT } from '@/i18n';
import {
  Avatar, Badge, Button, Card, Chip, EmptyState, Icon, InlineError, Input, Modal, PhoneInput, PhotoBox,
  Rating, Select, Skeleton, Stars, Stepper, Switch, Tabs, useToast,
} from '@/components/ui';
import { validateKzPhone } from '@/lib/phone';
import { CategoryIcon } from '@/components/icons';
import { api } from '@/api';

const SWATCHES = [
  ['--bg-black', '#070B16'], ['--navy-deep', '#1E2A47'], ['--navy-mid', '#33456C'], ['--navy-soft', '#4A5D89'],
  ['--glow-a', '#3E7BFA'], ['--glow-b', '#7C5CFF'], ['--accent-dark', '#3560C4'], ['--sand', '#F6F2EA'],
  ['--sand-dark', '#EDE6D7'], ['--cream', '#FBF9F5'], ['--line', '#E1DACB'], ['--ink', '#1B2233'],
];

export default function UiKit() {
  const { t } = useT();
  const toast = useToast();
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');
  const [chip, setChip] = useState('hair');
  const [sw, setSw] = useState(true);
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const phoneErr = touched ? validateKzPhone(phone) : null;

  return (
    <>
      <div className={`${s.hero} on-dark`}>
        <div className="wrap">
          <h1>{t('uikit.title')}</h1>
          <p>{t('uikit.text')}</p>
          <div className={s.glassRow}>
            {['Бесплатно', 'Мастер', 'Салон'].map((n, i) => (
              <Card key={n} variant="glass" featured={i === 1} interactive>
                <Badge tone={i === 1 ? 'gradient' : 'glass'}>{i === 1 ? 'Популярный' : 'Тариф'}</Badge>
                <h3 style={{ marginTop: 12 }}>{n}</h3>
                <p style={{ color: 'var(--muted-on-dark)', fontSize: 14, marginTop: 6 }}>Стеклянная карточка на тёмном hero</p>
              </Card>
            ))}
          </div>
          <div className={s.row} style={{ marginTop: 24 }}>
            <Button>Primary</Button>
            <Button variant="glass">Glass</Button>
            <Switch dark checked={sw} onChange={setSw} label="Switch на тёмном" />
          </div>
        </div>
      </div>

      <div className="wrap">
        <section className={s.block}>
          <h2>Цвета</h2>
          <div className={s.swatches}>
            {SWATCHES.map(([n, v]) => (
              <div key={n} className={s.swatch}>
                <div style={{ background: `var(${n})` }} />
                <span>{n}</span>
                <small>{v}</small>
              </div>
            ))}
            <div className={s.swatch}>
              <div style={{ background: 'var(--gradient)' }} />
              <span>--gradient</span>
              <small>3E7BFA → 7C5CFF</small>
            </div>
          </div>
        </section>

        <section className={s.block}>
          <h2>Иконки категорий</h2>
          <p className="muted" style={{ marginBottom: 16 }}>24×24, линия 1.75, скруглённые концы — src/components/icons</p>
          <div className={s.row}>
            {api.meta.categories().map((c) => (
              <span key={c.id} style={{ width: 64, height: 64, borderRadius: 18, display: 'grid', placeItems: 'center', color: '#fff', background: `linear-gradient(150deg, ${c.gradient[0]}, ${c.gradient[1]})` }} title={c.id}>
                <CategoryIcon category={c.id} size={36} strokeWidth={1.6} />
              </span>
            ))}
          </div>
          <div className={s.row} style={{ marginTop: 14, color: 'var(--navy-deep)' }}>
            {api.meta.categories().map((c) => <CategoryIcon key={c.id} category={c.id} size={22} />)}
          </div>
        </section>

        <section className={`${s.block} ${s.type}`}>
          <h2>Типографика</h2>
          <h1>Fraunces — заголовок H1</h1>
          <h3>Fraunces — заголовок H3</h3>
          <p>Manrope — основной текст интерфейса. 15–16px, межстрочный 1.5.</p>
          <p className="muted">Вторичный текст --ink-soft с контрастом AA.</p>
        </section>

        <section className={s.block}>
          <h2>Кнопки</h2>
          <div className={s.row}>
            <Button>Записаться</Button>
            <Button variant="dark">Dark</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Отменить</Button>
            <Button variant="link">Ссылка</Button>
            <Button loading>Загрузка</Button>
            <Button size="sm" leading={<Icon name="map" size={16} />}>Small</Button>
            <Button size="lg" trailing={<Icon name="arrowRight" size={18} />}>Large</Button>
            <Button variant="secondary" iconOnly aria-label="Избранное"><Icon name="heart" /></Button>
          </div>
        </section>

        <section className={s.block}>
          <h2>Бейджи, чипы, рейтинг</h2>
          <div className={s.row}>
            <Badge>Нейтральный</Badge>
            <Badge tone="accent">Частный мастер</Badge>
            <Badge tone="success" dot>Подтверждена</Badge>
            <Badge tone="warning" dot>Давно не был</Badge>
            <Badge tone="danger" dot>Не пришёл</Badge>
            <Badge tone="dark">Премиум</Badge>
            <Badge tone="gradient">Свободно сегодня</Badge>
            <Rating value={4.8} count={124} />
            <Stars value={4} />
          </div>
          <div className={s.row} style={{ marginTop: 16 }}>
            {['hair', 'nails', 'brows', 'barber'].map((c) => (
              <Chip key={c} selected={chip === c} onClick={() => setChip(c)}>
                {t(`cat.${c}` as 'cat.hair')}
              </Chip>
            ))}
            <Chip removable onClick={() => toast.show('Фильтр снят')}>Медеуский</Chip>
          </div>
        </section>

        <section className={s.block}>
          <h2>Поля ввода</h2>
          <div className={s.formGrid}>
            <Input label="Имя" placeholder="Как к вам обращаться" />
            <PhoneInput
              label="Телефон"
              value={phone}
              onChange={setPhone}
              onBlur={() => setTouched(true)}
              hint="Формат +7 (7XX) XXX-XX-XX"
              error={phoneErr === 'required' ? 'Укажите телефон' : phoneErr === 'incomplete' ? 'Номер неполный' : phoneErr === 'operator' ? 'Код оператора КЗ начинается с 7' : null}
            />
            <Select label="Район" defaultValue="">
              <option value="">Любой район</option>
              <option>Медеуский</option>
              <option>Бостандыкский</option>
            </Select>
            <Input label="Поиск" icon="search" placeholder="Услуга или салон" />
            <div style={{ alignSelf: 'end' }}>
              <Switch checked={sw} onChange={setSw} label="Есть окно сегодня" />
            </div>
            <InlineError>Это время только что заняли. Выберите другое окно.</InlineError>
          </div>
        </section>

        <section className={s.block}>
          <h2>Табы, степпер, модалка, тост</h2>
          <Tabs
            aria-label="Пример"
            value={tab}
            onChange={setTab}
            items={[{ value: 'a', label: 'Предстоящие', badge: 2 }, { value: 'b', label: 'Прошедшие' }, { value: 'c', label: 'Избранное' }]}
          />
          <div style={{ margin: '20px 0' }}>
            <Tabs aria-label="Пример 2" variant="underline" value={tab} onChange={setTab} items={[{ value: 'a', label: 'Услуги' }, { value: 'b', label: 'Мастера' }, { value: 'c', label: 'Отзывы' }]} />
          </div>
          <Stepper label="Шаги" steps={['Услуга', 'Мастер', 'Время', 'Контакты', 'Предоплата']} current={2} />
          <div className={s.row} style={{ marginTop: 24 }}>
            <Button variant="dark" onClick={() => setOpen(true)}>Открыть модалку</Button>
            <Button variant="secondary" onClick={() => toast.show('Запись подтверждена', 'success')}>Показать тост</Button>
            <Button variant="secondary" onClick={() => toast.show('Слот уже занят', 'error')}>Тост-ошибка</Button>
          </div>
          <Modal open={open} onClose={() => setOpen(false)} title="Отменить запись?" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Нет</Button><Button variant="danger" onClick={() => setOpen(false)}>Да, отменить</Button></>}>
            <p className="muted">Депозит вернётся, если до визита больше 3 часов. На мобилке модалка выезжает шторкой снизу.</p>
          </Modal>
        </section>

        <section className={s.block}>
          <h2>Фото-заглушки и скелетоны</h2>
          <div className={s.cards}>
            <PhotoBox name="Studio Aurora" photo={{ id: '1', url: null, gradient: ['#3E7BFA', '#7C5CFF'], caption: { ru: 'Зал', kk: 'Зал', en: 'Main hall' } }} rounded={16} />
            <PhotoBox name="Асель Нурлановна" photo={{ id: '2', url: null, gradient: ['#D98BA6', '#7C5CFF'], caption: { ru: 'Портфолио', kk: 'Портфолио', en: 'Portfolio' } }} rounded={16} />
            <Card padded>
              <div className={s.row}><Avatar name="Мадина Р." size={48} /><Avatar name="Диас Т." size={48} /><Avatar name="Жанна" size={48} /></div>
            </Card>
            <Card>
              <Skeleton h={120} r={12} />
              <Skeleton h={18} w="70%" style={{ marginTop: 12 }} />
              <Skeleton h={14} w="40%" style={{ marginTop: 8 }} />
            </Card>
          </div>
          <EmptyState title="Ничего не нашлось" text="Попробуйте убрать часть фильтров или выбрать другой район." actions={<Button variant="dark">Сбросить фильтры</Button>} />
        </section>
      </div>
    </>
  );
}
