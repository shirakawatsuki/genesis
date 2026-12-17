import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { api } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { PhoneLogin } from '@/components/auth/PhoneLogin';
import { useViewMode } from '@/hooks/useViewMode';
import { Page } from '@/components/layout/Page';
import { Button, ErrorState, Icon, Modal, Skeleton, useToast, type IconName } from '@/components/ui';
import { DashContext, MASTER_COLORS } from './context';
import s from './dash.module.css';

const NAV: Array<{ to: string; key: TKey; icon: IconName; end?: boolean; soon?: boolean; owner?: boolean }> = [
  { to: '/dashboard', key: 'dash.nav.calendar', icon: 'calendar', end: true },
  { to: '/dashboard/bookings', key: 'dash.nav.bookings', icon: 'list' },
  { to: '/dashboard/clients', key: 'dash.nav.clients', icon: 'users' },
  { to: '/dashboard/services', key: 'dash.nav.services', icon: 'scissors' },
  { to: '/dashboard/schedule', key: 'dash.nav.schedule', icon: 'clock' },
  { to: '/dashboard/stats', key: 'dash.nav.stats', icon: 'chart' },
  { to: '/dashboard/promotions', key: 'dash.nav.promotions', icon: 'sparkles', owner: true },
  { to: '/dashboard/ai', key: 'dash.nav.ai', icon: 'sparkles' },
];

export default function DashboardLayout() {
  const user = useAuth();
  // с бэкендом кабинет открывается владельцу салона или частному мастеру (вход по номеру)
  if (api.auth.required && user?.role !== 'owner' && user?.role !== 'master') return <OwnerLogin wrongRole={!!user} />;
  return <Dashboard />;
}

function OwnerLogin({ wrongRole }: { wrongRole: boolean }) {
  const { t } = useT();
  return (
    <Page sand>
      <div className="wrap" style={{ paddingBlock: 32 }}>
        <PhoneLogin
          title={t('auth.dashTitle')}
          text={wrongRole ? t('auth.notOwner') : t('auth.dashText')}
          defaultPhone="+77010000002"
          preferMaster
          onDone={() => undefined}
        />
      </div>
    </Page>
  );
}

function Dashboard() {
  const { t } = useT();
  const toast = useToast();
  const { mode, setMode } = useViewMode();
  const me = useAsync(() => api.business.me(), []);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (mode !== 'master') setMode('master');
  }, [mode, setMode]);

  const value = useMemo(() => {
    if (!me.data) return null;
    const ids = me.data.masters.map((m) => m.id);
    const name = me.data.kind === 'staff' ? `${me.data.masters[0]?.name ?? ''} · ${me.data.salon?.name ?? ''}` : me.data.salon?.name ?? me.data.masters[0]?.name ?? '';
    return { ...me.data, name, colorOf: (id: string) => MASTER_COLORS[Math.max(0, ids.indexOf(id)) % MASTER_COLORS.length], reload: me.reload };
  }, [me.data, me.reload]);

  const reset = async () => {
    await api.business.resetDemo();
    setResetOpen(false);
    toast.show(t('dash.resetDone'), 'success');
    setTimeout(() => window.location.reload(), 400);
  };

  const links = NAV.filter((n) => !n.owner || (value && value.kind !== 'staff')).map((n) => (
    <NavLink key={n.to} to={n.to} end={n.end}>
      <Icon name={n.icon} size={18} /> {t(n.key)}
      {n.soon && <span className={s.soon}>{t('common.soon')}</span>}
    </NavLink>
  ));

  return (
    <Page sand>
      <div className="wrap">
        <div className={s.head}>
          <h1>{t(value?.kind === 'salon' ? 'dash.title' : 'dash.titleMaster')}{value ? ` · ${value.name}` : ''}</h1>
          {value && <p className={s.demoNote}><Icon name="info" size={16} /> {t(!api.auth.required ? 'dash.demo' : value.kind === 'private' ? 'dash.serverMaster' : value.kind === 'staff' ? 'dash.serverStaff' : 'dash.server', { name: value.name })}</p>}
          <nav className={s.mobileNav} aria-label={t('dash.sections')}>{links}</nav>
          <div className={s.mobileReset}>
            {/* с бэкендом данные живут на сервере — сбрасывать нечего, вместо этого выход */}
            {api.auth.required ? <Button variant="link" onClick={() => api.auth.logout()}>{t('auth.logout')}</Button> : <Button variant="link" onClick={() => setResetOpen(true)}>{t('dash.reset')}</Button>}
          </div>
        </div>
        <div className={s.shell}>
          <nav className={s.side} aria-label={t('dash.sections')}>
            {links}
            <div className={s.sideFoot}>
              {api.auth.required ? (
                <Button variant="ghost" size="sm" onClick={() => api.auth.logout()} leading={<Icon name="user" size={16} />}>{t('auth.logout')}</Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)} leading={<Icon name="refresh" size={16} />}>{t('dash.reset')}</Button>
              )}
            </div>
          </nav>
          <div>
            {me.error ? <ErrorState message={me.error.detail} onRetry={me.reload} /> : !value ? <Skeleton h={480} r={18} /> : (
              <DashContext.Provider value={value}>
                <Outlet />
              </DashContext.Provider>
            )}
          </div>
        </div>
      </div>
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title={t('dash.reset')} footer={<><Button variant="ghost" onClick={() => setResetOpen(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={reset}>{t('dash.reset')}</Button></>}>
        <p>{t('dash.resetConfirm')}</p>
      </Modal>
    </Page>
  );
}
