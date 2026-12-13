import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { HudOverlay } from './components/HudOverlay';
import { AdminPanel } from './components/AdminPanel';

const params = new URLSearchParams(window.location.search);
const roomId = params.get('room') ?? params.get('roomId') ?? 'default';
const pathname = window.location.pathname;

const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
const isUltRoute = pathname === '/ult-history';
const isSummaryRoute = pathname === '/summary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isAdminRoute ? (
      <AdminPanel initialRoomId={roomId} />
    ) : isUltRoute ? (
      <HudOverlay roomId={roomId} forcedScene="ult_history" />
    ) : isSummaryRoute ? (
      <HudOverlay roomId={roomId} forcedScene="match_summary" />
    ) : (
      <HudOverlay roomId={roomId} />
    )}
  </StrictMode>
);
