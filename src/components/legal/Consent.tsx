import { Link } from 'react-router-dom';
import { useT } from '@/i18n';

/** Строка согласия на обработку данных со ссылкой на политику — при записи и входе */
export function Consent({ text, className }: { text: string; className?: string }) {
  const { t } = useT();
  return (
    <p className={className}>
      {text}{' '}
      <Link to="/privacy" target="_blank" rel="noopener" style={{ color: 'var(--accent-dark)', textDecoration: 'underline', textUnderlineOffset: 2 }}>
        {t('privacy.link')}
      </Link>
    </p>
  );
}
