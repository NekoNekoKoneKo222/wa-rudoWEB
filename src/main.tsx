import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent iPad / iOS Safari pinch zoom, gesture zoom, and rapid double-tap zoom
if (typeof document !== 'undefined') {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  document.addEventListener('dblclick', preventGesture, { passive: false });

  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('.game-touch-surface, canvas')) {
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 320 && e.touches.length === 0) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false },
  );
}

createRoot(document.getElementById('root')!).render(<App />);
