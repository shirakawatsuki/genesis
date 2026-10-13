import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { ViewModeProvider } from '@/hooks/useViewMode';
import { CityProvider } from '@/hooks/useCity';
import { ToastProvider } from '@/components/ui';
import { AppRoutes } from './routes';

/** Роутер выбирается переменной VITE_ROUTER: browser (по умолчанию), hash (файл без сервера), memory (iframe). */
const ROUTER = import.meta.env?.VITE_ROUTER;
const Router = ROUTER === 'hash' ? HashRouter : ROUTER === 'memory' ? MemoryRouter : BrowserRouter;

export function App() {
  return (
    <CityProvider>
    <I18nProvider>
      <ViewModeProvider>
        <ToastProvider>
          <Router>
            <AppRoutes />
          </Router>
        </ToastProvider>
      </ViewModeProvider>
    </I18nProvider>
    </CityProvider>
  );
}
