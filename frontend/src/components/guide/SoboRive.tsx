// SOBO by Patgrivet (CC BY), loaded from /sobo.riv. This module (and the Rive runtime)
// is loaded lazily so the first page paint never waits for the character.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from '@rive-app/react-canvas';
import wasmUrl from '@rive-app/canvas/rive.wasm?url';
import type { SoboMood } from './GuideProvider';

// Serve the Rive runtime from this site instead of a CDN.
RuntimeLoader.setWasmUrl(wasmUrl);

// Verified in the file: SOBO-Motion-V02 is the transparent animated rig. Its view model has
// mouthOpen (0 closed / 1 open), numState (0 idle, 1 hello, 2 listen, 3 yes, 4 talk) and
// trigState (plays the state change with a little bump).
const ATTEMPTS = [
  { artboard: 'SOBO-Motion-V02', stateMachines: 'State Machine' },
  { artboard: 'SOBO-Design-V02', stateMachines: 'State Machine 1' },
  { artboard: undefined, stateMachines: undefined },
];
const MOOD_STATE: Record<SoboMood, number> = { idle: 0, hello: 1, listen: 2, yes: 3, talk: 4 };

interface Props {
  mood: SoboMood;
  pokes: number;
  levelRef: MutableRefObject<number>;
  onFail: () => void;
  onReady: () => void;
}

function Attempt({ attempt, mood, pokes, levelRef, onError, onReady }: Omit<Props, 'onFail'> & { attempt: number; onError: () => void }) {
  const a = ATTEMPTS[attempt];
  const { rive, RiveComponent } = useRive(
    {
      src: '/sobo.riv',
      artboard: a.artboard,
      stateMachines: a.stateMachines,
      autoplay: true,
      autoBind: true,
      layout: new Layout({ fit: Fit.Contain, alignment: Alignment.BottomCenter }),
      onLoadError: onError,
      onLoad: onReady,
    },
    { useDevicePixelRatio: true },
  );

  // mood -> numState + trigger
  useEffect(() => {
    const vm = rive?.viewModelInstance;
    if (!vm) return;
    const n = vm.number('numState');
    if (n) n.value = MOOD_STATE[mood];
    vm.trigger('trigState')?.trigger();
  }, [rive, mood, pokes]);

  // Lip-sync: the voice's loudness opens and closes the mouth. Hysteresis and a minimum
  // hold time keep it from flickering on every audio frame.
  useEffect(() => {
    const mouth = rive?.viewModelInstance?.number('mouthOpen');
    if (!mouth) return;
    let open = false;
    let changedAt = 0;
    let id = 0;
    const tick = () => {
      const l = levelRef.current;
      const now = performance.now();
      const want = open ? l > 0.12 : l > 0.24;
      if (want !== open && now - changedAt > 70) {
        open = want;
        changedAt = now;
        mouth.value = open ? 1 : 0;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      mouth.value = 0;
    };
  }, [rive, levelRef]);

  return <RiveComponent className="h-full w-full" aria-hidden />;
}

export default function SoboRive({ mood, pokes, levelRef, onFail, onReady }: Props) {
  const [attempt, setAttempt] = useState(0);
  const failed = useRef(false);
  const next = () => {
    if (attempt + 1 < ATTEMPTS.length) setAttempt(attempt + 1);
    else if (!failed.current) {
      failed.current = true;
      onFail();
    }
  };
  return <Attempt key={attempt} attempt={attempt} mood={mood} pokes={pokes} levelRef={levelRef} onError={next} onReady={onReady} />;
}
