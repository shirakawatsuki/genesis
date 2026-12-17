import { useLocalSearchParams } from 'expo-router';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { ProviderPage } from '@/components/Provider';

export default function SalonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useAsync(async () => {
    const d = await api.salon(id);
    return { ...d, title: d.salon.name, subtitle: d.salon.address };
  }, [id]);
  return <ProviderPage q={q} />;
}
