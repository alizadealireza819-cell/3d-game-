import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Crosshair,
  Loader2,
  MousePointerClick,
  RotateCcw,
  Send,
  Snowflake,
  Sparkles,
  Sun,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AtmosphereState,
  BiomeTint,
  CameraPreset,
  PropKind,
  SceneCounts,
  TimeOfDayPreset,
  WeatherCondition,
} from '../types/diorama';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  atmosphere: AtmosphereState;
  counts: SceneCounts;
  placementTool: PropKind | null;
  onSelectPlacementTool: (tool: PropKind | null) => void;
  onQuickSpawn: (kind: PropKind) => void;
  onRemoveKind: (kind: PropKind) => void;
  onResetIsland: () => void;
  onUpdateAtmosphere: (patch: Partial<AtmosphereState>) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onSubmitPrompt: (prompt: string) => Promise<void>;
  isInterpreting: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  onDismissNotice: () => void;
}

type DockTab = 'build' | 'weather' | 'view';

const QUICK_IDEAS = [
  {
    label: 'Sunny Cove',
    prompt: 'Bright sunny tropical cove with palm trees, wooden pier, and two sailboats on calm turquoise water',
  },
  {
    label: 'Stormy Gale',
    prompt: 'Dramatic stormy night with crashing waves, lightning, pine trees, and a bright sweeping lighthouse',
  },
  {
    label: 'Snowy Pines',
    prompt: 'Crisp winter snowfall dusting pine trees and coastal cottages at misty dawn',
  },
  {
    label: 'Autumn Harbor',
    prompt: 'Golden sunset over autumn oak trees, cozy cottages, a stone lighthouse, and a fishing trawler',
  },
];

const PROP_BUTTONS: Array<{ kind: PropKind; label: string }> = [
  { kind: 'pine', label: 'Pine' },
  { kind: 'palm', label: 'Palm' },
  { kind: 'oak', label: 'Oak' },
  { kind: 'lighthouse', label: 'Lighthouse' },
  { kind: 'sailboat', label: 'Sailboat' },
  { kind: 'trawler', label: 'Trawler' },
  { kind: 'cottage', label: 'Cottage' },
  { kind: 'pier', label: 'Pier' },
  { kind: 'rock', label: 'Rocks' },
];

const TIME_OPTIONS: Array<{ value: TimeOfDayPreset; label: string }> = [
  { value: 'dawn', label: 'Dawn' },
  { value: 'day', label: 'Day' },
  { value: 'sunset', label: 'Sunset' },
  { value: 'night', label: 'Night' },
];

const WEATHER_OPTIONS: Array<{ value: WeatherCondition; label: string; patch: Partial<AtmosphereState> }> = [
  {
    value: 'clear',
    label: 'Clear',
    patch: { weather: 'clear', windSpeed: 0.18, waveHeight: 0.18, cloudCover: 0.14, fogDensity: 0.06, rainIntensity: 0, snowIntensity: 0, lightningEnabled: false },
  },
  {
    value: 'breezy',
    label: 'Breezy',
    patch: { weather: 'breezy', windSpeed: 0.42, waveHeight: 0.35, cloudCover: 0.35, fogDensity: 0.12, rainIntensity: 0, snowIntensity: 0, lightningEnabled: false },
  },
  {
    value: 'misty',
    label: 'Misty',
    patch: { weather: 'misty', windSpeed: 0.22, waveHeight: 0.22, cloudCover: 0.65, fogDensity: 0.72, rainIntensity: 0, snowIntensity: 0, lightningEnabled: false, beaconActive: true },
  },
  {
    value: 'rain',
    label: 'Rain',
    patch: { weather: 'rain', windSpeed: 0.56, waveHeight: 0.55, cloudCover: 0.85, fogDensity: 0.38, rainIntensity: 0.68, snowIntensity: 0, lightningEnabled: false },
  },
  {
    value: 'storm',
    label: 'Storm',
    patch: { weather: 'storm', windSpeed: 0.92, waveHeight: 0.92, cloudCover: 1.0, fogDensity: 0.45, rainIntensity: 1.0, snowIntensity: 0, lightningEnabled: true, beaconActive: true },
  },
  {
    value: 'snow',
    label: 'Snow',
    patch: { weather: 'snow', windSpeed: 0.34, waveHeight: 0.28, cloudCover: 0.78, fogDensity: 0.34, rainIntensity: 0, snowIntensity: 0.88, lightningEnabled: false },
  },
];

