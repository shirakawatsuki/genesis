import { useT } from '@/i18n';
import { Button } from '@/components/ui';
import s from './NotFound.module.css';

export default function NotFound() {
  const { t } = useT();
  return (
    <div className={`${s.zone} on-dark`}>
      <div className={s.orb} aria-hidden="true" />
      <div className={`wrap ${s.inner}`}>
        <div className={s.code} aria-hidden="true">404</div>
        <h1>{t('notfound.title')}</h1>
        <p>{t('notfound.text')}</p>
        <div className={s.actions}>
          <Button to="/">{t('notfound.home')}</Button>
          <Button to="/catalog" variant="glass">
            {t('notfound.catalog')}
          </Button>
        </div>
      </div>
    </div>
  );
}
