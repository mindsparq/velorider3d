import * as THREE from 'three';
import type {
  CameraMode,
  CrashCause,
  GhostSample,
  MissionDef,
  PlayerSave,
  RaceConfig,
  RunEndReason,
  RunTelemetry,
  UserSettings
} from '../core/types';
import { AdaptiveScaleController, QUALITY_PRESETS } from '../core/quality';
import { getBikeById, getEffectiveStats, GLOVES, PAINTS } from '../data/bikes';
import { getMissionById } from '../data/missions';
import { ActionRenderer } from './action-render';
import {
  ACTION_CONFIG,
  ActionWorld,
  createActionEvents,
  createActionState,
  type ActionEvents,
  type ActionInput,
  type ActionState,
  type DronePhase,
  type DroneVariant
} from './action-sim';
import { getBlasterStats, getVehicleHp, pickAutoTarget } from './autofire';
import { ProceduralAudio } from './audio';
import { BanterDirector, getClipId, getLine, getVoiceActor, type BanterSpeaker } from './banter';
import { computeChaseRig, computeCockpitPose } from './camera';
import { SceneryManager } from './biomes';
import { CockpitView, ShowroomBikeView } from './cockpit';
import { LiveMirrorManager } from './mirror';
import { PlayerRig } from './models';
import { createInitialPhysics, stepPhysics, type InputState, type PhysicsEvents, type PhysicsState } from './physics';
import { RoadRenderer } from './road';
import { sampleRelativeRoadOffset, type RoadSample } from './road-math';
import { computeScreenGravityX, computeTiltSteer, computeTouchSteer, normalizeScreenAngle } from './steering';
import { TrafficRenderer } from './traffic-render';
import { TrafficWorld } from './traffic-sim';
import { createEnvironmentMap } from './visuals';

export interface HudSnapshot {
  speedKmh: number;
  gear: number;
  score: number;
  cashRun: number;
  combo: number;
  comboTimer: number;
  distanceM: number;
  timeRemainingSec: number | null;
  missionLabel: string;
  missionProgressPct: number;
  rivalGapM: number | null;
  wrongWay: boolean;
  wheelie: boolean;
  slipstream: boolean;
  highBeam: boolean;
  hornReady: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  resScale: number;
  calloutText: string;
  calloutTone: 'amber' | 'cyan' | 'crimson' | 'green';
  calloutSeq: number;
  steer: number;
  cameraMode: CameraMode;
  // Road Riot Evolution vitals & combat HUD
  health: number;
  maxHealth: number;
  shield: number;
  nitro: number;
  blaster: number;
  nitroActive: boolean;
  airborne: boolean;
  airTimeSec: number;
  pedAlert: boolean;
  damageFlash: number;
  hitMarker: number;
  lockActive: boolean;
  lockName: string;
  lockVariant: DroneVariant;
  lockPhase: DronePhase | '';
  reticleX: number;
  reticleY: number;
  reticleVisible: boolean;
  coinsRun: number;
  dronesRun: number;
  banterText: string;
  banterSpeaker: BanterSpeaker;
  banterSeq: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onRunEnd: (telemetry: RunTelemetry) => void;
  onPauseChange: (paused: boolean) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private raceScene: THREE.Scene;
  private garageScene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private garageCamera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private road: RoadRenderer;
  private scenery: SceneryManager;
  private trafficWorld: TrafficWorld;
  private trafficRender: TrafficRenderer;
  private actionWorld: ActionWorld;
  private actionRender: ActionRenderer;
  private actionState: ActionState = createActionState();
  private actionEvents: ActionEvents = createActionEvents();
  private actionInput: ActionInput = { fire: false, nitro: false };
  private cockpit: CockpitView;
  private showroom: ShowroomBikeView;
  private playerRig: PlayerRig;
  private mirror: LiveMirrorManager;
  public readonly audio: ProceduralAudio;
  private adaptiveScale: AdaptiveScaleController;

  private save: PlayerSave;
  private callbacks: EngineCallbacks;

  private mode: 'garage' | 'race' = 'garage';
  private paused = false;
  private rafId = 0;
  private lastWallMs = 0;
  private accumulator = 0;
  private renderThrottleAcc = 0;

  // Race state
  private raceConfig: RaceConfig;
  private activeMission: MissionDef | undefined;
  private phys: PhysicsState = createInitialPhysics();
  private events: PhysicsEvents = {
    gearShifted: false,
    overtakes: [],
    scraped: false,
    scrapeSide: -1,
    crashed: false,
    guardrailHit: false,
    hornFired: false
  };
  private input: InputState = {
    throttle: 0, brake: 0, steer: 0, wheelie: false, horn: false, highBeam: false
  };
  private keys = new Set<string>();
  private touchState = {
    throttle: false, brake: false, left: false, right: false,
    wheelie: false, horn: false, fire: false, nitro: false, jump: false
  };
  // Analog steering pointers resting on the game view (pointerId -> clientX)
  private steerPointers = new Map<number, number>();
  private tiltGravityX = 0;
  private tiltNeutralX: number | null = null;
  private lastSteerMode: string | null = null;

  private runDurationSec = 0;
  private runScore = 0;
  private runCashOvertakes = 0;
  private runCashWheelie = 0;
  private runCashWrongWay = 0;
  private runCloseOvertakes = 0;
  private runHighSpeedOvertakes = 0;
  private runMaxCombo = 0;
  private runMaxSpeedKmh = 0;
  private runWrongWaySec = 0;
  private runWheelieSec = 0;
  private runSpeedSustainSec = 0;
  private runDraftSnaps = 0;
  private runScrapes = 0;
  private runCoins = 0;
  private runDronesKilled = 0;
  private runVehiclesKilled = 0;
  private runPedestriansKilled = 0;
  private runFireCash = 0;
  private carHp = new Map<number, number>();
  private runAirTimeSec = 0;
  private runNearMissPed = 0;
  private runObstacleHits = 0;
  private runPedestrianHit = false;
  private coinStreak = 0;
  private coinStreakTimer = 0;
  private readonly banter = new BanterDirector();
  private banterText = '';
  private banterSpeaker: BanterSpeaker = 'rider';
  private banterSeq = 0;
  private banterTimer = 0;
  private lowHealthWarned = false;
  private zapCalloutCd = 0;
  private dronePingTimer = 0;
  private reticleX = 50;
  private reticleY = 50;
  private reticleVisible = false;
  private readonly tmpProj = new THREE.Vector3();
  private readonly tmpActionRoad: RoadSample = { x: 0, y: 0, dx: 0, dy: 0 };
  private timeTrialClock = 40;
  private checkpointNextM = 1500;
  private speedSamples: number[] = [];
  private ghostSamples: GhostSample[] = [];
  private sampleTimer = 0;
  private rivalS = 0;
  private rivalSpeedMs = 36;
  private shakeAmp = 0;
  private calloutText = '';
  private calloutTone: 'amber' | 'cyan' | 'crimson' | 'green' = 'amber';
  private calloutSeq = 0;
  private calloutTimer = 0;
  private garageYaw = 0.65;
  private garageDragging = false;
  private garageDragStartX = 0;
  private lastHudEmitMs = 0;

  // Camera modes & smoothing
  private cameraMode: CameraMode = 'first';
  private camInit = false;
  private camPosX = 0;
  private camPosY = 1.95;
  private camPosZ = 4.8;
  private camLookX = 0;
  private camLookY = 1.0;
  private camLookZ = -6.5;
  private camRoll = 0;
  private cineTime = 0;
  private envCache = new Map<string, THREE.Texture>();

