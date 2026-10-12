import { useCallback, useEffect, useState } from 'react';
import { api, type FavoriteKind } from '@/api';
import { useToast } from '@/components/ui';
import { useT } from '@/i18n';

/** Состояние «сердечка» для салона/мастера, синхронизированное между всеми карточками */
export function useFavorite(kind: FavoriteKind, id: string) {
  const read = () => {
    const s = api.favorites.snapshot();
    return (kind === 'salon' ? s.salon_ids : s.master_ids).includes(id);
  };
  const [active, setActive] = useState(read);
  const toast = useToast();
  const { t } = useT();

  useEffect(() => {
    setActive(read());
    return api.favorites.subscribe((s) => setActive((kind === 'salon' ? s.salon_ids : s.master_ids).includes(id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  const toggle = useCallback(async () => {
    const next = await api.favorites.toggle(kind, id);
    toast.show(next ? t('fav.added') : t('fav.removed'), 'success');
  }, [kind, id, toast, t]);

  return { active, toggle };
}
