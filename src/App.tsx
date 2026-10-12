import { BrowserRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { ViewModeProvider } from '@/hooks/useViewMode';
import { ToastProvider } from '@/components/ui';
import { AppRoutes } from './routes';

export function App() {
  return (
    <I18nProvider>
      <ViewModeProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </ViewModeProvider>
    </I18nProvider>
  );
}
