import { useT } from '@/i18n';
import { PRIVACY } from '@/data/privacy';
import { Page } from '@/components/layout/Page';
import { Button, Icon } from '@/components/ui';
import s from './Privacy.module.css';

export default function Privacy() {
  const { t, lang } = useT();
  const doc = PRIVACY[lang] ?? PRIVACY.ru;
  return (
    <Page sand>
      <div className={`wrap ${s.wrap}`}>
        <span className={s.eyebrow}><Icon name="shield" size={16} /> {t('privacy.eyebrow')}</span>
        <h1>{t('privacy.title')}</h1>
        <p className={s.updated}>{doc.updated}</p>
        <p className={s.lead}>{doc.lead}</p>
        <ol className={s.sections}>
          {doc.sections.map((sec, i) => (
            <li key={i} className={s.card}>
              <h2><span className={s.num} aria-hidden="true">{i + 1}</span>{sec.h}</h2>
              {sec.list && <ul className={s.list}>{sec.list.map((x) => <li key={x}>{x}</li>)}</ul>}
              {sec.p?.map((x) => <p key={x}>{x}</p>)}
            </li>
          ))}
        </ol>
        <div className={s.cta}>
          <div>
            <h2>{t('privacy.deleteTitle')}</h2>
            <p>{t('privacy.deleteText')}</p>
          </div>
          <Button to="/me" variant="glass">{t('privacy.toMe')}</Button>
        </div>
      </div>
    </Page>
  );
}
