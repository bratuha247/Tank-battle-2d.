import { useEffect, useRef } from 'react';
import '../www/style.css';
// @ts-ignore — vanilla JS module shared directly with Capacitor www/ webDir
import { bootTankBattleGame } from '../www/main.js';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const cleanup = bootTankBattleGame(el);
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, []);

  return <div ref={mountRef} className="w-screen h-screen overflow-hidden" />;
}
