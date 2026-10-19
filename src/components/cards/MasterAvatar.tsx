import type { Master } from '@/types';
import { Portrait, type HairStyle } from '@/components/ui';

/** Портрет мастера: у барберов — короткая стрижка, у остальных — причёска по seed */
export function MasterAvatar({ master, size = 48 }: { master: Pick<Master, 'id' | 'name' | 'categories'>; size?: number }) {
  const style: HairStyle | undefined = master.categories[0] === 'barber' ? 'fade' : undefined;
  return <Portrait seed={master.id} style={style} size={size} />;
}
