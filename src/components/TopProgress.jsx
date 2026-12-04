import { useEffect, useState } from 'react';

/**
 * Thin bar along the top of the window while something loads.
 * Shows only after 150 ms (fast loads should feel instant), creeps towards 85 %,
 * then runs to the end and fades when the work is done.
 */
export default function TopProgress({ active }) {
  const [phase, setPhase] = useState('idle'); // idle → run → finish → fade → idle

  useEffect(() => {
    const timers = [];
    const frames = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    if (active) {
      later(() => {
        setPhase('idle');
        // Two frames so the bar restarts from zero before growing.
        frames.push(requestAnimationFrame(() => frames.push(requestAnimationFrame(() => setPhase('run')))));
      }, 150);
    } else {
      later(() => setPhase((p) => (p === 'run' ? 'finish' : p)), 0);
      later(() => setPhase((p) => (p === 'finish' ? 'fade' : p)), 220);
      later(() => setPhase((p) => (p === 'fade' ? 'idle' : p)), 520);
    }
    return () => {
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
    };
  }, [active]);

  return <div className="top-progress" data-phase={phase} aria-hidden="true" />;
}
