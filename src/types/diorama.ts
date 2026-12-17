export type TimeOfDayPreset = 'dawn' | 'day' | 'sunset' | 'night';

export type WeatherCondition = 'clear' | 'breezy' | 'misty' | 'rain' | 'storm' | 'snow';

export type BiomeTint = 'lush' | 'tropical' | 'autumn' | 'nordic' | 'volcanic';

export type PropKind =
  | 'pine'
  | 'palm'
  | 'oak'
  | 'lighthouse'
  | 'sailboat'
  | 'trawler'
  | 'cottage'
  | 'pier'
  | 'rock';

export type PropPlacementZone = 'summit' | 'hillside' | 'coast' | 'beach' | 'cove' | 'sea';

export type CameraPreset = 'overview' | 'harbor' | 'summit';

export interface AtmosphereState {
  timeOfDay: TimeOfDayPreset;
  weather: WeatherCondition;
  biome: BiomeTint;
  windSpeed: number; // 0..1
  waveHeight: number; // 0..1
  cloudCover: number; // 0..1
  fogDensity: number; // 0..1
  rainIntensity: number; // 0..1
  snowIntensity: number; // 0..1
  lightningEnabled: boolean;
  beaconActive: boolean;
}

export interface PropSpawnRequest {
  kind: PropKind;
  count: number;
  zone?: PropPlacementZone;
  styleVariant?: 'red-white' | 'stone' | 'blossom' | 'autumn' | 'default';
}

export interface DioramaPatch {
  summary: string;
  atmosphere?: Partial<AtmosphereState>;
  addProps?: PropSpawnRequest[];
  removeProps?: Array<{ kind: PropKind | 'all'; count?: number }>;
  replaceExisting?: boolean;
}

export interface SceneCounts {
  trees: number;
  lighthouses: number;
  boats: number;
  cottages: number;
  piers: number;
  rocks: number;
}

export interface PlacedPropItem {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  styleVariant: string;
}