  constructor(container: HTMLElement, save: PlayerSave, callbacks: EngineCallbacks) {
    this.container = container;
    this.save = save;
    this.callbacks = callbacks;
    this.raceConfig = { ...save.lastRaceConfig };

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    // Race scene
    this.raceScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(save.settings.fov, 16 / 9, 0.1, 480);
    this.camera.position.set(0, 1.38, 0);
    this.raceScene.add(this.camera);

    this.sunLight = new THREE.DirectionalLight('#fff5e1', 1.5);
    this.sunLight.position.set(40, 55, -80);
    this.hemiLight = new THREE.HemisphereLight('#a8d1ff', '#2d3b2b', 0.9);
    this.raceScene.add(this.sunLight, this.hemiLight);

    this.road = new RoadRenderer();
    this.scenery = new SceneryManager();
    this.trafficWorld = new TrafficWorld(48, 20261223);
    this.trafficRender = new TrafficRenderer(48);
    this.actionWorld = new ActionWorld(ACTION_CONFIG.poolSize, 20261223, 'highway');
    this.actionRender = new ActionRenderer();
    this.cockpit = new CockpitView();
    this.playerRig = new PlayerRig({ paintHex: '#f59e0b', gloveHex: '#1f2937' });
    this.raceScene.add(this.playerRig.root);
    this.mirror = new LiveMirrorManager();
    this.audio = new ProceduralAudio();
    this.adaptiveScale = new AdaptiveScaleController(save.settings.resScale);

    this.camera.add(this.cockpit.group);
    this.raceScene.add(this.road.group, this.scenery.group, this.trafficRender.group, this.actionRender.group);

    // Garage showroom scene
    this.garageScene = new THREE.Scene();
    this.garageScene.background = new THREE.Color('#0b111c');
    this.garageScene.fog = new THREE.Fog('#0b111c', 10, 30);
    this.garageScene.environment = createEnvironmentMap(this.renderer, 'night', 'city');
    this.garageScene.environmentIntensity = 0.9;
    this.garageCamera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 60);
    this.garageCamera.position.set(3.35, 1.98, 3.95);
    this.garageCamera.lookAt(0, 0.93, 0);

