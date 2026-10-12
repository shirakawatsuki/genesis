import { useFavorite } from '@/hooks/useFavorites';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n';
import s from './cards.module.css';
import { cx } from '@/lib/cx';

export function FavoriteButton({ kind, id, name, onPhoto = true }: { kind: 'salon' | 'master'; id: string; name: string; onPhoto?: boolean }) {
  const { active, toggle } = useFavorite(kind, id);
  const { t } = useT();
  return (
    <button
      type="button"
      className={cx(s.fav, onPhoto && s.favOnPhoto, active && s.favActive)}
      aria-pressed={active}
      aria-label={`${active ? t('common.removeFavorite') : t('common.addFavorite')}: ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
    >
      <Icon name="heart" size={20} filled={active} />
    </button>
  );
}
