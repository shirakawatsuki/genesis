import { Link } from 'react-router-dom';
import s from './Footer.module.css';
import { useT } from '@/i18n';
import { useCityPath } from '@/hooks/useCity';

export function Footer() {
  const { t } = useT();
  const cp = useCityPath();
  return (
    <footer className={`${s.footer} on-dark`}>
      <div className="wrap">
        <div className={s.grid}>
          <div>
            <Link to={cp('/')} className={s.logo}>
              Genesis
            </Link>
            <p className={s.about}>{t('footer.about')}</p>
            <div className={s.qr}>
              <img src={`${import.meta.env.BASE_URL}qr-site.svg`} width={96} height={96} alt={t('footer.qr')} />
              <span>{t('footer.qr')}</span>
            </div>
          </div>
          <div>
            <h2>{t('footer.clients')}</h2>
            <ul>
              <li><Link to={cp('/catalog')}>{t('nav.catalog')}</Link></li>
              <li><Link to={cp('/map')}>{t('nav.map')}</Link></li>
              <li><Link to={cp('/promotions')}>{t('dash.nav.promotions')}</Link></li>
              <li><Link to="/me">{t('nav.bookings')}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{t('footer.business')}</h2>
            <ul>
              <li><Link to="/business">{t('nav.business')}</Link></li>
              <li><Link to="/business#tariffs">{t('footer.tariffs')}</Link></li>
              <li><Link to="/dashboard">{t('nav.dashboard')}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{t('footer.project')}</h2>
            <ul>
              <li><Link to="/privacy">{t('footer.privacy')}</Link></li>
              <li><Link to="/ui">{t('footer.uikit')}</Link></li>
              <li><span>{t('footer.api')}</span></li>
              <li><span>{t('footer.city')}</span></li>
            </ul>
          </div>
        </div>
        <div className={s.bottom}>
          <span>{t('footer.rights')}</span>
          <span>Fraunces · Manrope · 2GIS</span>
        </div>
      </div>
    </footer>
  );
}