    const gKey = new THREE.DirectionalLight('#fff1d6', 2.2);
    gKey.position.set(5, 8, 5);
    const gRim = new THREE.DirectionalLight('#38bdf8', 1.4);
    gRim.position.set(-5, 4, -5);
    const gHemi = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.85);
    this.showroom = new ShowroomBikeView();
    this.garageScene.add(gKey, gRim, gHemi, this.showroom.group);

    // Debug inspection hook for local QA harnesses only (?debug=1); not exposed in normal play.
    if (new URLSearchParams(window.location.search).has('debug')) {
      (window as unknown as Record<string, unknown>).__veloDebug = {
        renderer: this.renderer, raceScene: this.raceScene, garageScene: this.garageScene,
        camera: this.camera, playerRig: this.playerRig, cockpit: this.cockpit,
        scenery: this.scenery, traffic: this.trafficRender, road: this.road, showroom: this.showroom,
        actionWorld: this.actionWorld, actionRender: this.actionRender, actionState: this.actionState,
        audio: this.audio, engine: this
      };
    }

    this.syncCustomization();
    this.applySettings(save.settings);
    this.bindEvents();
    this.handleResize();

    this.lastWallMs = performance.now();
    this.loop(this.lastWallMs);
  }

  public updateSaveRef(save: PlayerSave): void {
    this.save = save;
    this.syncCustomization();
    this.applySettings(save.settings);
  }

  /** Unlock Web Audio on the first user gesture (also starts background music). */
  public unlockAudio(): void {
    this.audio.unlock();
  }

  public syncCustomization(): void {
    const bike = getBikeById(this.save.selectedBikeId);
    const prog = this.save.bikeProgress[bike.id];
    const paint = PAINTS.find(p => p.id === (prog?.paintId ?? bike.defaultPaint)) ?? PAINTS[0];
    const glove = GLOVES.find(g => g.id === (prog?.gloveId ?? 'carbon-black')) ?? GLOVES[0];

    this.cockpit.setCustomization(paint.hex, glove.hex, glove.accent ?? '#64748b', bike.cockpitStyle);
    this.showroom.setCustomization(paint.hex, glove.hex, bike.cockpitStyle);
    this.playerRig.setColors(paint.hex, glove.hex);
    this.audio.setProfile(bike.engineProfile);
  }

  public applySettings(settings: UserSettings): void {
    this.audio.applySettings(settings);
    this.adaptiveScale.setBaseScale(settings.resScale);
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.setCameraMode(this.normalizeCameraMode(settings.cameraMode));
    if (this.lastSteerMode !== settings.steerMode) {
      this.lastSteerMode = settings.steerMode;
      this.tiltNeutralX = null;
    }

    const preset = QUALITY_PRESETS[settings.quality];
    const mirrorTex = this.mirror.configure(
      settings.liveMirror && preset.tier !== 'low',
      preset.mirrorWidth || 256,
      preset.mirrorHeight || 128
    );
    this.cockpit.setMirrorTexture(mirrorTex);
    this.handleResize();
  }

  private normalizeCameraMode(mode: CameraMode | undefined): CameraMode {
    return mode === 'third' || mode === 'cinematic' ? mode : 'first';
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = this.normalizeCameraMode(mode);
    this.camInit = false;
    this.cockpit.group.visible = this.cameraMode === 'first';
    this.playerRig.root.visible = this.mode === 'race' && this.cameraMode !== 'first';
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['first', 'third', 'cinematic'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
    this.save.settings.cameraMode = next;
    this.callbacks.onCameraModeChange?.(next);
    return next;
  }

  private applyRaceEnvironment(biome: RaceConfig['biome'], mood: RaceConfig['mood'], weather: RaceConfig['weather']): void {
    const key = `${biome}:${mood}`;
    let tex = this.envCache.get(key);
    if (!tex) {
      tex = createEnvironmentMap(this.renderer, mood, biome);
      this.envCache.set(key, tex);
    }
    this.raceScene.environment = tex;
    this.raceScene.environmentIntensity = weather === 'rain' ? 1.15 : weather === 'snow' ? 0.82 : 0.92;
  }

  private clearTouchState(): void {
    this.touchState.throttle = false;
    this.touchState.brake = false;
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.wheelie = false;
    this.touchState.horn = false;
    this.touchState.fire = false;
    this.touchState.nitro = false;
    this.touchState.jump = false;
    this.steerPointers.clear();
  }

  public enterGarage(): void {
    this.mode = 'garage';
    this.paused = false;
    this.clearTouchState();
    this.audio.stopVoice();
    this.banterTimer = 0;
    this.banterText = '';
    this.playerRig.root.visible = false;
    this.audio.updateRide(false, 0, 0, 0, false, 0);
    this.callbacks.onPauseChange(false);
  }

  public startRace(config: RaceConfig): void {
    this.audio.unlock();
    this.clearTouchState();
    this.tiltNeutralX = null;
    this.raceConfig = { ...config };
    this.activeMission = config.mode === 'career' ? getMissionById(config.missionId) : undefined;
    if (this.activeMission) {
      this.raceConfig.biome = this.activeMission.biome;
      this.raceConfig.mood = this.activeMission.mood;
      this.raceConfig.weather = this.activeMission.weather;
      this.raceConfig.trafficDir = this.activeMission.trafficDir;
    }

    const preset = QUALITY_PRESETS[this.save.settings.quality];
    const seed = config.seed ?? (config.mode === 'pursuit' ? Math.floor(Date.now() / 86400000) : Date.now());

    this.phys = createInitialPhysics();
    this.phys.speedMs = 14; // brisk rolling launch
    this.trafficWorld.reset(this.raceConfig.trafficDir, preset.maxTraffic, preset.drawDistance, seed);
    this.actionWorld.reset((seed ^ 0x5f3759df) >>> 0, this.raceConfig.biome, {
      riot: this.raceConfig.mode === 'riot' || this.activeMission?.chapter === 5
    });
    Object.assign(this.actionState, createActionState());
    this.actionInput.fire = false;
    this.actionInput.nitro = false;
    this.road.applyTheme(this.raceConfig.biome, this.raceConfig.weather, this.raceConfig.trafficDir);
    this.scenery.applyTheme(
      this.raceScene,
      this.sunLight,
      this.hemiLight,
      this.raceConfig.biome,
      this.raceConfig.mood,
      this.raceConfig.weather,
      preset.propsPerSide,
      preset.weatherParticles
    );

    this.applyRaceEnvironment(this.raceConfig.biome, this.raceConfig.mood, this.raceConfig.weather);

    const isDark = this.raceConfig.mood === 'night' || this.raceConfig.mood === 'sunset' || this.raceConfig.weather === 'snow';
    this.cockpit.setHeadlight(isDark, this.input.highBeam);
    this.playerRig.setHeadlight(true, this.input.highBeam);
    this.cineTime = 0;
    this.camInit = false;
    this.camRoll = 0;
    this.setCameraMode(this.normalizeCameraMode(this.save.settings.cameraMode));
    this.playerRig.root.visible = this.cameraMode !== 'first';

    this.runDurationSec = 0;
    this.runScore = 0;
    this.runCashOvertakes = 0;
    this.runCashWheelie = 0;
    this.runCashWrongWay = 0;
    this.runCloseOvertakes = 0;
    this.runHighSpeedOvertakes = 0;
    this.runMaxCombo = 0;
    this.runMaxSpeedKmh = 0;
    this.runWrongWaySec = 0;
    this.runWheelieSec = 0;
    this.runSpeedSustainSec = 0;
    this.runDraftSnaps = 0;
    this.runScrapes = 0;
    this.runCoins = 0;
    this.runDronesKilled = 0;
    this.runVehiclesKilled = 0;
    this.runPedestriansKilled = 0;
    this.runFireCash = 0;
    this.carHp.clear();
    this.runAirTimeSec = 0;
    this.runNearMissPed = 0;
    this.runObstacleHits = 0;
    this.runPedestrianHit = false;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.lowHealthWarned = false;
    this.audio.stopVoice();
    this.banter.reset(0);
    this.banter.trigger('start', 0.9);
    this.banterText = '';
    this.banterTimer = 0;
    this.banterSeq++;
    this.zapCalloutCd = 0;
    this.dronePingTimer = 0.2;
    this.reticleVisible = false;
    this.timeTrialClock = this.activeMission ? this.activeMission.timeLimitSec : 40;
    this.checkpointNextM = 1500;
    this.speedSamples = [];
    this.ghostSamples = [];
    this.sampleTimer = 0;
    this.shakeAmp = 0;
    this.calloutText = '';
    this.calloutTimer = 0;

    // Rival pace for Pursuit / Final mission
    const bike = getBikeById(this.save.selectedBikeId);
    const stats = getEffectiveStats(bike, this.save.bikeProgress[bike.id]);
    const playerMax = (130 + 2.05 * stats.power) / 3.6;
    this.rivalS = 28;
    this.rivalSpeedMs = Math.max(30, playerMax * 0.72);

    this.syncCustomization();
    this.mode = 'race';
    this.paused = false;
    this.callbacks.onPauseChange(false);
    this.accumulator = 0;
  }

  public restartRace(): void {
    this.startRace(this.raceConfig);
  }

  public togglePause(): void {
    if (this.mode !== 'race' || this.phys.crashed) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.audio.updateRide(false, 0, 0, 0, false, 0);
      this.audio.stopVoice();
      this.keys.clear();
      this.clearTouchState();
    } else {
      // Re-centre tilt steering when resuming after a pause
      this.tiltNeutralX = null;
    }
    this.callbacks.onPauseChange(this.paused);
  }

  public setTouchControl(control: keyof typeof this.touchState, pressed: boolean): void {
    this.audio.unlock();
    this.touchState[control] = pressed;
  }

  public triggerCallout(text: string, tone: 'amber' | 'cyan' | 'crimson' | 'green'): void {
    this.calloutText = text;
    this.calloutTone = tone;
    this.calloutTimer = 1.15;
    this.calloutSeq++;
  }

  private updateGarageCameraFraming(aspect: number): void {
    const safeAspect = Math.max(0.42, aspect);
    const pull = safeAspect < 1.1 ? Math.min(1.85, 1.1 / safeAspect) : 1;
    const lookY = safeAspect < 1.0 ? 0.62 : 0.93;
    this.garageCamera.position.set(3.35 * pull, 1.98 * (0.85 + 0.15 * pull), 3.95 * pull);
    this.garageCamera.lookAt(0, lookY, 0);
    this.garageCamera.aspect = aspect;
    this.garageCamera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.adaptiveScale.getScale();
    this.renderer.setPixelRatio(Math.max(0.5, dpr));
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.updateGarageCameraFraming(w / Math.max(1, h));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    this.audio.unlock();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (code === 'KeyP' || code === 'Escape') {
      if (this.mode === 'race') this.togglePause();
    } else if (code === 'KeyR' && this.mode === 'race') {
      this.restartRace();
    } else if (code === 'KeyC' && this.mode === 'race') {
      this.cycleCamera();
    } else if (code === 'KeyL' && this.mode === 'race') {
      this.input.highBeam = !this.input.highBeam;
      const isDark = this.raceConfig.mood === 'night' || this.raceConfig.mood === 'sunset' || this.raceConfig.weather === 'snow';
      this.cockpit.setHeadlight(isDark, this.input.highBeam);
      this.playerRig.setHeadlight(true, this.input.highBeam);
    }
    // Prevent browser quick-find / shortcuts stealing held fire & nitro keys
    if (this.mode === 'race' && (code === 'KeyF' || code === 'KeyX')) e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.clearTouchState();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode === 'garage') {
      this.garageDragging = true;
      this.garageDragStartX = e.clientX;
      return;
    }
    if (this.mode === 'race' && !this.paused && this.save.settings.steerMode === 'touch') {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.steerPointers.set(e.pointerId, e.clientX);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Pointer capture is best-effort
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.steerPointers.has(e.pointerId)) {
      this.steerPointers.set(e.pointerId, e.clientX);
    }
    if (this.garageDragging && this.mode === 'garage') {
      this.garageYaw += (e.clientX - this.garageDragStartX) * 0.008;
      this.garageDragStartX = e.clientX;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.steerPointers.delete(e.pointerId);
    this.garageDragging = false;
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.steerPointers.delete(e.pointerId);
    this.garageDragging = false;
  };

  private getScreenAngleDeg(): number {
    const so = typeof screen !== 'undefined' ? screen.orientation : undefined;
    if (so && typeof so.angle === 'number') return normalizeScreenAngle(so.angle);
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return normalizeScreenAngle(typeof legacy === 'number' ? -legacy : 0);
  }

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    const gravityX = computeScreenGravityX(e.beta, e.gamma, this.getScreenAngleDeg());
    this.tiltGravityX = gravityX;
    if (
      this.tiltNeutralX === null &&
      this.mode === 'race' &&
      !this.paused &&
      this.save.settings.steerMode === 'tilt'
    ) {
      this.tiltNeutralX = gravityX;
    }
  };

  private onOrientationChange = (): void => {
    // Re-zero the neutral tilt whenever the screen frame rotates
    this.tiltNeutralX = null;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);
    window.addEventListener('orientationchange', this.onOrientationChange);
    if (typeof screen !== 'undefined' && screen.orientation?.addEventListener) {
      screen.orientation.addEventListener('change', this.onOrientationChange);
    }
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    if (typeof screen !== 'undefined' && screen.orientation?.removeEventListener) {
      screen.orientation.removeEventListener('change', this.onOrientationChange);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.mirror.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }

  private sampleTouchZoneSteer(): number | null {
    if (this.steerPointers.size === 0) return null;
    // Oldest active steering pointer wins so extra fingers never cause jumps
    const x = this.steerPointers.values().next().value as number;
    const w = this.container.clientWidth || window.innerWidth;
    return computeTouchSteer(x, w);
  }

  private sampleInputs(): void {
    // Auto-cruise: the bike keeps accelerating automatically as distance is covered.
    // Braking overrides throttle so the brake never fights the engine.
    const braking = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchState.brake;
    let thr = braking ? 0 : 1;
    let brk = braking ? 1 : 0;
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchState.left) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchState.right) steer += 1;
    let wheelie = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyE') || this.touchState.wheelie;
    const jump = this.keys.has('Space') || this.keys.has('KeyJ') || this.touchState.jump;
    let horn = this.keys.has('KeyH') || this.touchState.horn;
    let fire = this.keys.has('KeyF') || this.touchState.fire;
    let nitro = this.keys.has('KeyX') || this.keys.has('KeyN') || this.keys.has('ControlLeft') || this.touchState.nitro;

    // Optional Gamepad API support
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads?.[0];
    if (pad) {
      if (Math.abs(pad.axes[0] || 0) > 0.12) steer = pad.axes[0];
      if (pad.buttons[7]?.value > 0.08) thr = Math.max(thr, pad.buttons[7].value);
      if (pad.buttons[6]?.value > 0.08) brk = Math.max(brk, pad.buttons[6].value);
      if (pad.buttons[0]?.pressed) wheelie = true;
      if (pad.buttons[2]?.pressed) horn = true;
      if (pad.buttons[5]?.pressed) fire = true;
      if (pad.buttons[1]?.pressed) nitro = true;
    }

    // Analog touch-zone steering (finger anywhere on the left/right of the view).
    // It takes priority while a finger rests on the view; otherwise tilt or buttons apply.
    const zoneSteer = this.save.settings.steerMode === 'touch' ? this.sampleTouchZoneSteer() : null;
    if (zoneSteer !== null) {
      steer = zoneSteer;
    } else if (Math.abs(steer) < 0.01 && this.save.settings.steerMode === 'tilt' && this.tiltNeutralX !== null) {
      steer = computeTiltSteer(this.tiltGravityX, this.tiltNeutralX, this.save.settings.tiltSensitivity);
    }

    this.input.throttle = thr;
    this.input.brake = brk;
    this.input.steer = steer;
    this.input.wheelie = wheelie;
    this.input.horn = horn;
    this.actionInput.fire = fire;
    this.actionInput.nitro = nitro;
    this.actionInput.jump = jump;
  }

  /**
   * Automatic forward blaster: whenever a vehicle, pedestrian or hostile drone
   * is ahead in the firing cone, the bike auto-fires using shared energy and
   * cooldown. Fire intensity upgrades raise damage, range and fire rate.
   */
  private stepAutoFire(): void {
    const stats = getBlasterStats(this.save.blasterLevel);
    const st = this.actionState;
    const px = this.phys.x;
    const ps = this.phys.s;
    const airY = st.airY;

    const target = pickAutoTarget(
      ps, px, airY,
      this.trafficWorld.cars,
      this.actionWorld.entities,
      stats.rangeM,
      this.carHp
    );
    if (!target) return;
    // Auto-fire fires leaner shots with a short recharge pause so sustained
    // bursts (e.g. a drone swarm) don't leave the rider defenceless for long.
    const autoCost = Math.max(3, stats.energyCost - 3);
    if (st.fireCooldown > 0 || st.blaster < autoCost) return;

    st.blaster -= autoCost;
    st.fireCooldown = stats.cooldownSec;
    st.rechargeDelay = 0.18;
    st.hitMarker = 0.2;

    const side = target.x >= px ? 1 : -1;
    this.actionRender.spawnBolt(ps + 2.3, px + side * 0.32, 1.02 + airY, ps + target.ds, target.x, target.y, 'rider');
    this.actionRender.spawnPop(ps + 2.45, px + side * 0.32, 1.05 + airY, '#e0fbff', 3, 1.6);
    this.actionRender.spawnPop(ps + 2.45, px + side * 0.32, 1.05 + airY, '#19e6ff', 2, 1.9);
    this.audio.playAutoBlaster();
    const pan = Math.max(-1, Math.min(1, (target.x - px) / 6));

    if (target.kind === 'car') {
      const car = this.trafficWorld.cars.find(c => c.id === target.id);
      if (!car || !car.active) return;
      const hp = Math.max(0, (this.carHp.get(car.id) ?? getVehicleHp(car.archetype.id)) - stats.damage);
      this.carHp.set(car.id, hp);
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#bdf8ff', 4, 2.8);
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#22d3ee', 4, 3.4);
      if (hp <= 0) {
        car.active = false;
        this.carHp.delete(car.id);
        this.runVehiclesKilled++;
        this.runFireCash += 25;
        this.runScore += 120;
        this.audio.playVehicleExplode(pan);
        this.actionRender.spawnPop(ps + target.ds, target.x, 0.9, '#ffb703', 12, 5.2);
        this.actionRender.spawnPop(ps + target.ds, target.x, 0.8, '#ff3b30', 10, 4.2);
        this.actionRender.spawnPop(ps + target.ds, target.x, 1.1, '#e2e8f0', 7, 3.0);
        this.shakeAmp = Math.max(this.shakeAmp, 0.12);
        this.triggerCallout('VEHICLE DOWN +120', 'amber');
        this.banter.trigger('vehicle_down', 0.15);
      }
    } else if (target.kind === 'pedestrian') {
      const ent = this.actionWorld.entities.find(e => e.id === target.id);
      if (!ent) return;
      ent.done = true;
      ent.active = false;
      this.runPedestriansKilled++;
      this.runFireCash += 15;
      this.runScore += 80;
      this.audio.playDroneHit();
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#bdf8ff', 5, 3.0);
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#22d3ee', 5, 3.4);
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#ffb703', 4, 2.6);
      this.triggerCallout('PEDESTRIAN CLEARED +80', 'green');
    } else {
      const ent = this.actionWorld.entities.find(e => e.id === target.id);
      if (!ent || ent.done || !ent.active) return;
      ent.hp -= stats.damage;
      ent.hitFlash = 0.28;
      this.audio.playDroneHit();
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#ffffff', 4, 2.8);
      this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#19e6ff', 6, 3.6);
      if (ent.hp <= 0) {
        ent.done = true;
        this.runDronesKilled++;
        this.runScore += ACTION_CONFIG.droneScore;
        this.audio.playDroneExplode(pan);
        this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#ffb703', 10, 4.6);
        this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#ff3b30', 8, 3.4);
        this.actionRender.spawnPop(ps + target.ds, target.x, target.y, '#e2e8f0', 6, 2.6);
        this.triggerCallout(`DRONE DOWN +${ACTION_CONFIG.droneScore}`, 'cyan');
        this.banter.trigger('drone_down', 0.15);
      }
    }
  }

  /**
   * Drives the voiced banter queue. Each scheduled line plays a bundled MP3
   * clip in the chosen rider voice (female/male) or enemy actor, updates the
   * on-screen caption, and chains the next line using the clip duration.
   */
  private voiceCooldown = 0;

  private updateBanter(dt: number): void {
    this.banterTimer = Math.max(0, this.banterTimer - dt);
    if (this.banterTimer <= 0) this.banterText = '';
    // Global voice cooldown: prevent clips from playing too fast
    this.voiceCooldown = Math.max(0, this.voiceCooldown - dt);
    const canPlay = this.mode === 'race' && !this.paused && !this.save.settings.muted && this.voiceCooldown <= 0;
    this.banter.update(dt, canPlay, (lineId) => {
      const line = getLine(lineId);
      if (!line) return null;
      const riderVoice = this.save.settings.riderVoice === 'male' ? 'male' : 'female';
      const clipId = getClipId(line, riderVoice);
      const actor = getVoiceActor(line, riderVoice);
      const dur = this.audio.playVoice(clipId, actor);
      this.banterText = line.text;
      this.banterSpeaker = line.speaker;
      // Extended gap between voice clips to avoid continuous robotic talking
      this.voiceCooldown = 2.5; // 2.5s cooldown between voice lines
      this.banterTimer = dur + 0.35;
      this.banterSeq++;
      return dur;
    });
  }

  private finishRun(reason: RunEndReason, crashCause?: CrashCause): void {
    this.mode = 'garage';
    this.clearTouchState();
    this.audio.stopVoice();
    this.banterTimer = 0;
    this.banterText = '';
    this.audio.updateRide(false, 0, 0, 0, false, 0);

    const cashDistance = Math.round((this.phys.s / 1000) * 40);
    let starsEarned: 0 | 1 | 2 | 3 = 0;
    let cashMission = 0;
    if (reason === 'completed' && this.activeMission) {
      starsEarned = 1;
      cashMission = this.activeMission.baseReward;
      if (this.runScrapes === 0 && this.timeTrialClock >= 8 && this.actionState.health >= 40) {
        starsEarned = 3;
        cashMission += this.activeMission.star3Bonus;
      } else if (this.runScrapes <= 1) {
        starsEarned = 2;
        cashMission += this.activeMission.star2Bonus;
      }
    } else if (reason === 'completed' && this.raceConfig.mode === 'pursuit') {
      starsEarned = 3;
      cashMission = 2200;
    }

    const cashAction = this.runCoins * 5 + this.runDronesKilled * 40 + this.runFireCash + Math.round(this.runAirTimeSec * 15) + this.runNearMissPed * 10;
    const cashTotal = Math.round(cashDistance + this.runCashOvertakes + this.runCashWheelie + this.runCashWrongWay + cashAction + cashMission);
    let newBest = false;
    if (this.raceConfig.mode === 'endless' && this.runScore > this.save.bestEndlessScore) newBest = true;
    if (this.raceConfig.mode === 'timetrial' && this.phys.s > this.save.bestTimeTrialDistM) newBest = true;

    const telemetry: RunTelemetry = {
      reason,
      config: { ...this.raceConfig },
      durationSec: Number(this.runDurationSec.toFixed(1)),
      distanceM: Math.round(this.phys.s),
      score: Math.round(this.runScore),
      maxSpeedKmh: Math.round(this.runMaxSpeedKmh),
      closeOvertakes: this.runCloseOvertakes,
      highSpeedOvertakes: this.runHighSpeedOvertakes,
      maxCombo: this.runMaxCombo,
      wrongWaySec: Number(this.runWrongWaySec.toFixed(1)),
      wheelieSec: Number(this.runWheelieSec.toFixed(1)),
      draftSnaps: this.runDraftSnaps,
      scrapes: this.runScrapes,
      coinsCollected: this.runCoins,
      dronesDestroyed: this.runDronesKilled,
      airTimeSec: Number(this.runAirTimeSec.toFixed(1)),
      nearMissPedestrians: this.runNearMissPed,
      crashCause,
      starsEarned,
      cashDistance,
      cashOvertakes: Math.round(this.runCashOvertakes),
      cashWheelie: Math.round(this.runCashWheelie),
      cashWrongWay: Math.round(this.runCashWrongWay),
      cashAction,
      cashMission,
      cashTotal,
      speedSamples: this.speedSamples.slice(),
      ghostSamples: this.ghostSamples.slice(),
      newBest
    };

    this.callbacks.onRunEnd(telemetry);
  }

  private stepFixed(dt: number): void {
    this.sampleInputs();

    const bike = getBikeById(this.save.selectedBikeId);
    const stats = getEffectiveStats(bike, this.save.bikeProgress[bike.id]);
    const isFreeride = this.raceConfig.mode === 'freeride';

    const airClearance = this.actionState.airborne && this.actionState.airY > 0.65;
    const nitroBoost = this.actionState.nitroActive ? 1 : 0;

    stepPhysics(
      this.phys,
      this.input,
      stats,
      this.raceConfig.weather,
      this.raceConfig.trafficDir,
      isFreeride,
      this.trafficWorld.cars,
      dt,
      this.events,
      airClearance,
      nitroBoost
    );

    const diff = this.activeMission ? 0.88 + this.activeMission.chapter * 0.14 : 1.0 + Math.min(0.45, this.phys.s / 9000);
    this.trafficWorld.step(dt, this.phys.s, this.phys.speedMs, diff);

    // Road Riot Evolution action layer: hazards, coins, power-ups, ramps,
    // crosswalks/pedestrians, fictional Riot Drones and blaster vitals.
    this.actionWorld.step(
      this.actionState,
      dt,
      this.phys.s,
      this.phys.x,
      this.phys.speedMs,
      this.actionInput,
      this.actionEvents,
      diff
    );

    // Automatic blaster (vehicles, pedestrians, drones)
    this.stepAutoFire();

    if (this.events.hornFired) {
      this.audio.playHorn();
      this.trafficWorld.triggerHorn(this.phys.s, this.phys.x);
    }
    if (this.events.gearShifted) {
      this.audio.playShiftPop();
    }
    if (this.events.scraped) {
      this.runScrapes++;
      this.shakeAmp = 0.24;
      this.audio.playScrape();
      this.scenery.emitSparks(this.events.scrapeSide * -0.45, 0.55, -1.6, this.events.scrapeSide);
      this.triggerCallout('SCRAPE!', 'crimson');
    }
    if (this.events.guardrailHit) {
      this.shakeAmp = 0.16;
      this.audio.playScrape();
      this.scenery.emitSparks(Math.sign(this.phys.x) * 0.4, 0.5, -1.5, -Math.sign(this.phys.x));
    }
    if (this.events.crashed) {
      this.shakeAmp = 0.48;
      this.audio.playCrash();
      this.finishRun('crashed', 'traffic');
      return;
    }

    // Action-layer events → score, cash, audio, VFX & run-end conditions
    if (this.handleActionEvents(dt)) return;

    // Voiced rider vs. enemy banter (captions + ducked voice playback)
    this.updateBanter(dt);

    if (!this.lowHealthWarned && this.actionState.health > 0 && this.actionState.health < 35) {
      this.lowHealthWarned = true;
      this.banter.trigger('low_health', 0.2);
    }

    const speedKmh = this.phys.speedMs * 3.6;
    if (speedKmh > this.runMaxSpeedKmh) this.runMaxSpeedKmh = speedKmh;
    this.runDurationSec += dt;
    this.runScore += speedKmh * 0.08 * dt * (this.phys.inWrongWay ? 2 : 1);

    if (this.phys.inWrongWay) {
      this.runWrongWaySec += dt;
      this.runCashWrongWay += 18 * dt;
    }
    if (this.phys.wheelieActive) {
      this.runWheelieSec += dt;
      this.runScore += 40 * dt;
      this.runCashWheelie += 12 * dt;
    }
    if (this.activeMission?.goalType === 'speed_sustain') {
      const targetKmh = 120 + this.activeMission.recommendedTier * 25;
      if (speedKmh >= targetKmh) this.runSpeedSustainSec += dt;
    }

    for (const ov of this.events.overtakes) {
      this.runCloseOvertakes++;
      if (ov.highSpeed) this.runHighSpeedOvertakes++;
      if (ov.draftSnap) this.runDraftSnaps++;
      if (ov.combo > this.runMaxCombo) this.runMaxCombo = ov.combo;

      const mult = (ov.highSpeed ? 1.5 : 1.0) * (ov.wrongWay ? 2.0 : 1.0);
      this.runScore += Math.round(100 * ov.combo * mult);
      this.runCashOvertakes += Math.round(25 * ov.combo * mult);
      if (this.raceConfig.mode === 'timetrial') {
        this.timeTrialClock += 0.6;
      }
      // Spatial + Doppler pass-by: relative closing speed shifts the pitch sweep.
      let relMs = this.phys.speedMs;
      for (let ci = 0; ci < this.trafficWorld.cars.length; ci++) {
        const c = this.trafficWorld.cars[ci];
        if (c.active && c.id === ov.carId) {
          relMs = this.phys.speedMs - c.speedMs;
          break;
        }
      }
      const doppler = Math.max(0.75, Math.min(1.6, 1 + (relMs / (this.phys.speedMs + 12)) * 0.55));
      this.audio.playWhoosh(ov.side, ov.highSpeed, ov.combo, doppler);
      this.shakeAmp = Math.max(this.shakeAmp, ov.highSpeed ? 0.12 : 0.06);

      if (ov.draftSnap) this.triggerCallout(`DRAFT SNAP! ×${ov.combo}`, 'cyan');
      else if (ov.highSpeed) this.triggerCallout(`HIGH SPEED ×${ov.combo}`, 'amber');
      else this.triggerCallout(`CLOSE ×${ov.combo}`, 'amber');
    }
    if (this.events.overtakes.length > 0) this.banter.trigger('overtake', 0.2);

    // Telemetry sampling every 0.5s
    this.sampleTimer += dt;
    if (this.sampleTimer >= 0.5) {
      this.sampleTimer = 0;
      if (this.speedSamples.length < 240) this.speedSamples.push(Math.round(speedKmh));
      if (this.ghostSamples.length < 240) {
        this.ghostSamples.push({ t: Number(this.runDurationSec.toFixed(1)), z: Math.round(this.phys.s), x: Number(this.phys.x.toFixed(2)) });
      }
    }

    // Check mode timers & objectives
    if (this.raceConfig.mode === 'timetrial') {
      this.timeTrialClock -= dt;
      if (this.phys.s >= this.checkpointNextM) {
        this.checkpointNextM += 1500;
        this.timeTrialClock += 15;
        this.triggerCallout('+15s CHECKPOINT', 'green');
      }
      if (this.timeTrialClock <= 0) {
        this.finishRun('timeup');
        return;
      }
    }

    if (this.raceConfig.mode === 'pursuit' || this.activeMission?.goalType === 'pursuit') {
      const targetDist = this.activeMission?.targetValue ?? 3200;
      this.rivalS += this.rivalSpeedMs * dt;
      const relZ = -(this.rivalS - this.phys.s);
      this.scenery.setGhostPose(Math.abs(relZ) < 180, -this.phys.x + 1.8, 0, relZ);
      if (this.phys.s >= targetDist) {
        this.finishRun('completed');
        return;
      }
      if (this.rivalS >= targetDist) {
        this.finishRun('rival_won');
        return;
      }
    } else if (this.save.pbGhost.length > 2) {
      // Show PB Ghost during Endless / TT
      const idx = Math.min(this.save.pbGhost.length - 1, Math.floor(this.runDurationSec * 2));
      const g = this.save.pbGhost[idx];
      const relZ = -(g.z - this.phys.s);
      this.scenery.setGhostPose(Math.abs(relZ) < 160, g.x - this.phys.x, 0, relZ);
    } else {
      this.scenery.setGhostPose(false, 0, 0, 0);
    }

    if (this.activeMission && this.activeMission.goalType !== 'pursuit') {
      this.timeTrialClock -= dt;
      const progress = this.getMissionProgress();
      if (progress >= 1.0) {
        this.finishRun('completed');
        return;
      }
      if (this.timeTrialClock <= 0) {
        this.finishRun('timeup');
        return;
      }
    }

    // Rear threat alert dot (when live mirror off)
    let rearClose = false;
    for (let i = 0; i < this.trafficWorld.cars.length; i++) {
      const c = this.trafficWorld.cars[i];
      if (!c.active) continue;
      const ds = c.s - this.phys.s;
      if (ds < -2 && ds > -18 && Math.abs(c.x - this.phys.x) < 2.2) {
        rearClose = true;
        break;
      }
    }
    this.cockpit.setRearAlert(rearClose);

    this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.15);

    this.audio.updateRide(
      true,
      this.phys.rpmNorm,
      this.input.throttle,
      this.phys.speedMs,
      this.raceConfig.weather === 'rain',
      this.save.settings.engineVolume,
      this.actionState.nitroActive ? 1 : 0
    );
  }

  /**
   * Translates Road Riot action events into scoring, cash, procedural audio,
   * instanced VFX and callouts. Returns true when the run has ended this tick.
   */
  private handleActionEvents(dt: number): boolean {
    const aEv = this.actionEvents;
    const ax = this.phys.x;
    const as = this.phys.s;
    const airY = this.actionState.airY;

    // Pedestrians are always non-combatants: hitting one ends the run.
    if (aEv.pedestrianHit) {
      this.runPedestrianHit = true;
      this.shakeAmp = Math.max(this.shakeAmp, 0.5);
      this.audio.playHurt();
      this.actionRender.spawnPop(as + 1.2, ax, 0.9, '#38bdf8', 10, 3.6);
      this.finishRun('pedestrian', 'pedestrian');
      return true;
    }
    if (aEv.wrecked || this.actionState.health <= 0) {
      this.shakeAmp = Math.max(this.shakeAmp, 0.5);
      this.audio.playHurt();
      this.actionRender.spawnPop(as, ax, 0.9, '#f97316', 10, 3.8);
      this.finishRun('wrecked', 'wrecked');
      return true;
    }

    // --- Coins & power-ups ---
    this.coinStreakTimer = Math.max(0, this.coinStreakTimer - dt);
    if (this.coinStreakTimer <= 0) this.coinStreak = 0;
    if (aEv.coinPickups > 0) {
      this.runCoins += aEv.coinPickups;
      this.runScore += aEv.coinScore;
      this.coinStreak = Math.min(12, this.coinStreak + aEv.coinPickups);
      this.coinStreakTimer = 1.6;
      this.audio.playCoin(this.coinStreak);
      this.actionRender.spawnPop(as, ax, 1.0 + airY, '#fbbf24', 3, 2.2);
    }
    for (const p of aEv.powerups) {
      this.audio.playPowerup(p);
      this.actionRender.spawnPop(
        as, ax, 1.1 + airY,
        p === 'nitro' ? '#22d3ee' : p === 'shield' ? '#60a5fa' : '#4ade80', 7, 2.8
      );
      if (p === 'nitro') this.triggerCallout('NITRO CELL +40', 'cyan');
      else if (p === 'shield') this.triggerCallout('SHIELD +45', 'cyan');
      else this.triggerCallout('REPAIR +30 HP', 'green');
      this.banter.trigger('powerup', 0.1);
    }

    // --- Energy blaster (drones are the only legal targets) ---
    if (aEv.shotsDry) this.audio.playDryFire();
    if (aEv.shotsFired.length > 0) this.audio.playBlaster();
    for (let i = 0; i < aEv.shotsFired.length; i++) {
      const shot = aEv.shotsFired[i];
      const side = shot.tx >= ax ? 1 : -1;
      this.actionRender.spawnBolt(
        as + 2.3, ax + side * 0.32, 1.02 + airY,
        as + shot.ds, shot.tx, shot.ty, 'rider'
      );
      this.actionRender.spawnPop(as + 2.45, ax + side * 0.32, 1.05 + airY, '#e0fbff', 3, 1.6);
      if (shot.hit) {
        this.actionRender.spawnPop(as + shot.ds, shot.tx, shot.ty, '#ffffff', 4, 2.8);
        this.actionRender.spawnPop(as + shot.ds, shot.tx, shot.ty, '#19e6ff', 5, 3.4);
      }
    }
    if (aEv.dronesHit > 0) this.audio.playDroneHit();
    for (let i = 0; i < aEv.dronesKilled.length; i++) {
      const k = aEv.dronesKilled[i];
      this.runDronesKilled++;
      this.runScore += ACTION_CONFIG.droneScore;
      const pan = Math.max(-1, Math.min(1, (k.x - ax) / 6));
      this.audio.playDroneExplode(pan);
      this.actionRender.spawnPop(as + k.ds, k.x, k.y, '#ffb703', 10, 4.6);
      this.actionRender.spawnPop(as + k.ds, k.x, k.y, '#ff3b30', 8, 3.4);
      this.actionRender.spawnPop(as + k.ds, k.x, k.y, '#e2e8f0', 6, 2.6);
      this.shakeAmp = Math.max(this.shakeAmp, 0.1);
      this.triggerCallout(`DRONE DOWN +${ACTION_CONFIG.droneScore}`, 'cyan');
      this.banter.trigger('drone_down', 0.15);
    }

    // --- Road hazards ---
    for (let i = 0; i < aEv.obstacleHits.length; i++) {
      const hit = aEv.obstacleHits[i];
      this.runObstacleHits++;
      this.shakeAmp = Math.max(this.shakeAmp, 0.24);
      this.audio.playHurt();
      this.scenery.emitSparks(hit.side * 0.42, 0.55, -1.5, hit.side);
      this.actionRender.spawnPop(as + Math.min(2, hit.ds), hit.x, 0.65, '#f59e0b', 8, 4.0);
      this.triggerCallout(
        hit.kind === 'barricade' ? 'BARRICADE CRASH!' : hit.kind === 'debris' ? 'DEBRIS HIT!' : 'CONE HIT!',
        'crimson'
      );
      this.banter.trigger('hit', 0.12);
    }

    // --- Drone counter-zaps ---
    this.zapCalloutCd = Math.max(0, this.zapCalloutCd - dt);
    if (aEv.droneZaps.length > 0) {
      for (const z of aEv.droneZaps) {
        // Enemy fire is a thick red/orange tracer from the drone's muzzle to the rider.
        const zs = Math.max(z.s, as + 3.2);
        const zx = z.x;
        const zy = z.y;
        this.actionRender.spawnBolt(zs, zx, zy, as + 1.15, ax + z.side * 0.16, 1.02 + airY, 'enemy');
        this.actionRender.spawnPop(zs - 0.35, zx, zy, '#ffd166', 4, 2.2);
        this.actionRender.spawnPop(zs - 0.35, zx, zy, '#ff3b1f', 5, 2.8);
        this.actionRender.spawnPop(as + 0.75, ax + z.side * 0.25, 1.02 + airY, '#ff3b30', 7, 3.4);
        this.actionRender.spawnPop(as + 0.75, ax + z.side * 0.25, 1.02 + airY, '#ffd166', 4, 2.8);
      }
      const z = aEv.droneZaps[0];
      this.audio.playDroneZap(z.side);
      this.audio.playHurt();
      this.shakeAmp = Math.max(this.shakeAmp, 0.2);
      if (this.zapCalloutCd <= 0) {
        this.triggerCallout('DRONE ZAP! -10', 'crimson');
        this.zapCalloutCd = 0.8;
      }
      this.banter.trigger('zap', 0.08);
    }

    if (aEv.shieldBreak) {
      this.audio.playShieldBreak();
      this.actionRender.spawnPop(as, ax, 1.1 + airY, '#60a5fa', 8, 3.2);
      this.triggerCallout('SHIELD DOWN!', 'crimson');
    }

    // --- Jump ramps ---
    if (aEv.jumpStarted) {
      this.audio.playJump();
      this.actionRender.spawnPop(as + 1.4, ax, 0.3, '#94a3b8', 5, 2.4);
      this.triggerCallout('LAUNCH!', 'cyan');
      this.banter.trigger('jump', 0.18);
    }
    if (aEv.jumpLanded) {
      const airBonus = Math.round(aEv.airTimeSec * ACTION_CONFIG.airScorePerSec);
      this.runAirTimeSec += aEv.airTimeSec;
      this.runScore += airBonus;
      this.audio.playLand();
      this.shakeAmp = Math.max(this.shakeAmp, 0.13);
      this.actionRender.spawnPop(as + 1.0, ax, 0.15, '#cbd5e1', 6, 2.6);
      this.triggerCallout(`AIR ${aEv.airTimeSec.toFixed(1)}s +${airBonus}`, 'green');
    }

    if (aEv.nearMissPed > 0) {
      this.runNearMissPed += aEv.nearMissPed;
      this.runScore += 120 * aEv.nearMissPed;
      this.audio.playNearMiss();
      this.triggerCallout('PEDESTRIAN NEAR MISS +120', 'green');
      this.banter.trigger('near_miss', 0.12);
    }
    if (aEv.pedestrianAlert) {
      this.audio.playPedestrianAlert(0);
      this.triggerCallout('CROSSWALK — SLOW DOWN', 'amber');
    }

    // Spatial drone proximity ping (panned by lane offset, pitch by distance)
    this.dronePingTimer -= dt;
    if (this.dronePingTimer <= 0) {
      this.dronePingTimer = 0.42;
      let near: { x: number } | null = null;
      let nearDs = Infinity;
      const ents = this.actionWorld.entities;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (!e.active || e.done || e.kind !== 'drone') continue;
        const ds = e.s - as;
        if (ds < 4 || ds > 95) continue;
        if (ds < nearDs) {
          near = e;
          nearDs = ds;
        }
      }
      if (near) {
        const pan = Math.max(-1, Math.min(1, (near.x - ax) / 5));
        this.audio.playDronePing(pan, nearDs);
      }
    }

    return false;
  }

  private getMissionProgress(): number {
    const m = this.activeMission;
    if (!m) return 0;
    switch (m.goalType) {
      case 'overtake': return this.runCloseOvertakes / m.targetValue;
      case 'distance':
      case 'pursuit': return this.phys.s / m.targetValue;
      case 'score': return this.runScore / m.targetValue;
      case 'speed_sustain': return this.runSpeedSustainSec / m.targetValue;
      case 'wrong_way': return this.runWrongWaySec / m.targetValue;
      case 'wheelie': return this.runWheelieSec / m.targetValue;
      case 'coins': return this.runCoins / m.targetValue;
      case 'drones': return this.runDronesKilled / m.targetValue;
      case 'stunts': return this.runAirTimeSec / m.targetValue;
    }
  }

  private emitHud(nowMs: number): void {
    if (nowMs - this.lastHudEmitMs < 65) return;
    this.lastHudEmitMs = nowMs;

    const targetDist = this.activeMission?.targetValue ?? 3200;
    const isPursuit = this.raceConfig.mode === 'pursuit' || this.activeMission?.goalType === 'pursuit';
    const mLabel = this.activeMission
      ? `M${String(this.activeMission.index).padStart(2, '0')} · ${this.activeMission.title}`
      : this.raceConfig.mode === 'pursuit'
        ? `Pursuit (${(targetDist / 1000).toFixed(1)} km)`
        : this.raceConfig.mode === 'riot'
          ? 'ROAD RIOT'
          : '';

    // Lock-on reticle projection: drones are the only valid lock targets.
    let retX = 50;
    let retY = 50;
    let retVisible = false;
    if (this.actionState.lockActive && this.actionState.lockId !== 0) {
      const ents = this.actionWorld.entities;
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        if (e.id !== this.actionState.lockId || !e.active || e.done) continue;
        sampleRelativeRoadOffset(e.s, this.phys.s, this.raceConfig.biome, this.tmpActionRoad);
        this.tmpProj.set(
          this.tmpActionRoad.x - this.phys.x + e.x,
          this.tmpActionRoad.y + e.y,
          -(e.s - this.phys.s)
        ).project(this.camera);
        if (this.tmpProj.z > -1 && this.tmpProj.z < 1 && Math.abs(this.tmpProj.x) <= 1.15 && Math.abs(this.tmpProj.y) <= 1.15) {
          retX = Math.max(4, Math.min(96, (this.tmpProj.x * 0.5 + 0.5) * 100));
          retY = Math.max(6, Math.min(94, (-this.tmpProj.y * 0.5 + 0.5) * 100));
          retVisible = true;
        }
        break;
      }
    }
    this.reticleX = retX;
    this.reticleY = retY;
    this.reticleVisible = retVisible;

    const actionCash = this.runCoins * 5 + this.runDronesKilled * 40 + this.runFireCash + Math.round(this.runAirTimeSec * 15) + this.runNearMissPed * 10;

    this.callbacks.onHudUpdate({
      speedKmh: this.phys.speedMs * 3.6,
      gear: this.phys.gear,
      score: Math.round(this.runScore),
      cashRun: Math.round((this.phys.s / 1000) * 40 + this.runCashOvertakes + this.runCashWheelie + this.runCashWrongWay) + actionCash,
      combo: this.phys.combo,
      comboTimer: this.phys.comboTimer,
      distanceM: Math.round(this.phys.s),
      timeRemainingSec: this.raceConfig.mode === 'timetrial' || this.activeMission ? Math.max(0, this.timeTrialClock) : null,
      missionLabel: mLabel,
      missionProgressPct: this.activeMission
        ? Math.min(100, Math.round(this.getMissionProgress() * 100))
        : this.raceConfig.mode === 'riot'
          ? Math.min(100, Math.round((this.runScore / 8000) * 100))
          : 0,
      rivalGapM: isPursuit ? Math.round(this.phys.s - this.rivalS) : null,
      wrongWay: this.phys.inWrongWay,
      wheelie: this.phys.wheelieActive,
      slipstream: this.phys.inSlipstream,
      highBeam: this.input.highBeam,
      hornReady: this.phys.hornCooldown === 0,
      fps: this.adaptiveScale.lastFps,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      resScale: this.adaptiveScale.getScale(),
      calloutText: this.calloutTimer > 0 ? this.calloutText : '',
      calloutTone: this.calloutTone,
      calloutSeq: this.calloutSeq,
      steer: this.input.steer,
      cameraMode: this.cameraMode,
      health: this.actionState.health,
      maxHealth: this.actionState.maxHealth,
      shield: this.actionState.shield,
      nitro: this.actionState.nitro,
      blaster: this.actionState.blaster,
      nitroActive: this.actionState.nitroActive,
      airborne: this.actionState.airborne,
      airTimeSec: this.actionState.airborne ? this.actionState.airTime : 0,
      pedAlert: this.actionState.pedAlertTimer > 0,
      damageFlash: this.actionState.damageFlash,
      hitMarker: this.actionState.hitMarker,
      lockActive: this.actionState.lockActive,
      lockName: this.actionState.lockName,
      lockVariant: this.actionState.lockVariant as DroneVariant,
      lockPhase: this.actionState.lockPhase,
      reticleX: this.reticleX,
      reticleY: this.reticleY,
      reticleVisible: this.reticleVisible,
      coinsRun: this.runCoins,
      dronesRun: this.runDronesKilled,
      banterText: this.banterTimer > 0 ? this.banterText : '',
      banterSpeaker: this.banterSpeaker,
      banterSeq: this.banterSeq
    });
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const wallDt = Math.min(0.05, Math.max(0.0001, (nowMs - this.lastWallMs) / 1000));
    this.lastWallMs = nowMs;

    // Optional FPS cap
    const cap = this.save.settings.fpsCap;
    if (cap > 0) {
      this.renderThrottleAcc += wallDt;
      if (this.renderThrottleAcc < 1 / cap - 0.002) return;
      this.renderThrottleAcc = 0;
    }

    if (this.adaptiveScale.tick(wallDt, this.save.settings.adaptiveDpr && this.mode === 'race' && !this.paused)) {
      this.handleResize();
    }

    if (this.mode === 'garage') {
      if (!this.garageDragging) this.garageYaw += wallDt * 0.24;
      this.showroom.setRotation(this.garageYaw);
      this.showroom.update(wallDt, nowMs / 1000);
      this.renderer.render(this.garageScene, this.garageCamera);
      return;
    }

    if (!this.paused) {
      this.accumulator += wallDt;
      const FIXED_DT = 1 / 60;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 4) {
        this.stepFixed(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
        if (this.mode !== 'race') return;
      }
    }

    // Update visuals
    const dtVis = this.paused ? 0 : wallDt;
    const speedKmh = this.phys.speedMs * 3.6;
    const warpNorm = Math.max(0, Math.min(1, (speedKmh - 100) / 210));
    const targetFov = this.cameraMode === 'first'
      ? this.save.settings.fov + warpNorm * 14 * this.save.settings.fovWarpPercent + (this.phys.inSlipstream ? -2.2 : 0)
      : this.save.settings.fov * (this.cameraMode === 'third' ? 0.9 : 0.84)
        + warpNorm * 12 * this.save.settings.fovWarpPercent
        + (this.phys.inSlipstream ? -1.5 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * 0.1;
    this.camera.updateProjectionMatrix();

    const shake = this.shakeAmp * this.save.settings.screenShakePercent;
    const hiVib = speedKmh > 190 ? ((speedKmh - 190) / 140) * 0.015 * this.save.settings.screenShakePercent : 0;
    const sx = (Math.random() - 0.5) * (shake * 0.22 + hiVib);
    const sy = (Math.random() - 0.5) * (shake * 0.18 + hiVib);

    this.road.update(this.phys.s, this.phys.x);
    this.scenery.update(this.phys.s, this.phys.x, this.phys.speedMs, dtVis);
    this.trafficRender.update(this.trafficWorld.cars, this.phys.s, this.phys.x, this.raceConfig.biome, nowMs / 1000);
    this.actionRender.update(
      this.actionWorld.entities, this.phys.s, this.phys.x, this.raceConfig.biome,
      nowMs / 1000, dtVis, this.actionState
    );

    const airY = this.actionState.airY;
    const airPitch = this.actionState.airborne
      ? Math.max(-0.22, Math.min(0.2, this.actionState.airVy * 0.03))
      : 0;

    if (this.cameraMode === 'first') {
      this.cockpit.group.visible = true;
      this.playerRig.root.visible = false;
      this.camInit = false;
      const pose = computeCockpitPose(
        this.save.settings.cameraElevation,
        airY,
        this.phys.wheeliePitch,
        this.phys.leanRad,
        this.save.settings.cameraLeanPercent,
        airPitch
      );
      this.camera.position.set(sx, pose.y + sy, pose.z);
      this.camera.rotation.set(pose.pitch, 0, pose.roll);
      this.cockpit.group.position.y = pose.cockpitY;
      this.cockpit.update(
        this.input.steer,
        this.input.throttle,
        this.input.brake,
        speedKmh,
        this.phys.gear,
        this.phys.rpmNorm,
        this.phys.wheelieActive,
        this.input.highBeam,
        this.save.settings.speedUnit,
        nowMs
      );
    } else {
      this.cockpit.group.visible = false;
      this.playerRig.root.visible = true;
      // Scene geometry is rendered relative to the rider (road offset -playerX),
      // so the rig lives at scene x=0 and stays locked to its true lane/road offset.
      this.playerRig.root.position.set(0, airY, 0);
      this.playerRig.update(dtVis, {
        speedKmh,
        steer: this.input.steer,
        throttle: this.input.throttle,
        brake: this.input.brake,
        leanRad: this.phys.leanRad,
        wheeliePitch: this.phys.wheeliePitch + airPitch,
        wheelieActive: this.phys.wheelieActive,
        crashed: this.phys.crashed
      });
      this.playerRig.updateWeapons(dtVis, this.actionState.blaster / 100, nowMs / 1000);
      this.playerRig.fireMachineGun();
      this.updateChaseCamera(wallDt, speedKmh, shake, hiVib);
    }

    // Optional live rear-view mirror (throttled 30 Hz on Med/High)
    if (this.cameraMode === 'first') {
      this.mirror.render(this.renderer, this.raceScene, this.cockpit.group, this.phys.x, this.save.settings.liveMirror);
    }

    this.renderer.render(this.raceScene, this.camera);
    this.emitHud(nowMs);
  };

  private updateChaseCamera(wallDt: number, speedKmh: number, shake: number, hiVib: number): void {
    const dt = Math.max(0.0005, Math.min(0.05, wallDt));
    const lean = this.phys.leanRad;
    const wp = this.phys.wheeliePitch;
    const bikeX = 0; // rider stays at scene origin; road/traffic slide by -playerX
    const airY = this.actionState.airY;
    this.cineTime += dt;
    const t = this.cineTime;

    let tx: number, ty: number, tz: number, lx: number, ly: number, lz: number, roll: number;
    if (this.cameraMode === 'third') {
      const rig = computeChaseRig(
        this.save.settings.cameraElevation,
        speedKmh,
        lean,
        this.phys.vx,
        wp,
        airY,
        this.input.steer
      );
      tx = bikeX + rig.tx;
      ty = rig.ty;
      tz = rig.tz;
      lx = bikeX + rig.lx;
      ly = rig.ly;
      lz = rig.lz;
      roll = rig.roll;
    } else {
      // Low front three-quarter cinematic tracking shot
      const a = 0.92 + Math.sin(t * 0.34) * 0.42;
      const r = 4.25 - Math.min(0.5, speedKmh / 520);
      tx = bikeX + Math.sin(a) * r;
      ty = 0.92 + Math.sin(t * 0.52) * 0.22 + wp * 0.3 + airY;
      tz = -Math.cos(a) * r;
      lx = bikeX + Math.sin(-lean) * 0.3;
      ly = 0.94 + wp * 0.35 + airY;
      lz = 0.15;
      roll = -lean * 0.18;
    }

    const k = this.camInit ? 1 - Math.exp(-dt * 7.5) : 1;
    const kl = this.camInit ? 1 - Math.exp(-dt * 11) : 1;
    this.camPosX += (tx - this.camPosX) * k;
    this.camPosY += (ty - this.camPosY) * k;
    this.camPosZ += (tz - this.camPosZ) * k;
    this.camLookX += (lx - this.camLookX) * kl;
    this.camLookY += (ly - this.camLookY) * kl;
    this.camLookZ += (lz - this.camLookZ) * kl;
    this.camRoll += (roll - this.camRoll) * k;
    this.camInit = true;

    const sh = shake * 0.9 + hiVib * 0.65;
    const shx = (Math.random() - 0.5) * sh * 0.3;
    const shy = (Math.random() - 0.5) * sh * 0.22;
    this.camera.position.set(this.camPosX + shx, Math.max(0.35, this.camPosY + shy), this.camPosZ);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
    this.camera.rotateZ(this.camRoll + (Math.random() - 0.5) * sh * 0.06);
  }
}
