import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { CityGate, RootRedirect } from '@/components/layout/CityGate';
import { Spinner } from '@/components/ui';
import NotFound from '@/pages/NotFound';
import Home from '@/pages/Home';

const Catalog = lazy(() => import('@/pages/Catalog'));
const MapPage = lazy(() => import('@/pages/MapPage'));
const SalonPage = lazy(() => import('@/pages/SalonPage'));
const MasterPage = lazy(() => import('@/pages/MasterPage'));
const BookingPage = lazy(() => import('@/pages/BookingPage'));
const PhotoSearch = lazy(() => import('@/pages/PhotoSearch'));
const ClientCabinet = lazy(() => import('@/pages/ClientCabinet'));
const Business = lazy(() => import('@/pages/Business'));
const DashboardLayout = lazy(() => import('@/pages/Dashboard/Layout'));
const DashCalendar = lazy(() => import('@/pages/Dashboard/Calendar'));
const DashBookings = lazy(() => import('@/pages/Dashboard/Bookings'));
const DashClients = lazy(() => import('@/pages/Dashboard/Clients'));
const DashServices = lazy(() => import('@/pages/Dashboard/Services'));
const DashSchedule = lazy(() => import('@/pages/Dashboard/Schedule'));
const DashStats = lazy(() => import('@/pages/Dashboard/Stats'));
const DashPromotions = lazy(() => import('@/pages/Dashboard/Promotions'));
const PromotionsPublic = lazy(() => import('@/pages/Promotions'));
const DashAi = lazy(() => import('@/pages/Dashboard/AiAdmin'));
const Admin = lazy(() => import('@/pages/Admin'));
const UiKit = lazy(() => import('@/pages/UiKit'));
const Privacy = lazy(() => import('@/pages/Privacy'));

const wrap = (node: ReactNode) => <Suspense fallback={<div style={{ paddingTop: 140 }}><Spinner /></div>}>{node}</Suspense>;

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<RootRedirect />} />
        {/* Клиентские страницы — с городом в URL: /almaty/catalog, /astana/salon/:id */}
        <Route path=":city" element={<CityGate />}>
          <Route index element={<Home />} />
          <Route path="catalog" element={wrap(<Catalog />)} />
          <Route path="map" element={wrap(<MapPage />)} />
          <Route path="salon/:id" element={wrap(<SalonPage />)} />
          <Route path="master/:id" element={wrap(<MasterPage />)} />
          <Route path="book" element={wrap(<BookingPage />)} />
          <Route path="promotions" element={wrap(<PromotionsPublic />)} />
          <Route path="photo-search" element={wrap(<PhotoSearch />)} />
          <Route path="*" element={<NotFound />} />
        </Route>
        {/* Не зависят от города */}
        <Route path="me" element={wrap(<ClientCabinet />)} />
        <Route path="business" element={wrap(<Business />)} />
        <Route path="dashboard" element={wrap(<DashboardLayout />)}>
          <Route index element={wrap(<DashCalendar />)} />
          <Route path="bookings" element={wrap(<DashBookings />)} />
          <Route path="clients" element={wrap(<DashClients />)} />
          <Route path="services" element={wrap(<DashServices />)} />
          <Route path="schedule" element={wrap(<DashSchedule />)} />
          <Route path="stats" element={wrap(<DashStats />)} />
          <Route path="promotions" element={wrap(<DashPromotions />)} />
          <Route path="ai" element={wrap(<DashAi />)} />
        </Route>
        <Route path="admin" element={wrap(<Admin />)} />
        <Route path="ui" element={wrap(<UiKit />)} />
        <Route path="privacy" element={wrap(<Privacy />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
