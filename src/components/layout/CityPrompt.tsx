import { useLocation, useNavigate } from 'react-router-dom';
import { useT } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { Button, Icon } from '@/components/ui';
import { switchCityPath } from './CitySwitcher';
import s from './CityPrompt.module.css';

/** «Ваш город — Алматы?» при первом визите: только на главной, в потоке страницы под шапкой; после ответа скрывается */
export function CityPrompt() {
  const { t } = useT();
  const { city, confirmed, confirm, setCity } = useCity();
  const loc = useLocation();
  const navigate = useNavigate();
  if (confirmed) return null;
  const other = city === 'almaty' ? 'astana' : 'almaty';
  return (
    <section className={s.prompt} aria-live="polite" aria-label={t("city.label")}>
      <Icon name="pin" size={18} />
      <span>{t('city.prompt')}</span>
      <div className={s.actions}>
        <Button size="sm" onClick={confirm}>{t('city.prompt.yes')}</Button>
        <Button
          size="sm"
          variant="glass"
          onClick={() => {
            setCity(other);
            const next = switchCityPath(loc.pathname, loc.search, other);
            if (next) navigate(next);
          }}
        >
          {t('city.prompt.change')}
        </Button>
      </div>
    </section>
  );
}