const BIOME_OPTIONS: Array<{ value: BiomeTint; label: string }> = [
  { value: 'lush', label: 'Lush' },
  { value: 'tropical', label: 'Tropical' },
  { value: 'autumn', label: 'Autumn' },
  { value: 'nordic', label: 'Nordic' },
  { value: 'volcanic', label: 'Volcanic' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  atmosphere,
  counts,
  placementTool,
  onSelectPlacementTool,
  onQuickSpawn,
  onRemoveKind,
  onResetIsland,
  onUpdateAtmosphere,
  onSelectCameraPreset,
  autoRotate,
  onToggleAutoRotate,
  audioEnabled,
  onToggleAudio,
  onSubmitPrompt,
  isInterpreting,
  statusMessage,
  errorMessage,
  onDismissNotice,
}) => {
  const [promptText, setPromptText] = useState('');
  const [activeTab, setActiveTab] = useState<DockTab>('build');
  const [placeModeEnabled, setPlaceModeEnabled] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptText.trim();
    if (!trimmed || isInterpreting) return;
    await onSubmitPrompt(trimmed);
    setPromptText('');
  };

  const handlePropClick = (kind: PropKind) => {
    if (placeModeEnabled) {
      onSelectPlacementTool(placementTool === kind ? null : kind);
    } else {
      onQuickSpawn(kind);
    }
  };

  const togglePlaceMode = () => {
    const next = !placeModeEnabled;
    setPlaceModeEnabled(next);
    if (!next) {
      onSelectPlacementTool(null);
    }
  };

  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] transition-transform duration-300 ease-out ${
        collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
      }`}
    >
      {/* Top-edge collapse / expand tab */}
      <div className="flex justify-center mb-1.5">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-lg bg-[rgba(10,17,28,0.92)] border border-b-0 border-white/15 text-xs font-medium text-slate-200 hover:text-white hover:bg-[rgba(18,28,44,0.96)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>
      </div>

      {/* Main solid/rgba floating dock — zero backdrop-filter over WebGL */}
      <div className="rounded-xl bg-[rgba(10,17,28,0.92)] border border-white/12 shadow-2xl p-3.5 text-slate-100">
        {/* Status / Error / Placement Notice */}
        {(errorMessage || statusMessage || placementTool) && (
          <div className="mb-2.5 flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.06)] border border-white/10 text-xs">
            <span className={errorMessage ? 'text-amber-300' : 'text-slate-200'}>
              {errorMessage
                ? errorMessage
                : placementTool
                ? `Click anywhere on the ${placementTool === 'sailboat' || placementTool === 'trawler' ? 'ocean' : 'island'} to place a ${placementTool}.`
                : statusMessage}
            </span>
            <button
              type="button"
              onClick={() => {
                if (placementTool) onSelectPlacementTool(null);
                onDismissNotice();
              }}
              className="text-slate-400 hover:text-white text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Natural-Language Weather & Landscape Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Type a weather or landscape idea (e.g. stormy night with a red lighthouse and 2 sailboats)..."
              maxLength={400}
              disabled={isInterpreting}
              className="w-full h-10 pl-3.5 pr-3 rounded-lg bg-[rgba(255,255,255,0.07)] border border-white/12 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400/70 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={isInterpreting || !promptText.trim()}
            className="h-10 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isInterpreting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Shaping</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Apply</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Idea Presets + Dock Tabs */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-xs text-slate-400 mr-1 whitespace-nowrap shrink-0">Try:</span>
            {QUICK_IDEAS.map((idea) => (
              <button
                key={idea.label}
                type="button"
                disabled={isInterpreting}
                onClick={() => void onSubmitPrompt(idea.prompt)}
                className="px-2.5 py-1 rounded-md bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.13)] text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {idea.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[rgba(255,255,255,0.05)] border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('build')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'build' ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Trees className="w-3.5 h-3.5" />
              <span>Landscape</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('weather')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'weather' ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {atmosphere.weather === 'snow' ? (
                <Snowflake className="w-3.5 h-3.5" />
              ) : atmosphere.weather === 'rain' || atmosphere.weather === 'storm' ? (
                <CloudRain className="w-3.5 h-3.5" />
              ) : (
                <Sun className="w-3.5 h-3.5" />
              )}
              <span>Weather</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('view')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'view' ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>
          </div>
        </div>

        {/* Active Tab Controls */}
        {activeTab === 'build' && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {PROP_BUTTONS.map((btn) => {
                const isSelected = placeModeEnabled && placementTool === btn.kind;
                return (
                  <button
                    key={btn.kind}
                    type="button"
                    onClick={() => handlePropClick(btn.kind)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[rgba(255,255,255,0.07)] hover:bg-[rgba(255,255,255,0.14)] text-slate-100'
                    }`}
                  >
                    {placeModeEnabled ? btn.label : `+ ${btn.label}`}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={togglePlaceMode}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  placeModeEnabled
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                    : 'bg-[rgba(255,255,255,0.06)] text-slate-300 hover:text-white border border-transparent'
                }`}
                title="Toggle clicking directly on the 3D island to place items"
              >
                {placeModeEnabled ? <Crosshair className="w-3.5 h-3.5" /> : <MousePointerClick className="w-3.5 h-3.5" />}
                <span>{placeModeEnabled ? 'Click-to-Place On' : 'Click-to-Place'}</span>
              </button>

              {counts.boats > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveKind('sailboat');
                    onRemoveKind('trawler');
                  }}
                  className="px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.12)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear Boats
                </button>
              )}

              <button
                type="button"
                onClick={onResetIsland}
                className="px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.12)] inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'weather' && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-0.5 whitespace-nowrap">Sky:</span>
              {TIME_OPTIONS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() =>
                    onUpdateAtmosphere({
                      timeOfDay: t.value,
                      beaconActive: t.value !== 'day' || atmosphere.weather === 'storm' || atmosphere.weather === 'misty',
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    atmosphere.timeOfDay === t.value
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[rgba(255,255,255,0.07)] text-slate-200 hover:bg-[rgba(255,255,255,0.14)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-0.5 whitespace-nowrap">Weather:</span>
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => onUpdateAtmosphere(w.patch)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    atmosphere.weather === w.value
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-[rgba(255,255,255,0.07)] text-slate-200 hover:bg-[rgba(255,255,255,0.14)]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-0.5 whitespace-nowrap">Terrain:</span>
              {BIOME_OPTIONS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onUpdateAtmosphere({ biome: b.value })}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    atmosphere.biome === b.value
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-[rgba(255,255,255,0.07)] text-slate-200 hover:bg-[rgba(255,255,255,0.14)]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'view' && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1 whitespace-nowrap">Angle:</span>
              {(['overview', 'harbor', 'summit'] as CameraPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectCameraPreset(preset)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-[rgba(255,255,255,0.07)] hover:bg-[rgba(255,255,255,0.15)] text-slate-100 capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleAutoRotate}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoRotate
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[rgba(255,255,255,0.07)] text-slate-200 hover:bg-[rgba(255,255,255,0.14)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{autoRotate ? 'Auto-Orbit On' : 'Auto-Orbit Off'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  audioEnabled
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-[rgba(255,255,255,0.07)] text-slate-200 hover:bg-[rgba(255,255,255,0.14)]'
                }`}
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{audioEnabled ? 'Ocean Audio On' : 'Ocean Audio Off'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
