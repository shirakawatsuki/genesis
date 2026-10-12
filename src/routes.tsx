import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui';
import NotFound from '@/pages/NotFound';
import Home from '@/pages/Home';

const Catalog = lazy(() => import('@/pages/Catalog'));
const MapPage = lazy(() => import('@/pages/MapPage'));
const SalonPage = lazy(() => import('@/pages/SalonPage'));
const MasterPage = lazy(() => import('@/pages/MasterPage'));
const BookingPage = lazy(() => import('@/pages/BookingPage'));
const ClientCabinet = lazy(() => import('@/pages/ClientCabinet'));
const Business = lazy(() => import('@/pages/Business'));
const UiKit = lazy(() => import('@/pages/UiKit'));

const wrap = (node: ReactNode) => <Suspense fallback={<div style={{ paddingTop: 140 }}><Spinner /></div>}>{node}</Suspense>;

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Home />} />
        <Route path="catalog" element={wrap(<Catalog />)} />
        <Route path="map" element={wrap(<MapPage />)} />
        <Route path="salon/:id" element={wrap(<SalonPage />)} />
        <Route path="master/:id" element={wrap(<MasterPage />)} />
        <Route path="book" element={wrap(<BookingPage />)} />
        <Route path="me" element={wrap(<ClientCabinet />)} />
        <Route path="business" element={wrap(<Business />)} />
        <Route path="ui" element={wrap(<UiKit />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
