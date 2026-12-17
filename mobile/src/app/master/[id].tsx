import { useLocalSearchParams } from 'expo-router';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { loc } from '@/lib/format';
import { useAsync } from '@/lib/useAsync';
import { ProviderPage } from '@/components/Provider';

export default function MasterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lang } = useT();
  const q = useAsync(async () => {
    const d = await api.master(id);
    return { salon: d.salon, masters: [d.master], services: d.services, title: d.master.name, subtitle: [loc(d.master.role, lang), d.master.address].filter(Boolean).join(' · ') };
  }, [id, lang]);
  return <ProviderPage q={q} onlyMaster={id} />;
}
