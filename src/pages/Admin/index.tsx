import { useState } from 'react';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAuth } from '@/hooks/useAuth';
import { PhoneLogin } from '@/components/auth/PhoneLogin';
import { Page } from '@/components/layout/Page';
import { Button, Icon, Tabs } from '@/components/ui';
import { Analytics } from '@/pages/Dashboard/Analytics';
import { PromotionsManager } from '@/pages/Dashboard/Promotions';
import d from '@/pages/Dashboard/dash.module.css';

/** Кабинет администратора платформы: аналитика по всем салонам и мастерам (только с сервером). */
export default function Admin() {
  const { t } = useT();
  const user = useAuth();
  const [city, setCity] = useState<'all' | 'almaty' | 'astana'>('all');
  const [section, setSection] = useState<'analytics' | 'promotions'>('analytics');

  if (!api.analytics.available()) {
    return (
      <Page sand>
        <div className="wrap" style={{ paddingBlock: 32 }}>
          <h1>{t('admin.title')}</h1>
          <p className="muted">{t('an.demoText')}</p>
        </div>
      </Page>
    );
  }
  if (!user?.is_admin) {
    return (
      <Page sand>
        <div className="wrap" style={{ paddingBlock: 32 }}>
          <PhoneLogin title={t('admin.title')} text={user ? t('admin.notAdmin') : t('admin.loginText')} defaultPhone="+77010000001" onDone={() => undefined} />
        </div>
      </Page>
    );
  }
  return (
    <Page sand>
      <div className="wrap">
        <div className={d.head}>
          <h1>{t('admin.title')}</h1>
          <p className={d.demoNote}><Icon name="shield" size={16} /> {t('admin.note')}</p>
        </div>
        <div className={d.toolbar} style={{ justifyContent: 'space-between' }}>
          <Tabs aria-label={t('admin.title')} value={section} onChange={setSection} items={[{ value: 'analytics', label: t('an.title') }, { value: 'promotions', label: t('dash.nav.promotions') }]} />
          <Button variant="ghost" size="sm" onClick={() => api.auth.logout()} leading={<Icon name="user" size={16} />}>{t('auth.logout')}</Button>
        </div>
        {section === 'promotions' ? <PromotionsManager admin /> : (
          <>
        <div className={d.toolbar}>
          <Tabs aria-label={t('auth.city')} value={city} onChange={setCity} items={[
            { value: 'all', label: t('admin.allCities') },
            { value: 'almaty', label: t('city.almaty') },
            { value: 'astana', label: t('city.astana') },
          ]} />
        </div>
        <Analytics scope={{ scope: 'platform', city: city === 'all' ? undefined : city }} links={false} />
          </>
        )}
      </div>
    </Page>
  );
}
