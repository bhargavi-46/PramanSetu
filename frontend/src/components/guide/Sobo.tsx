import { Component, lazy, Suspense, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import type { SoboMood } from './GuideProvider';

const SoboRive = lazy(() => import('./SoboRive'));

/** Inline mascot used while the Rive file loads, or if it cannot load at all. */
export function SoboSvg({ levelRef, mood }: { levelRef: MutableRefObject<number>; mood: SoboMood }) {
  const mouth = useRef<SVGEllipseElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      mouth.current?.setAttribute('ry', String(1.5 + levelRef.current * 6));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [levelRef]);
  return (
    <svg viewBox="0 0 100 100" className="sobo-svg h-full w-full" data-mood={mood} aria-hidden>
      <defs>
        <radialGradient id="sobo-body" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#B7E4A8" />
          <stop offset="1" stopColor="#5FA866" />
        </radialGradient>
      </defs>
      <g className="sobo-bob">
        <path d="M50 24c-3-9-12-13-20-10 4 7 11 11 20 10zM50 24c3-9 12-13 20-10-4 7-11 11-20 10z" fill="#6DB66F" />
        <path d="M50 26v-6" stroke="#4E8F55" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="50" cy="60" rx="27" ry="30" fill="url(#sobo-body)" />
        <ellipse cx="39" cy="55" rx="6" ry="7" fill="#3B2416" />
        <ellipse cx="61" cy="55" rx="6" ry="7" fill="#3B2416" />
        <circle cx="41" cy="52.5" r="2" fill="#fff" />
        <circle cx="63" cy="52.5" r="2" fill="#fff" />
        <ellipse cx="33" cy="65" rx="4.5" ry="2.6" fill="#F29B8F" opacity=".7" />
        <ellipse cx="67" cy="65" rx="4.5" ry="2.6" fill="#F29B8F" opacity=".7" />
        <ellipse ref={mouth} cx="50" cy="67" rx="4" ry="1.5" fill="#7A2E24" />
      </g>
    </svg>
  );
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Sobo({ mood, pokes, levelRef }: { mood: SoboMood; pokes: number; levelRef: MutableRefObject<number> }) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const svg = <SoboSvg levelRef={levelRef} mood={mood} />;
  if (failed) return svg;
  return (
    <div className="relative h-full w-full">
      {!ready && <div className="absolute inset-0">{svg}</div>}
      <Boundary fallback={svg}>
        <Suspense fallback={null}>
          <SoboRive mood={mood} pokes={pokes} levelRef={levelRef} onFail={() => setFailed(true)} onReady={() => setReady(true)} />
        </Suspense>
      </Boundary>
    </div>
  );
}
