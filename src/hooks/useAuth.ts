import { useEffect, useState } from 'react';
import { api, type AuthUser } from '@/api';

/** Текущий пользователь (вход по номеру — только в режиме с бэкендом) */
export function useAuth(): AuthUser | null {
  const [user, setUser] = useState<AuthUser | null>(() => api.auth.user());
  useEffect(() => api.auth.subscribe(setUser), []);
  return user;
}
