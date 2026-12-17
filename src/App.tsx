import { useCallback, useEffect, useRef, useState } from 'react';
import { DioramaEngine } from './scene/DioramaEngine';
import { ControlDock } from './components/ControlDock';
import type {
  AtmosphereState,
  CameraPreset,
  DioramaPatch,
  PropKind,
  SceneCounts,
} from './types/diorama';

const INITIAL_ATMOSPHERE: AtmosphereState = {
  timeOfDay: 'day',
  weather: 'breezy',
  biome: 'lush',
  windSpeed: 0.35,
  waveHeight: 0.32,
  cloudCover: 0.35,
  fogDensity: 0.12,
  rainIntensity: 0,
  snowIntensity: 0,
  lightningEnabled: false,
  beaconActive: false,
};

const INITIAL_COUNTS: SceneCounts = {
  trees: 13,
  lighthouses: 1,
  boats: 2,
  cottages: 2,
  piers: 1,
  rocks: 4,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DioramaEngine | null>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>(INITIAL_ATMOSPHERE);
  const [counts, setCounts] = useState<SceneCounts>(INITIAL_COUNTS);
  const [placementTool, setPlacementTool] = useState<PropKind | null>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [isInterpreting, setIsInterpreting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new DioramaEngine(mount, {
      onCountsChange: (nextCounts) => setCounts(nextCounts),
      onContextStatusChange: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') {
        setCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPlacementTool(null);
        engineRef.current?.setPlacementTool(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectPlacementTool = useCallback((tool: PropKind | null) => {
    setPlacementTool(tool);
    engineRef.current?.setPlacementTool(tool);
  }, []);

  const handleQuickSpawn = useCallback((kind: PropKind) => {
    engineRef.current?.spawnProps([{ kind, count: 1 }]);
  }, []);

  const handleRemoveKind = useCallback((kind: PropKind) => {
    engineRef.current?.removePropsByKind(kind);
  }, []);

  const handleResetIsland = useCallback(() => {
    engineRef.current?.resetToDefault();
    setAtmosphere(INITIAL_ATMOSPHERE);
    setPlacementTool(null);
    engineRef.current?.setPlacementTool(null);
    setErrorMessage(null);
    setStatusMessage('Restored the starter coastal island.');
  }, []);

  const handleUpdateAtmosphere = useCallback((patch: Partial<AtmosphereState>) => {
    engineRef.current?.updateAtmosphere(patch);
    setAtmosphere((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCameraPreset = useCallback((preset: CameraPreset) => {
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => {
      const next = !prev;
      engineRef.current?.setAutoRotate(next);
      return next;
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    if (!engineRef.current) return;
    const enabled = engineRef.current.audio.toggle();
    setAudioEnabled(enabled);
  }, []);

  const handleSubmitPrompt = useCallback(async (prompt: string) => {
    setIsInterpreting(true);
    setErrorMessage(null);
    try {
      const context = engineRef.current?.getStateSnapshot();
      const res = await fetch('/api/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, context }),
      });

      const data = (await res.json()) as { patch?: DioramaPatch; error?: string };
      if (!res.ok || !data.patch) {
        setErrorMessage(data.error || 'Could not interpret that idea. Please try again.');
        return;
      }

      engineRef.current?.applyPatch(data.patch);
      if (data.patch.atmosphere) {
        setAtmosphere((prev) => ({ ...prev, ...data.patch!.atmosphere }));
      }
      setStatusMessage(data.patch.summary);
    } catch {
      setErrorMessage('Network error while reaching the scene interpreter.');
    } finally {
      setIsInterpreting(false);
    }
  }, []);

  const capitalize = (val: string) => val.charAt(0).toUpperCase() + val.slice(1);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Minimal Top-Left Scene Badge (unboxed metadata with typographic separators, zero pulsing dots) */}
      <header className="fixed top-4 left-4 z-10 pointer-events-none select-none">
        <div className="px-3.5 py-2.5 rounded-xl bg-[rgba(10,17,28,0.82)] border border-white/12">
          <h1 className="font-display text-lg font-semibold tracking-tight text-white leading-none">
            Islecraft
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono-tabular">
            <span>{capitalize(atmosphere.timeOfDay)}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{capitalize(atmosphere.weather)}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{counts.trees} Trees</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{counts.lighthouses} {counts.lighthouses === 1 ? 'Lighthouse' : 'Lighthouses'}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{counts.boats} {counts.boats === 1 ? 'Boat' : 'Boats'}</span>
          </div>
        </div>
      </header>

      {/* Graceful WebGL context-lost fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-6">
          <div className="max-w-md rounded-xl bg-slate-900 border border-white/15 p-6 text-center">
            <h2 className="font-display text-lg font-semibold text-white">3D Viewport Paused</h2>
            <p className="mt-2 text-sm text-slate-300">
              WebGL rendering context was interrupted by the browser. Reload the page to restore the diorama.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        atmosphere={atmosphere}
        counts={counts}
        placementTool={placementTool}
        onSelectPlacementTool={handleSelectPlacementTool}
        onQuickSpawn={handleQuickSpawn}
        onRemoveKind={handleRemoveKind}
        onResetIsland={handleResetIsland}
        onUpdateAtmosphere={handleUpdateAtmosphere}
        onSelectCameraPreset={handleSelectCameraPreset}
        autoRotate={autoRotate}
        onToggleAutoRotate={handleToggleAutoRotate}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onSubmitPrompt={handleSubmitPrompt}
        isInterpreting={isInterpreting}
        statusMessage={statusMessage}
        errorMessage={errorMessage}
        onDismissNotice={() => {
          setStatusMessage(null);
          setErrorMessage(null);
        }}
      />
    </div>
  );
}
