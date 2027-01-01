import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import {
  CircuitComponent,
  CircuitWire,
  CircuitPin,
  ComponentType,
  SimulationResult,
  ViewMode,
  GlassTheme,
  MultimeterState,
  OscilloscopeState,
  ToastNotification,
} from './types/circuit';
import { COMPONENT_REGISTRY, getComponentPins } from './engine/ComponentRegistry';
import { MnaCircuitSolver } from './engine/MnaSolver';
import { meterSample, meterSource, SampleBuffer, SIM_DT } from './engine/instruments';
import { ParticleSystem } from './engine/Particles';
import { CanvasRenderer, type RenderContext } from './rendering/CanvasRenderer';
import { GLASS_THEMES } from './theme/glassTheme';
import { soundFX } from './audio/SoundFX';
import { CHALLENGE_LEVELS } from './data/challenges';
import { getWireLayout } from './rendering/wireRouter';
import { PRESET_CIRCUITS } from './data/presets';
import { REAL_EXPERIMENTS, RealExperiment, getLocalizedExperiment } from './data/realExperiments';
import { i18n } from './services/i18nService';
import { TopBar, MainNavScreen } from './components/TopBar';
import { BottomNav3D } from './components/BottomNav3D';
import { RealEnvironmentWidget } from './components/RealEnvironmentWidget';
import { ComponentDrawer } from './components/ComponentDrawer';
import { DockedLabHUD } from './components/DockedLabHUD';
import { InspectorModal } from './components/InspectorModal';
import { LogicTruthTableDrawer } from './components/LogicTruthTableDrawer';
import { Multimeter } from './components/instruments/Multimeter';
import { Oscilloscope, SCOPE_HISTORY } from './components/instruments/Oscilloscope';
import { ChallengePanel } from './components/ChallengePanel';
import {
  InteractiveTutorial,
  TUTORIAL_CIRCUIT,
  TUTORIAL_STORAGE_KEY,
} from './components/InteractiveTutorial';
import { billingService } from './services/billingService';
import { isLowEndDevice } from './utils/devicePerf';
import { adService } from './services/adService';
import { playStoreService } from './services/playStoreService';
import { notificationService } from './services/notificationService';
import { useI18n } from './services/i18nService';
import { ToastContainer } from './components/Toast';
import { getPerfTier } from './utils/devicePerf';
import { NativeBridge } from './utils/nativeBridge';
import { gameProgressService } from './services/gameProgressService';
import { useCircuitHistory, CircuitSnapshot } from './hooks/useCircuitHistory';
import { AUTOSAVE_STORAGE_KEY } from './services/circuitStorageService';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Activity,
  Zap,
  RotateCw,
  Copy,
  Trash2,
  Gauge,
  Wrench,
  MousePointer,
  GitCommit,
  Crosshair,
  Move,
  Trophy,
  Rotate3d,
  BookOpen,
  Undo2,
  Redo2,
  Eye,
} from 'lucide-react';

const WIRE_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#e2e8f0'];

const Lab3DView = lazy(() =>
  import('./components/3d/Lab3DView').then((m) => ({ default: m.Lab3DView }))
);
const InstrumentsDashboard = lazy(() =>
  import('./components/instruments/InstrumentsDashboard').then((m) => ({
    default: m.InstrumentsDashboard,
  }))
);
const RealLabModal = lazy(() =>
  import('./components/RealLabModal').then((m) => ({ default: m.RealLabModal }))
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal }))
);
const PresetsModal = lazy(() =>
  import('./components/PresetsModal').then((m) => ({ default: m.PresetsModal }))
);
const PrivacyPolicyModal = lazy(() =>
  import('./components/PrivacyPolicyModal').then((m) => ({ default: m.PrivacyPolicyModal }))
);
const ProUpgradeModal = lazy(() =>
  import('./components/ProUpgradeModal').then((m) => ({ default: m.ProUpgradeModal }))
);
const RatingModal = lazy(() =>
  import('./components/RatingModal').then((m) => ({ default: m.RatingModal }))
);
const SparksShopModal = lazy(() =>
  import('./components/SparksShopModal').then((m) => ({ default: m.SparksShopModal }))
);
const LabReportModal = lazy(() =>
  import('./components/LabReportModal').then((m) => ({ default: m.LabReportModal }))
);

const CyberGlassLoader: React.FC<{ label?: string; overlay?: boolean }> = ({
  label = 'Loading module...',
  overlay = false,
}) => (
  <div
    className={
      overlay
        ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm pointer-events-none'
        : 'w-full h-full flex items-center justify-center bg-slate-950/60'
    }
  >
    <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-cyan-500/25 shadow-[0_0_24px_rgba(34,211,238,0.12)]">
      <span className="w-4 h-4 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
      <span className="text-xs font-mono tracking-wide text-cyan-200/90">{label}</span>
    </div>
  </div>
);

/** Which board each simulation result was worked out for */
const simulatedBoard = new WeakMap<SimulationResult, CircuitComponent[]>();

function getResponsiveCamera(
  isTutorial = false,
  comps?: CircuitComponent[],
  gridSize: number = 24,
  avoidPanel = false, // keep the circuit clear of the open real-experiment panel
  wires: CircuitWire[] = []
): { pan: { x: number; y: number }; zoom: number } {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  const isMobile = w < 640;

  let leftPad = isMobile ? 20 : 40;
  const rightPad = isMobile ? 68 : 84;
  let topPad = isMobile ? 110 : 90;
  let bottomPad = isMobile ? (isTutorial ? 220 : 270) : 180;

  const panel = avoidPanel ? document.querySelector('[data-real-env-panel]')?.getBoundingClientRect() : undefined;
  if (panel) {
    if (isMobile) {
      leftPad = 8;
      topPad = panel.bottom + 8;
      bottomPad +=
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ad-banner-height')) || 0;
    } else if (w >= 1024) {
      leftPad = panel.right + 16;
    }
  }

  const availW = Math.max(120, w - leftPad - rightPad);
  const availH = Math.max(panel ? 80 : 120, h - topPad - bottomPad);
  const safeCenterX = leftPad + availW / 2;
  const safeCenterY = topPad + availH / 2;

  if (comps && comps.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const c of comps) {
      const cx = c.x * gridSize;
      const cy = c.y * gridSize;
      minX = Math.min(minX, cx - 44);
      maxX = Math.max(maxX, cx + 44);
      minY = Math.min(minY, cy - 36);
      maxY = Math.max(maxY, cy + 36);
      for (const p of getComponentPins(c)) {
        const px = p.x * gridSize;
        const py = p.y * gridSize;
        minX = Math.min(minX, px - 22);
        maxX = Math.max(maxX, px + 22);
        minY = Math.min(minY, py - 22);
        maxY = Math.max(maxY, py + 22);
      }
    }
    for (const route of getWireLayout(comps, wires, 'cables').routes.values()) {
      for (const p of route.points) {
        minX = Math.min(minX, p.x * gridSize - 8);
        maxX = Math.max(maxX, p.x * gridSize + 8);
        minY = Math.min(minY, p.y * gridSize - 8);
        maxY = Math.max(maxY, p.y * gridSize + 8);
      }
    }

    const bboxW = Math.max(120, maxX - minX);
    const bboxH = Math.max(96, maxY - minY);
    const bboxCenterX = (minX + maxX) / 2;
    const bboxCenterY = (minY + maxY) / 2;

    const maxZoom = isMobile ? (isTutorial ? 1.05 : 1.0) : isTutorial ? 1.25 : 1.18;
    const fitZoom = Math.max(panel ? 0.3 : 0.42, Math.min(maxZoom, Math.min(availW / bboxW, availH / bboxH)));

    return {
      zoom: Number(fitZoom.toFixed(3)),
      pan: {
        x: Math.round(safeCenterX - bboxCenterX * fitZoom),
        y: Math.round(safeCenterY - bboxCenterY * fitZoom),
      },
    };
  }

  if (isTutorial) {
    return {
      zoom: isMobile ? 0.85 : 1.2,
      pan: { x: Math.round(safeCenterX), y: Math.round(safeCenterY) },
    };
  }
  return {
    zoom: isMobile ? 0.56 : 1.02,
    pan: { x: Math.round(safeCenterX), y: Math.round(safeCenterY) },
  };
}

function shouldRunInitialTutorial(): boolean {
  try {
    if (typeof window !== 'undefined' && window.location.hash.includes('#circuit=')) {
      return false;
    }
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) !== 'true';
  } catch {
    return true;
  }
}

type ProbeState = MultimeterState['redProbe'];

/** Loose multimeter probes lie above the meter, or below it when it sits near the top */
const probeRestY = (meterY: number) => (meterY > window.innerHeight / 2 ? meterY - 60 : meterY + 220);

/** Moves an unclipped probe to a screen position; a clipped one stays on its pin */
function restProbe(
  probe: ProbeState,
  screenX: number,
  screenY: number,
  { pan, zoom }: { pan: { x: number; y: number }; zoom: number }
): ProbeState {
  if (probe.attachedPinId) return probe;
  return {
    ...probe,
    x: (Math.min(screenX, window.innerWidth - 90) - pan.x) / zoom,
    y: (Math.min(screenY, window.innerHeight - 190) - pan.y) / zoom,
  };
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Mat or grid behind the circuit canvas */
  const boardCanvasRef = useRef<HTMLCanvasElement>(null);
  const lastFrameRef = useRef<RenderContext | null>(null);

  // Core Simulation & Rendering instances
  const solverRef = useRef<MnaCircuitSolver>(new MnaCircuitSolver());
  const rendererRef = useRef<CanvasRenderer>(new CanvasRenderer());
  const particleSystemRef = useRef<ParticleSystem>(new ParticleSystem());

  // Application State (Full 3D Lab Mode by Default)
  const [activeScreen, setActiveScreen] = useState<MainNavScreen>('3d');
  const [activeCanvasTool, setActiveCanvasTool] = useState<'select' | 'wire' | 'probe' | 'pan'>('select');
  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [glassTheme, setGlassTheme] = useState<GlassTheme>(() => {
    return (localStorage.getItem('electrolab_glass_theme') as GlassTheme) || 'cyber';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-glass-theme', glassTheme);
    localStorage.setItem('electrolab_glass_theme', glassTheme);
  }, [glassTheme]);

  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [willItBlow, setWillItBlow] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [gameMode, setGameMode] = useState<'sandbox' | 'challenge'>('sandbox');
  const [currentLevelIndex, setCurrentLevelIndex] = useState<number>(0);
  /** Puzzle whose parts are on the board; null while another circuit is */
  const [loadedLevelId, setLoadedLevelId] = useState<string | null>(null);
  /** The user's own circuit, kept while a puzzle is on the board */
  const ownCircuitRef = useRef<CircuitSnapshot | null>(null);

  // Circuit components & wires
  const [components, setComponents] = useState<CircuitComponent[]>([]);
  const [wires, setWires] = useState<CircuitWire[]>([]);
  const componentsRef = useRef<CircuitComponent[]>(components);
  const wiresRef = useRef<CircuitWire[]>(wires);
  componentsRef.current = components;
  wiresRef.current = wires;

  const {
    canUndo,
    canRedo,
    pushSnapshot,
    undo: popUndo,
    redo: popRedo,
    clearHistory,
  } = useCircuitHistory();
  const dragStartSnapshotRef = useRef<CircuitSnapshot | null>(null);
  const dragStartPosRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const hasRestoredInitialRef = useRef<boolean>(false);

  // Selection & Wiring Interaction
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [wiringFromPinId, setWiringFromPinId] = useState<string | null>(null);
  const hoveredPinIdRef = useRef<string | null>(null);
  const mouseWorldPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Modals & Toasts
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [showPresetsModal, setShowPresetsModal] = useState<boolean>(false);
  const [showRealLabModal, setShowRealLabModal] = useState<boolean>(false);
  const [activeRealExperiment, setActiveRealExperiment] = useState<RealExperiment | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showProModal, setShowProModal] = useState<boolean>(false);
  const [proHighlightReason, setProHighlightReason] = useState<string | undefined>(undefined);
  const [proInitialSection, setProInitialSection] = useState<'pro' | 'addons'>('pro');
  const [showRatingModal, setShowRatingModal] = useState<boolean>(false);
  const [showSparksShopModal, setShowSparksShopModal] = useState<boolean>(false);
  const [showLabReportModal, setShowLabReportModal] = useState<boolean>(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState<boolean>(false);
  const { t } = useI18n();
  // Clears every bar and panel off the board until the user brings them back
  const [controlsHidden, setControlsHidden] = useState<boolean>(false);
  const [activeExperimentTitle, setActiveExperimentTitle] = useState<string | null>(null);
  const live3dSnapshotRef = useRef<(() => string | null) | null>(null);
  const [tutorialActive, setTutorialActive] = useState<boolean>(() => shouldRunInitialTutorial());
  const [componentDrawerOpen, setComponentDrawerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  const [componentDrawerExpanded, setComponentDrawerExpanded] = useState<boolean>(false);
  const [componentDrawerHeight, setComponentDrawerHeight] = useState<number>(0);
  const [reset3dCameraTrigger, setReset3dCameraTrigger] = useState<number>(0);
  const [isPro, setIsPro] = useState<boolean>(billingService.isPro);
  const [hasLogicPack, setHasLogicPack] = useState<boolean>(() => billingService.hasLogicPack());
  const [hasSensorsPack, setHasSensorsPack] = useState<boolean>(() => billingService.hasSensorsPack());
  const [hasPdfPack, setHasPdfPack] = useState<boolean>(() => billingService.hasPdfPack());

  const openProModal = useCallback((reason?: string) => {
    setProHighlightReason(reason);
    setShowProModal(true);
  }, []);

  const handleOpenLabReport = useCallback(() => {
    if (billingService.hasPdfPack()) {
      setShowLabReportModal(true);
    } else {
      openProModal('Unlock Multi-Page PDF Lab Report & BOM Export');
    }
  }, [openProModal]);

  const handleRegister3DSnapshot = useCallback((fn: (() => string | null) | null) => {
    live3dSnapshotRef.current = fn;
  }, []);
  const [bannerSafeOffset, setBannerSafeOffset] = useState<number>(() => adService.getBannerMetrics().safeOffset);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [floatingPopups, setFloatingPopups] = useState<
    { id: string; text: string; x: number; y: number; tone: 'xp' | 'sparks' | 'danger' }[]
  >([]);
  const [isScreenShaking, setIsScreenShaking] = useState<boolean>(false);

  const handleDrawerLayoutChange = useCallback(
    (layout: { isOpen: boolean; isExpanded: boolean; height: number }) => {
      setComponentDrawerOpen(layout.isOpen);
      setComponentDrawerExpanded(layout.isExpanded);
      setComponentDrawerHeight(layout.height);
    },
    []
  );

  const spawnFloatingPopup = useCallback(
    (text: string, screenX: number, screenY: number, tone: 'xp' | 'sparks' | 'danger' = 'xp') => {
      const id = `fp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setFloatingPopups((prev) => [...prev.slice(-6), { id, text, x: screenX, y: screenY, tone }]);
      setTimeout(() => {
        setFloatingPopups((prev) => prev.filter((p) => p.id !== id));
      }, 1400);
    },
    []
  );

  const clearToasts = useCallback(() => setToasts([]), []);

  const triggerScreenShake = useCallback(() => {
    setIsScreenShaking(false);
    requestAnimationFrame(() => setIsScreenShaking(true));
    setTimeout(() => setIsScreenShaking(false), 420);
  }, []);

  // Camera Pan & Zoom (responsive for mobile & desktop)
  const initialCam = getResponsiveCamera(tutorialActive);
  const [pan, setPan] = useState<{ x: number; y: number }>(() => initialCam.pan);
  const [zoom, setZoom] = useState<number>(() => initialCam.zoom);

  // Dragging State: Component, Board Pan, or Lab Probes
  const isPanningRef = useRef<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingCompIdRef = useRef<string | null>(null);
  const dragCompOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingProbeRef = useRef<'red' | 'black' | 'scope_ch1' | 'scope_ch2' | null>(null);
  const screenSwitchCountRef = useRef<number>(0);

  // Instruments State
  const [multimeter, setMultimeter] = useState<MultimeterState>({
    enabled: false,
    x: 8,
    y: Math.max(90, window.innerHeight - 330),
    mode: 'voltage_dc',
    redProbe: { x: 100, y: 300, attachedPinId: null },
    blackProbe: { x: 150, y: 300, attachedPinId: null },
    value: 0,
    readingText: '0.000',
    unit: 'V',
    isBeeping: false,
  });

  const [oscilloscope, setOscilloscope] = useState<OscilloscopeState>({
    enabled: false,
    x: Math.max(10, window.innerWidth - 404),
    y: 80,
    timeDivMs: 10,
    voltsDiv: 2.0,
    probe: { x: Math.max(40, window.innerWidth - 280), y: 280, attachedPinId: null },
    probe2: { x: Math.max(80, window.innerWidth - 230), y: 280, attachedPinId: null },
    groundProbe: { x: Math.max(80, window.innerWidth - 240), y: 280, attachedPinId: null },
    triggerMode: 'auto',
    triggerEdge: 'rise',
    triggerLevel: null,
    running: true,
    samples: [],
    displayMode: 'waveform',
    fftData: [],
    detectedFreq: 0,
  });

  // Instrument sample history, filled once per solver step
  const [dmmHistory] = useState(() => new SampleBuffer(200));
  const [scopeHistory] = useState(() => ({
    ch1: new SampleBuffer(SCOPE_HISTORY),
    ch2: new SampleBuffer(SCOPE_HISTORY),
  }));

  // Live simulation results
  const [simResult, setSimResult] = useState<SimulationResult>({
    nodeVoltages: new Map(),
    pinToNode: new Map(),
    pinVoltages: new Map(),
    branchCurrents: new Map(),
    componentPower: new Map(),
    blownComponents: new Set(),
    oscilloscopeVoltage: 0,
    buzzerActive: false,
    buzzerFreq: 0,
    buzzerVolume: 0,
    hasShortCircuit: false,
    totalCurrent: 0,
    totalPower: 0,
    activeNodeCount: 0,
    timerFrequencies: new Map(),
    simTime: 0,
  });

  const gridSize = 24;
  const simResultRef = useRef<SimulationResult>(simResult);
  const lastUiSimSyncRef = useRef<number>(0);
  const prevBlownRef = useRef<Set<string>>(new Set());
  const prevShortCircuitRef = useRef<boolean>(false);
  const pin3DProjectorRef = useRef<((pinId: string) => { x: number; y: number } | null) | null>(null);
  const handleRegister3DPinProjector = useCallback(
    (fn: ((pinId: string) => { x: number; y: number } | null) | null) => {
      pin3DProjectorRef.current = fn;
    },
    []
  );

  // Toast dispatch helper
  const addToast = useCallback(
    (
      type: ToastNotification['type'],
      title: string,
      message: string,
      action?: { label: string; onClick: () => void },
      durationMs?: number
    ) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message, timestamp: Date.now(), action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs ?? (action ? 9000 : 4500));
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Native Android initialization & Back Button handling
  const lastBackPressRef = useRef<number>(0);
  useEffect(() => {
    NativeBridge.init();

    const unregisterBack = NativeBridge.registerBackButton(() => {
      // 1. Active modal/drawer open -> close that modal/drawer first
      if (showLabReportModal) {
        setShowLabReportModal(false);
        return true;
      }
      if (showShareModal) {
        setShowShareModal(false);
        return true;
      }
      if (showPresetsModal) {
        setShowPresetsModal(false);
        return true;
      }
      if (showRealLabModal) {
        setShowRealLabModal(false);
        return true;
      }
      if (showSparksShopModal) {
        setShowSparksShopModal(false);
        return true;
      }
      if (showSettingsDrawer) {
        setShowSettingsDrawer(false);
        return true;
      }
      if (showPrivacyModal) {
        setShowPrivacyModal(false);
        return true;
      }
      if (showProModal) {
        setShowProModal(false);
        return true;
      }
      if (showRatingModal) {
        setShowRatingModal(false);
        return true;
      }
      // 2. Controls hidden -> bring them back
      if (controlsHidden) {
        setControlsHidden(false);
        return true;
      }
      // 3. Active component selected / active wiring mode -> clear selection/wiring
      if (selectedComponentId) {
        setSelectedComponentId(null);
        return true;
      }
      if (wiringFromPinId) {
        setWiringFromPinId(null);
        return true;
      }
      // 4. Main screen -> double-back-to-exit
      const now = Date.now();
      if (lastBackPressRef.current && now - lastBackPressRef.current < 2000) {
        return false; // allow exit
      }
      lastBackPressRef.current = now;
      addToast('info', 'Press Back Again', 'Tap back once more to exit.');
      NativeBridge.haptic('light');
      return true;
    });

    return () => {
      unregisterBack();
    };
  }, [
    controlsHidden,
    showLabReportModal,
    showShareModal,
    showPresetsModal,
    showRealLabModal,
    showSparksShopModal,
    showSettingsDrawer,
    showPrivacyModal,
    showProModal,
    showRatingModal,
    selectedComponentId,
    wiringFromPinId,
    addToast,
  ]);

  // 1. Google Play Billing check & Auto-revocation on Refund + AdMob Init
  useEffect(() => {
    // 1. Google Play Billing check & Auto-revocation on Refund + AdMob Init
    // Deferred behind first paint so cold launch stays responsive on Android WebView
    const scheduleIdle = (fn: () => void, fallbackMs: number): (() => void) => {
      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        const id = win.requestIdleCallback(fn, { timeout: fallbackMs });
        return () => win.cancelIdleCallback?.(id);
      }
      const timer = window.setTimeout(fn, fallbackMs);
      return () => window.clearTimeout(timer);
    };

    let hasCompletedInit = false;
    const cancelDeferredStartup = scheduleIdle(() => {
      billingService.init().then((proActive) => {
        hasCompletedInit = true;
        setIsPro(proActive);
        if (proActive) {
          addToast('info', 'ElectroLab Pro Active', 'Verified via Google Play. All features unlocked.');
          adService.removeBanner().catch(() => {});
        } else {
          adService.init().then(() => {
            adService.showBanner().catch(() => {});
          });
        }
      });
    }, 800);

    const unsubBanner = adService.onBannerHeightChange(({ safeOffset }) => {
      setBannerSafeOffset(safeOffset);
    });

    const unsub = billingService.onProStatusChange((proActive) => {
      setIsPro(proActive);
      setHasLogicPack(billingService.hasLogicPack());
      setHasSensorsPack(billingService.hasSensorsPack());
      setHasPdfPack(billingService.hasPdfPack());
      if (proActive) {
        adService.removeBanner().catch(() => {});
      } else if (hasCompletedInit) {
        adService.showBanner().catch(() => {});
      }
    });
    const unsubEntitlement = billingService.onEntitlementChange(() => {
      setHasLogicPack(billingService.hasLogicPack());
      setHasSensorsPack(billingService.hasSensorsPack());
      setHasPdfPack(billingService.hasPdfPack());
    });
    return () => {
      cancelDeferredStartup();
      unsubBanner();
      unsub();
      unsubEntitlement();
    };
  }, [addToast]);

  // A reminder can switch screens by itself; never leave the user there without controls
  useEffect(() => {
    setControlsHidden(false);
  }, [activeScreen, gameMode]);

  const handlePuzzleSolved = useCallback(() => {
    clearToasts();
    setControlsHidden(false); // the result card is part of the puzzle panel
  }, [clearToasts]);

  const is3DVisible = activeScreen !== 'instruments' && (activeScreen === '3d' || viewMode === '3d');
  const [hasMounted3D, setHasMounted3D] = useState<boolean>(true);
  useEffect(() => {
    if (is3DVisible && !hasMounted3D) {
      setHasMounted3D(true);
    }
  }, [is3DVisible, hasMounted3D]);

  // 1a. Hide native AdMob banner whenever any modal overlay is open (prevents accidental clicks & AdMob policy violations)
  const hasOverlayModal =
    showShareModal ||
    showPresetsModal ||
    showRealLabModal ||
    showSparksShopModal ||
    showPrivacyModal ||
    showProModal ||
    showRatingModal ||
    showLabReportModal;

  const isUiOverlayOpenRef = useRef<boolean>(false);
  useEffect(() => {
    isUiOverlayOpenRef.current = hasOverlayModal || showSettingsDrawer;
  }, [hasOverlayModal, showSettingsDrawer]);

  useEffect(() => {
    adService.setOverlayOpen('app_modal', hasOverlayModal).catch(() => {});
    if (hasOverlayModal) {
      setToasts([]);
    }
  }, [hasOverlayModal]);

  // 1b. Google Play Store In-App Updates & Live Direct Connection
  useEffect(() => {
    const updateTimer = window.setTimeout(() => {
      playStoreService.checkForUpdate().then((updateInfo) => {
        if (updateInfo.updateAvailable) {
          addToast(
            'info',
            'Play Store Update Available',
            `A new version of ElectroLab (v${updateInfo.availableVersionCode}) is ready on Google Play.`,
            {
              label: 'Update Now',
              onClick: () => {
                if (updateInfo.immediateUpdateAllowed) {
                  playStoreService.startImmediateUpdate();
                } else {
                  playStoreService.startFlexibleUpdate();
                }
              },
            }
          );
        }
      });
    }, 1500);

    const unsubDownload = playStoreService.onDownloadComplete(() => {
      addToast(
        'success',
        'Update Ready to Install',
        'Update downloaded in background. Restart to apply new features.',
        {
          label: 'Restart Now',
          onClick: () => playStoreService.completeFlexibleUpdate(),
        }
      );
    });

    return () => {
      window.clearTimeout(updateTimer);
      unsubDownload();
    };
  }, [addToast]);

  // 1c. Daily Reminders & Local Notifications (Automatic 7:30 PM retention scheduler)
  // Deferred slightly behind first paint to reduce cold launch frame drops
  useEffect(() => {
    const notifTimer = window.setTimeout(() => {
      notificationService.init();
    }, 1000);

    const unsubAction = notificationService.onAction((payload) => {
      try {
        NativeBridge.haptic('medium');
        soundFX.playClick();

        if (payload.target === 'challenge') {
          setGameMode('challenge');
          if (typeof payload.level === 'number' && payload.level >= 0 && payload.level < CHALLENGE_LEVELS.length) {
            setCurrentLevelIndex(payload.level);
          }
          setActiveScreen('circuit');
          setViewMode('workbench');
          addToast('info', 'Daily Challenge Activated! ⚡', 'Build and test your circuit now.');
        } else if (payload.target === 'preset') {
          if (payload.presetId) {
            const found = PRESET_CIRCUITS.find((p) => p.id === payload.presetId);
            if (found) {
              setGameMode('sandbox');
              setComponents(found.components);
              setWires(found.wires);
              setActiveScreen('circuit');
              setViewMode('workbench');
              addToast('success', `Loaded: ${found.name}`, 'Preset circuit loaded from reminder.');
            } else {
              setShowPresetsModal(true);
            }
          } else {
            setShowPresetsModal(true);
          }
        } else if (payload.target === 'instruments') {
          setActiveScreen('instruments');
          if (payload.tool === 'scope') {
            setOscilloscope((prev) => ({ ...prev, enabled: true }));
            addToast('info', 'Oscilloscope Ready', 'Dual-channel signal inspection active.');
          } else if (payload.tool === 'multimeter') {
            setMultimeter((prev) => ({ ...prev, enabled: true }));
            addToast('info', 'Multimeter Ready', 'Probes ready for voltage & current measurement.');
          }
        } else if (payload.target === 'view_mode') {
          if (payload.mode === '3d') {
            setViewMode('3d');
            addToast('info', '3D Workbench Inspection', 'Interactive 3D view active.');
          }
        } else if (payload.action === 'stress_test') {
          setWillItBlow(true);
          setActiveScreen('circuit');
          setViewMode('workbench');
          addToast('warning', '💥 Lab Stress Test Mode', 'Will-It-Blow active. Test components up to breakdown limit!');
        }
      } catch (err) {
        console.error('[Notification Action Handler Error]', err);
      }
    });

    return () => {
      window.clearTimeout(notifTimer);
      unsubAction();
    };
  }, [addToast]);

  // 2. Initial Load: Check Base64 URL parameter or load default demo circuit
  useEffect(() => {
    try {
      const hash = window.location.hash;
      if (hash && hash.includes('#circuit=')) {
        const b64 = hash.replace('#circuit=', '');
        const jsonStr = decodeURIComponent(atob(b64));
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          setComponents(parsed.components);
          setWires(parsed.wires);
          addToast('success', 'Shared Circuit Loaded', `Imported ${parsed.components.length} components.`);
          return;
        }
      }
    } catch {}

    if (shouldRunInitialTutorial()) {
      setComponents(TUTORIAL_CIRCUIT.components);
      setWires(TUTORIAL_CIRCUIT.wires);
      const cam = getResponsiveCamera(true, TUTORIAL_CIRCUIT.components, gridSize, false, TUTORIAL_CIRCUIT.wires);
      setPan(cam.pan);
      setZoom(cam.zoom);
      hasRestoredInitialRef.current = true;
      return;
    }

    try {
      const savedRaw = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          setComponents(parsed.components);
          setWires(parsed.wires);
          const cam = getResponsiveCamera(false, parsed.components, gridSize, false, parsed.wires);
          setPan(cam.pan);
          setZoom(cam.zoom);
          if (parsed.viewMode === '3d' || parsed.viewMode === 'workbench' || parsed.viewMode === 'schematic') {
            setViewMode(parsed.viewMode);
            setActiveScreen(parsed.viewMode === '3d' ? '3d' : 'circuit');
          }
          hasRestoredInitialRef.current = true;
          return;
        }
      }
    } catch {}

    const defaultPreset = PRESET_CIRCUITS[0];
    setComponents(defaultPreset.components);
    setWires(defaultPreset.wires);
    const defaultCam = getResponsiveCamera(false, defaultPreset.components, gridSize, false, defaultPreset.wires);
    setPan(defaultCam.pan);
    setZoom(defaultCam.zoom);
    hasRestoredInitialRef.current = true;
  }, [addToast]);

  // 2b. Debounced Auto-Save Workspace (only in sandbox mode outside tutorials/real experiments)
  useEffect(() => {
    if (!hasRestoredInitialRef.current) return;
    if (gameMode !== 'sandbox' || tutorialActive || activeRealExperiment) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          AUTOSAVE_STORAGE_KEY,
          JSON.stringify({
            components,
            wires,
            viewMode,
            savedAt: Date.now(),
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [components, wires, viewMode, gameMode, tutorialActive, activeRealExperiment]);

  const handleStartTutorial = useCallback(() => {
    setActiveScreen('circuit');
    setViewMode('workbench');
    setGameMode('sandbox');
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    setActiveRealExperiment(null);
    setShowPresetsModal(false);
    setShowRealLabModal(false);
    setShowShareModal(false);
    setComponents(TUTORIAL_CIRCUIT.components);
    setWires(TUTORIAL_CIRCUIT.wires);
    solverRef.current.reset();
    particleSystemRef.current.clear();
    prevBlownRef.current.clear();
    const cam = getResponsiveCamera(true, TUTORIAL_CIRCUIT.components, gridSize, false, TUTORIAL_CIRCUIT.wires);
    setPan(cam.pan);
    setZoom(cam.zoom);
    setIsSimulating(true);
    setTutorialActive(true);
  }, []);

  const handleCompleteTutorial = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch {
      // ignore restricted storage
    }
    setTutorialActive(false);
  }, []);

  const handleSkipTutorial = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch {
      // ignore restricted storage
    }
    setTutorialActive(false);
    const defaultPreset = PRESET_CIRCUITS[0];
    setComponents(defaultPreset.components);
    setWires(defaultPreset.wires);
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    solverRef.current.reset();
    particleSystemRef.current.clear();
    const cam = getResponsiveCamera(false, defaultPreset.components, gridSize, false, defaultPreset.wires);
    setPan(cam.pan);
    setZoom(cam.zoom);
  }, []);

  // Update Game Mode Level
  useEffect(() => {
    if (gameMode === 'challenge') {
      const lvl = CHALLENGE_LEVELS[currentLevelIndex];
      if (lvl) {
        ownCircuitRef.current ??= { components: componentsRef.current, wires: wiresRef.current };
        clearHistory(); // Undo must not bring parts of another board into the puzzle
        setComponents(lvl.initialComponents);
        setWires(lvl.initialWires);
        setLoadedLevelId(lvl.id);
        setSelectedComponentId(null);
        setWiringFromPinId(null);
        solverRef.current.reset();
        particleSystemRef.current.clear();
        prevBlownRef.current.clear();
        addToast('info', lvl.title, lvl.targetGoal, undefined, 2500);
      }
    } else {
      setLoadedLevelId(null);
      ownCircuitRef.current = null;
    }
  }, [gameMode, currentLevelIndex, addToast, clearHistory]);

  /** Ends a puzzle because another circuit is about to be put on the board */
  const leavePuzzle = useCallback(() => {
    setGameMode('sandbox');
    setActiveScreen((prev) => (prev === 'challenges' ? '3d' : prev));
  }, []);

  const handleSelectRealExperiment = useCallback(
    (exp: RealExperiment, mode: 'workbench' | '3d' = 'workbench') => {
      setComponents(exp.components);
      setWires(exp.wires);
      setSelectedComponentId(null);
      setWiringFromPinId(null);
      solverRef.current.reset();
      particleSystemRef.current.clear();
      setActiveRealExperiment(exp);
      setActiveExperimentTitle(exp.name);
      setIsSimulating(true);
      setGameMode('sandbox');
      if (mode === '3d') {
        setViewMode('3d');
        setActiveScreen('3d');
      } else {
        setViewMode('workbench');
        setActiveScreen('circuit');
      }
      soundFX.playVictory();
      const loc = getLocalizedExperiment(exp, i18n.language);
      addToast('success', `⚡ ${loc.title}`, `Real experiment active! (${loc.cost})`);
    },
    [addToast]
  );

  // Fit a real experiment beside its panel, and refit when the panel changes size
  // (until the user moves the camera themselves).
  const cameraRef = useRef({ pan, zoom });
  useEffect(() => {
    cameraRef.current = { pan, zoom };
  }, [pan, zoom]);

  useEffect(() => {
    const panel = document.querySelector('[data-real-env-panel]');
    if (!activeRealExperiment || viewMode === '3d' || !panel) return;
    let fitted: { pan: { x: number; y: number }; zoom: number } | null = null;
    const observer = new ResizeObserver(() => {
      const now = cameraRef.current;
      if (fitted && (now.pan !== fitted.pan || now.zoom !== fitted.zoom)) return;
      fitted = getResponsiveCamera(false, componentsRef.current, gridSize, true, wiresRef.current);
      setPan(fitted.pan);
      setZoom(fitted.zoom);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [activeRealExperiment, viewMode, gridSize]);

  const handleUpdateComponentProperty = useCallback(
    (compId: string, updates: Partial<CircuitComponent['properties']>) => {
      setComponents((prev) =>
        prev.map((c) => (c.id === compId ? { ...c, properties: { ...c.properties, ...updates } } : c))
      );
    },
    []
  );

  const handleSelectScreen = useCallback((screen: MainNavScreen) => {
    if (screen === 'real_lab') {
      setShowRealLabModal(true);
      return;
    }

    setActiveScreen(screen);

    if (screen === '3d' || screen === 'instruments') {
      setSelectedComponentId(null);
      setWiringFromPinId(null);
    }

    // Trigger interstitial only after sustained navigation (every 3+ screen switches)
    if (!tutorialActive) {
      screenSwitchCountRef.current += 1;
      if (screenSwitchCountRef.current >= 3 && adService.canShowInterstitial()) {
        adService.showInterstitial().then((shown) => {
          if (shown) {
            screenSwitchCountRef.current = 0;
          }
        }).catch(() => {});
      }
    }

    // Back from a puzzle: the user's own circuit returns to the board
    const own = ownCircuitRef.current;
    if (own && (screen === 'circuit' || screen === '3d')) {
      ownCircuitRef.current = null;
      componentsRef.current = own.components;
      wiresRef.current = own.wires;
      setComponents(own.components);
      setWires(own.wires);
      setSelectedComponentId(null);
      setWiringFromPinId(null);
      clearHistory();
      solverRef.current.reset();
      particleSystemRef.current.clear();
      prevBlownRef.current.clear();
    }

    if (screen === 'circuit') {
      setViewMode('workbench');
      setGameMode('sandbox');
      const cam = getResponsiveCamera(tutorialActive, componentsRef.current, gridSize, true, wiresRef.current);
      setPan(cam.pan);
      setZoom(cam.zoom);
    } else if (screen === '3d') {
      setViewMode('3d');
      setGameMode('sandbox');
    } else if (screen === 'challenges') {
      setGameMode('challenge');
      setViewMode('3d');
    } else if (screen === 'presets') {
      setShowPresetsModal(true);
    }
  }, [tutorialActive, clearHistory]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundFX.setMuted(next);
      adService.setAppMuted(next).catch(() => {});
      addToast('info', next ? 'Audio Muted' : 'Audio Active', next ? 'Procedural synth silenced.' : 'Web Audio synthesized effects enabled.');
      return next;
    });
  }, [addToast]);

  const screenToWorld = useCallback(
    (screenX: number, screenY: number) => {
      return {
        x: (screenX - pan.x) / zoom,
        y: (screenY - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const findPinAt = useCallback(
    (worldX: number, worldY: number, maxDist: number = 18): CircuitPin | null => {
      for (const comp of components) {
        const pins = getComponentPins(comp);
        for (const p of pins) {
          const px = p.x * gridSize;
          const py = p.y * gridSize;
          const dist = Math.hypot(px - worldX, py - worldY);
          if (dist <= maxDist) {
            return p;
          }
        }
      }
      return null;
    },
    [components, gridSize]
  );

  // Opening an instrument lays its loose probes just below it, on screen and within reach
  const panZoomRef = useRef({ pan, zoom });
  useEffect(() => {
    panZoomRef.current = { pan, zoom };
  }, [pan, zoom]);

  useEffect(() => {
    if (!multimeter.enabled) return;
    setMultimeter((prev) => ({
      ...prev,
      redProbe: restProbe(prev.redProbe, prev.x + 70, probeRestY(prev.y), panZoomRef.current),
      blackProbe: restProbe(prev.blackProbe, prev.x + 180, probeRestY(prev.y), panZoomRef.current),
    }));
  }, [multimeter.enabled]);

  useEffect(() => {
    if (!oscilloscope.enabled) return;
    setOscilloscope((prev) => {
      const clampedX = Math.max(8, Math.min(prev.x, Math.max(8, window.innerWidth - 320)));
      const clampedY = Math.max(56, Math.min(prev.y, Math.max(56, window.innerHeight - 500)));
      return {
        ...prev,
        probe: restProbe(prev.probe, clampedX + 80, clampedY + 450, panZoomRef.current),
        probe2: restProbe(prev.probe2, clampedX + 150, clampedY + 450, panZoomRef.current),
      };
    });
  }, [oscilloscope.enabled]);

  const findComponentAt = useCallback(
    (worldX: number, worldY: number): CircuitComponent | null => {
      const gx = worldX / gridSize;
      const gy = worldY / gridSize;
      for (let i = components.length - 1; i >= 0; i--) {
        const c = components[i];
        const dist = Math.hypot(c.x - gx, c.y - gy);
        if (dist <= 2.2) {
          return c;
        }
      }
      return null;
    },
    [components, gridSize]
  );

  // --------------------------------------------------------------------------
  // MAIN ANIMATION & SIMULATION LOOP (pauses cleanly on background / AdMob)
  // --------------------------------------------------------------------------
  useEffect(() => {
    let animId = 0;
    let isCancelled = false;
    let lastTime = performance.now();
    const lowEnd = isLowEndDevice();
    const minFrameIntervalMs = viewMode === '3d' ? 80 : lowEnd ? 33 : 0; // In 3D mode, match 12.5 Hz UI sync rate so we don't burn 600 substeps/sec behind WebGL

    // Precompute pin map once per circuit change instead of 60x/sec
    const pinMap = new Map<string, CircuitPin>();
    for (const comp of components) {
      for (const p of getComponentPins(comp)) {
        pinMap.set(p.id, p);
      }
    }

    const loop = (currentTime: number) => {
      if (isCancelled || document.hidden) {
        animId = 0;
        return;
      }

      // Pause heavy MNA solving & React state churn while a full-screen modal or settings drawer is open
      if (isUiOverlayOpenRef.current) {
        animId = requestAnimationFrame(loop);
        return;
      }

      if (minFrameIntervalMs > 0 && currentTime - lastTime < minFrameIntervalMs) {
        animId = requestAnimationFrame(loop);
        return;
      }

      const elapsed = Math.min(0.2, (currentTime - lastTime) / 1000);
      const dt = Math.min(0.033, elapsed);
      lastTime = currentTime;

      let sim = simResultRef.current;
      if (isSimulating) {
        const prevSim = simResultRef.current;
        const shieldActive = gameProgressService.isOverloadShieldActive();
        const dmmRed = multimeter.enabled ? multimeter.redProbe.attachedPinId : null;
        const dmmBlack = multimeter.enabled ? multimeter.blackProbe.attachedPinId : null;
        const scopePins = [oscilloscope.probe.attachedPinId, oscilloscope.probe2.attachedPinId];
        const scopeSource = scopePins.join('|');
        sim = solverRef.current.step(components, wires, {
          dt: SIM_DT,
          onStep: (step) => {
            if (dmmRed && dmmBlack) {
              dmmHistory.push(
                meterSource(multimeter.mode, dmmRed, dmmBlack),
                meterSample(multimeter.mode, components, step, dmmRed, dmmBlack)
              );
            }
            if (oscilloscope.enabled && oscilloscope.running) {
              // Both channels restart together so their samples stay aligned
              scopeHistory.ch1.push(scopeSource, step.pinVoltages.get(scopePins[0] ?? '') ?? 0);
              scopeHistory.ch2.push(scopeSource, step.pinVoltages.get(scopePins[1] ?? '') ?? 0);
            }
          },
          subSteps: 10,
          willItBlow: willItBlow && !shieldActive,
          elapsed,
          oscilloscopeProbePinId: oscilloscope.enabled ? oscilloscope.probe.attachedPinId : null,
          oscilloscopeGroundPinId: oscilloscope.enabled ? oscilloscope.groundProbe.attachedPinId : null,
        });
        simResultRef.current = sim;
        simulatedBoard.set(sim, components);

        // Throttle React UI state sync to ~12.5 Hz (every 80ms) so Canvas runs at 60 FPS without 60x/s full React re-renders
        const urgentChange =
          sim.blownComponents.size !== prevSim.blownComponents.size ||
          sim.hasShortCircuit !== prevSim.hasShortCircuit ||
          sim.activeNodeCount !== prevSim.activeNodeCount;
        if (urgentChange || currentTime - lastUiSimSyncRef.current >= 80) {
          lastUiSimSyncRef.current = currentTime;
          setSimResult(sim);
        }

        // Check newly exploded components
        const newlyBlown: string[] = [];
        for (const blownId of sim.blownComponents) {
          if (!prevBlownRef.current.has(blownId)) {
            newlyBlown.push(blownId);
            prevBlownRef.current.add(blownId);
          }
        }

        if (newlyBlown.length > 0) {
          soundFX.playExplosion();
          NativeBridge.haptic('explode');
          triggerScreenShake();
          for (const blownId of newlyBlown) {
            const comp = components.find((c) => c.id === blownId);
            if (comp) {
              particleSystemRef.current.triggerExplosion(comp.x * gridSize, comp.y * gridSize, '#f97316', comp.type === 'battery' ? 1.6 : 1);
              spawnFloatingPopup('OVERLOAD!', comp.x * gridSize * zoom + pan.x, comp.y * gridSize * zoom + pan.y - 24, 'danger');
              const reason = solverRef.current.getBlownReason(blownId) || 'Overcurrent explosion';
              addToast(
                'danger',
                '💥 Component Exploded!',
                `${comp.type.toUpperCase()}: ${reason}`,
                !isPro
                  ? {
                      label: 'Overload Shield (PRO)',
                      onClick: () => setShowProModal(true),
                    }
                  : undefined
              );
            }
          }
        }

        // Short circuit alert
        if (sim.hasShortCircuit && !prevShortCircuitRef.current) {
          prevShortCircuitRef.current = true;
          soundFX.startBurn();
          NativeBridge.haptic('explode');
          particleSystemRef.current.addTrauma(0.65);
          triggerScreenShake();
          spawnFloatingPopup('SHORT CIRCUIT!', window.innerWidth / 2, window.innerHeight / 2 - 40, 'danger');
          addToast('warning', '⚠️ Short-Circuit Alert', 'Excessive branch current detected! Wires overheating.');
        } else if (!sim.hasShortCircuit && prevShortCircuitRef.current) {
          prevShortCircuitRef.current = false;
        }

        if (sim.hasShortCircuit) {
          soundFX.startBurn();
          const hotWire = wires.find((w) => w.isOverheating);
          if (hotWire) {
            const fromComp = components.find((c) => c.id === hotWire.fromPinId.split(':')[0]);
            if (fromComp) {
              particleSystemRef.current.triggerSmoke(fromComp.x * gridSize, fromComp.y * gridSize);
            }
          }
        } else {
          soundFX.stopBurn();
        }

        // Continuous lingering smoke on blown/charred components + pre-explosion overheat warning smoke (2D canvas only)
        if (viewMode !== '3d') {
          for (const comp of components) {
            if (sim.blownComponents.has(comp.id)) {
              particleSystemRef.current.triggerLingeringSmoke(comp.x * gridSize, comp.y * gridSize);
            } else if (comp.type === 'battery') {
              const heat = sim.batteryHeat?.get(comp.id) ?? 0;
              if (heat > 0.1) {
                particleSystemRef.current.triggerOverheatSmoke(comp.x * gridSize, (comp.y - 1) * gridSize, 0.7 + heat * 0.4);
              }
            } else if (willItBlow) {
              if (comp.type === 'led') {
                const ledCurrent = Math.abs(sim.branchCurrents.get(comp.id) ?? 0);
                if (ledCurrent > 0.021) {
                  particleSystemRef.current.triggerOverheatSmoke(
                    comp.x * gridSize,
                    comp.y * gridSize,
                    Math.min(1, ledCurrent / 0.03)
                  );
                }
              } else if (comp.type === 'resistor') {
                const resPower = Math.abs(sim.componentPower.get(comp.id) ?? 0);
                if (resPower > 0.18) {
                  particleSystemRef.current.triggerOverheatSmoke(
                    comp.x * gridSize,
                    comp.y * gridSize,
                    Math.min(1, resPower / 0.25)
                  );
                }
              }
            }
          }
        }

        soundFX.updateCircuitBuzzer(sim.buzzerActive, sim.buzzerFreq, sim.buzzerVolume);
      }

      const canvas = canvasRef.current;
      if (!canvas) {
        animId = requestAnimationFrame(loop);
        return;
      }

      // Draw at the screen's own resolution (within what the GPU can take) so parts and text are crisp
      const pixelRatio = Math.min(window.devicePixelRatio || 1, { low: 1.25, mid: 2, high: 2.5 }[getPerfTier()]);
      const pixelWidth = Math.round(window.innerWidth * pixelRatio);
      const pixelHeight = Math.round(window.innerHeight * pixelRatio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animId = requestAnimationFrame(loop);
        return;
      }

      particleSystemRef.current.update(dt);

      const frame: RenderContext = {
        ctx,
        components,
        wires,
        simulation: sim,
        viewMode,
        gridSize,
        pan,
        zoom,
        selectedComponentId,
        hoveredPinId: hoveredPinIdRef.current,
        wiringFromPinId,
        mouseWorldPos: mouseWorldPosRef.current,
        multimeter,
        oscilloscope,
        particleSystem: particleSystemRef.current,
        draggedProbe: draggingProbeRef.current,
        pixelRatio,
        boardCanvas: boardCanvasRef.current,
      };
      lastFrameRef.current = frame;
      rendererRef.current.render(frame);

      animId = requestAnimationFrame(loop);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animId) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
        soundFX.stopCircuitBuzzer();
        soundFX.stopBurn();
        soundFX.stopContinuity();
      } else if (!isCancelled && !animId) {
        lastTime = performance.now();
        animId = requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden) {
      animId = requestAnimationFrame(loop);
    }

    return () => {
      isCancelled = true;
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      soundFX.stopCircuitBuzzer();
      soundFX.stopBurn();
      soundFX.stopContinuity();
    };
  }, [
    isSimulating,
    components,
    wires,
    willItBlow,
    viewMode,
    pan,
    zoom,
    selectedComponentId,
    wiringFromPinId,
    multimeter,
    oscilloscope,
    gridSize,
    addToast,
    isPro,
  ]);

  // --------------------------------------------------------------------------
  // USER CANVAS INTERACTIONS (Pan, Zoom, Wiring, Probe Dragging)
  // --------------------------------------------------------------------------

  // Multi-touch tracking refs for Android gesture pinch-to-zoom & two-finger pan
  const touchStartDistRef = useRef<number | null>(null);
  const touchStartZoomRef = useRef<number>(1.15);
  const touchStartPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartMidpointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const pointerDownCore = (
    clientX: number,
    clientY: number,
    isRightClick = false,
    modifiers: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean } = {}
  ) => {
    const world = screenToWorld(clientX, clientY);

    if (isRightClick) {
      const clickedComp = findComponentAt(world.x, world.y);
      if (clickedComp) {
        handleDeleteComponent(clickedComp.id);
        return;
      }
      return;
    }

    // A probe clipped to a pin sits wherever that pin is now
    const distanceToProbe = (probe: { x: number; y: number; attachedPinId: string | null }) => {
      const owner = probe.attachedPinId?.split(':')[0];
      const comp = components.find((c) => c.id === owner);
      const pin = comp && getComponentPins(comp).find((p) => p.id === probe.attachedPinId);
      const tip = pin ? { x: pin.x * gridSize, y: pin.y * gridSize } : probe;
      // Anywhere along the handle, which hangs below the tip
      const along = Math.max(0, Math.min(60, world.y - tip.y));
      // The handle is narrower than the tip's target, to leave the pins beside it reachable
      return Math.hypot((world.x - tip.x) * (along > 0 ? 1.8 : 1), world.y - tip.y - along);
    };

    // 1. Check if clicking multimeter probes directly on canvas
    if (multimeter.enabled) {
      if (distanceToProbe(multimeter.redProbe) <= 26) {
        draggingProbeRef.current = 'red';
        soundFX.playClick(1.6);
        NativeBridge.haptic('light');
        return;
      }
      if (distanceToProbe(multimeter.blackProbe) <= 26) {
        draggingProbeRef.current = 'black';
        soundFX.playClick(1.6);
        NativeBridge.haptic('light');
        return;
      }
    }

    // 2. Check if clicking oscilloscope probe directly on canvas
    if (oscilloscope.enabled) {
      const onCh1 = distanceToProbe(oscilloscope.probe) <= 26;
      if (onCh1 || distanceToProbe(oscilloscope.probe2) <= 26) {
        draggingProbeRef.current = onCh1 ? 'scope_ch1' : 'scope_ch2';
        soundFX.playClick(1.6);
        NativeBridge.haptic('light');
        return;
      }
    }

    // 3. Check if clicking a pin for wiring or probe attachment
    const pin = findPinAt(world.x, world.y, tutorialActive ? 28 : 18);

    if (pin) {
      soundFX.playClick(1.5);
      NativeBridge.haptic('light');

      if (multimeter.enabled && modifiers.shiftKey) {
        setMultimeter((prev) => ({
          ...prev,
          redProbe: { ...prev.redProbe, attachedPinId: pin.id },
        }));
        addToast('info', 'DMM Red Probe Attached', `Connected to ${pin.id}`);
        return;
      }
      if (multimeter.enabled && modifiers.altKey) {
        setMultimeter((prev) => ({
          ...prev,
          blackProbe: { ...prev.blackProbe, attachedPinId: pin.id },
        }));
        addToast('info', 'DMM Black (COM) Attached', `Connected to ${pin.id}`);
        return;
      }

      if (oscilloscope.enabled && modifiers.ctrlKey) {
        setOscilloscope((prev) => ({
          ...prev,
          probe: { ...prev.probe, attachedPinId: pin.id },
        }));
        addToast('info', 'Oscilloscope CH1 Attached', `Connected to ${pin.id}`);
        return;
      }

      if (!wiringFromPinId) {
        setWiringFromPinId(pin.id);
        soundFX.playConnect();
        NativeBridge.haptic('light');
      } else {
        if (wiringFromPinId !== pin.id) {
          const wireExists = wires.some(
            (w) =>
              (w.fromPinId === wiringFromPinId && w.toPinId === pin.id) ||
              (w.fromPinId === pin.id && w.toPinId === wiringFromPinId)
          );

          if (!wireExists) {
            const newWireColor = WIRE_COLORS[wires.length % WIRE_COLORS.length];
            const newWire: CircuitWire = {
              id: `w_${Date.now()}`,
              fromPinId: wiringFromPinId,
              toPinId: pin.id,
              color: newWireColor,
              current: 0,
            };
            pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
            setWires((prev) => [...prev, newWire]);
            particleSystemRef.current.triggerConnectSpark(pin.x * gridSize, pin.y * gridSize, newWireColor);
            soundFX.playConnect();
            NativeBridge.haptic('success');
          }
        }
        setWiringFromPinId(null);
      }
      return;
    }

    // 4. Check if clicking a component
    const comp = findComponentAt(world.x, world.y);
    if (comp) {
      soundFX.playClick(1.1);
      NativeBridge.haptic('light');
      setSelectedComponentId(comp.id);
      draggingCompIdRef.current = comp.id;
      dragStartSnapshotRef.current = {
        components: componentsRef.current,
        wires: wiresRef.current,
      };
      dragStartPosRef.current = { id: comp.id, x: comp.x, y: comp.y };
      dragCompOffsetRef.current = {
        x: comp.x - Math.round(world.x / gridSize),
        y: comp.y - Math.round(world.y / gridSize),
      };

      if (comp.type === 'switch') {
        soundFX.playClick(1.4);
        NativeBridge.haptic('light');
        handleUpdateComponent(comp.id, { closed: !comp.properties.closed });
      } else if (comp.type === 'pushbutton') {
        soundFX.playClick(1.6);
        NativeBridge.haptic('light');
        handleUpdateComponent(comp.id, { closed: true });
      }
      return;
    }

    // 5. Empty space: start canvas panning
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    isPanningRef.current = true;
    panStartRef.current = { x: clientX - pan.x, y: clientY - pan.y };
  };

  const pointerMoveCore = (clientX: number, clientY: number) => {
    const world = screenToWorld(clientX, clientY);
    mouseWorldPosRef.current = world;

    const pin = findPinAt(world.x, world.y, tutorialActive ? 28 : 18);
    hoveredPinIdRef.current = pin ? pin.id : null;

    // Dragging DMM / DSO Probes directly
    if (draggingProbeRef.current === 'red') {
      setMultimeter((prev) => ({
        ...prev,
        redProbe: { x: world.x, y: world.y, attachedPinId: pin ? pin.id : null },
      }));
      return;
    }
    if (draggingProbeRef.current === 'black') {
      setMultimeter((prev) => ({
        ...prev,
        blackProbe: { x: world.x, y: world.y, attachedPinId: pin ? pin.id : null },
      }));
      return;
    }
    if (draggingProbeRef.current === 'scope_ch1' || draggingProbeRef.current === 'scope_ch2') {
      const channel = draggingProbeRef.current === 'scope_ch1' ? 'probe' : 'probe2';
      setOscilloscope((prev) => ({
        ...prev,
        [channel]: { x: world.x, y: world.y, attachedPinId: pin ? pin.id : null },
      }));
      return;
    }

    if (isPanningRef.current) {
      setPan({
        x: clientX - panStartRef.current.x,
        y: clientY - panStartRef.current.y,
      });
      return;
    }

    if (draggingCompIdRef.current) {
      const gx = Math.round(world.x / gridSize) + dragCompOffsetRef.current.x;
      const gy = Math.round(world.y / gridSize) + dragCompOffsetRef.current.y;

      setComponents((prev) =>
        prev.map((c) => (c.id === draggingCompIdRef.current ? { ...c, x: gx, y: gy } : c))
      );
    }
  };

  const pointerUpCore = () => {
    if (draggingProbeRef.current) {
      soundFX.playConnect();
      NativeBridge.haptic('light');
      draggingProbeRef.current = null;
    }
    // Release momentary pushbutton switches when released
    setComponents((prev) =>
      prev.map((c) =>
        c.type === 'pushbutton' && c.properties.closed
          ? { ...c, properties: { ...c.properties, closed: false } }
          : c
      )
    );
    if (draggingCompIdRef.current && dragStartSnapshotRef.current && dragStartPosRef.current) {
      const movedComp = componentsRef.current.find((c) => c.id === dragStartPosRef.current?.id);
      if (
        movedComp &&
        (movedComp.x !== dragStartPosRef.current.x || movedComp.y !== dragStartPosRef.current.y)
      ) {
        pushSnapshot(dragStartSnapshotRef.current);
      }
    }
    dragStartSnapshotRef.current = null;
    dragStartPosRef.current = null;
    isPanningRef.current = false;
    draggingCompIdRef.current = null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerDownCore(
      e.clientX - rect.left,
      e.clientY - rect.top,
      e.button === 2,
      { shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey }
    );
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerMoveCore(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handleMouseUp = () => {
    pointerUpCore();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.touches.length === 1) {
      touchStartDistRef.current = null;
      const t = e.touches[0];
      pointerDownCore(t.clientX - rect.left, t.clientY - rect.top, false, {});
    } else if (e.touches.length === 2) {
      // Begin 2-finger pinch & pan
      isPanningRef.current = false;
      draggingCompIdRef.current = null;
      draggingProbeRef.current = null;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      touchStartDistRef.current = dist;
      touchStartZoomRef.current = zoom;
      touchStartPanRef.current = { ...pan };
      touchStartMidpointRef.current = {
        x: (t1.clientX + t2.clientX) / 2 - rect.left,
        y: (t1.clientY + t2.clientY) / 2 - rect.top,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.touches.length === 1 && touchStartDistRef.current === null) {
      const t = e.touches[0];
      pointerMoveCore(t.clientX - rect.left, t.clientY - rect.top);
    } else if (e.touches.length === 2 && touchStartDistRef.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const newDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const scale = newDist / touchStartDistRef.current;
      const newZoom = Math.min(2.5, Math.max(0.4, touchStartZoomRef.current * scale));

      const newMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const newMidY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const deltaX = newMidX - touchStartMidpointRef.current.x;
      const deltaY = newMidY - touchStartMidpointRef.current.y;

      setZoom(newZoom);
      setPan({
        x: touchStartPanRef.current.x + deltaX,
        y: touchStartPanRef.current.y + deltaY,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 0) {
      touchStartDistRef.current = null;
      pointerUpCore();
    } else if (e.touches.length === 1) {
      touchStartDistRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    const world = screenToWorld(clientX, clientY);

    // Micro-interaction: if hovering directly over a potentiometer or LDR, scroll wheel adjusts value!
    const hoveredComp = findComponentAt(world.x, world.y);
    if (hoveredComp && (hoveredComp.type === 'potentiometer' || hoveredComp.type === 'ldr')) {
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      const currentVal = hoveredComp.properties.sliderValue ?? 0.5;
      const newVal = Math.max(0, Math.min(1, Math.round((currentVal + step) * 100) / 100));
      handleUpdateComponent(hoveredComp.id, { sliderValue: newVal });
      soundFX.playClick(1.8);
      return;
    }

    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.max(0.4, Math.min(2.5, zoom * zoomFactor));

    setPan({
      x: clientX - (clientX - pan.x) * (newZoom / zoom),
      y: clientY - (clientY - pan.y) * (newZoom / zoom),
    });
    setZoom(newZoom);
  };

  // Drag-and-drop from 3D Drawer onto breadboard canvas
  const handleDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/electrolab-component') as ComponentType;
    if (!type || !COMPONENT_REGISTRY[type]) return;

    const meta = COMPONENT_REGISTRY[type];
    if (!billingService.canAccessComponent(type, meta.isPro)) {
      const isLogic = billingService.isLogicComponent(type);
      const isSensor = billingService.isSensorsComponent(type);
      const reason = isLogic
        ? `Unlock ${meta.name} with EITHER ElectroLab Pro OR the one-time Logic Gates & ICs Pack.`
        : isSensor
        ? `Unlock ${meta.name} with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`
        : `Unlock ${meta.name} with ElectroLab Pro.`;
      soundFX.playClick();
      NativeBridge.haptic('warning');
      openProModal(reason);
      addToast(
        'info',
        isLogic ? `${meta.name} (Logic Pack)` : isSensor ? `${meta.name} (Sensors Pack)` : `${meta.name} (PRO)`,
        reason,
        {
          label: isLogic || isSensor ? 'Unlock Pack' : 'Unlock PRO',
          onClick: () => openProModal(reason),
        }
      );
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    const world = screenToWorld(clientX, clientY);
    const gx = Math.round(world.x / gridSize);
    const gy = Math.round(world.y / gridSize);

    const newComp: CircuitComponent = {
      id: `${type}_${Date.now()}`,
      type,
      x: gx,
      y: gy,
      rotation: 0,
      properties: { ...meta.defaultProps },
    };

    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    setComponents((prev) => [...prev, newComp]);
    particleSystemRef.current.triggerSmoke(gx * gridSize, gy * gridSize);
    addToast('success', `${meta.name} Placed`, `Dropped onto breadboard at (${gx}, ${gy}).`);
  };

  // --------------------------------------------------------------------------
  // COMPONENT ACTIONS & EXPORT
  // --------------------------------------------------------------------------

  const handleSpawnComponent = (type: ComponentType, atPos?: { x: number; y: number }) => {
    const meta = COMPONENT_REGISTRY[type];
    if (!meta) return;

    if (!billingService.canAccessComponent(type, meta.isPro)) {
      const isLogic = billingService.isLogicComponent(type);
      const isSensor = billingService.isSensorsComponent(type);
      const reason = isLogic
        ? `Unlock ${meta.name} with EITHER ElectroLab Pro OR the one-time Logic Gates & ICs Pack.`
        : isSensor
        ? `Unlock ${meta.name} with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`
        : `Unlock ${meta.name} with ElectroLab Pro.`;
      soundFX.playClick();
      NativeBridge.haptic('warning');
      openProModal(reason);
      addToast(
        'info',
        isLogic ? `${meta.name} (Logic Pack)` : isSensor ? `${meta.name} (Sensors Pack)` : `${meta.name} (PRO)`,
        reason,
        {
          label: isLogic || isSensor ? 'Unlock Pack' : 'Unlock PRO',
          onClick: () => openProModal(reason),
        }
      );
      return;
    }

    let gx = atPos ? atPos.x : 0;
    let gy = atPos ? atPos.y : 0;

    if (!atPos) {
      if (viewMode === '3d') {
        if (components.length > 0) {
          gx = Math.round(components.reduce((acc, c) => acc + c.x, 0) / components.length) + 4;
          gy = Math.round(components.reduce((acc, c) => acc + c.y, 0) / components.length);
        } else {
          gx = 16;
          gy = 14;
        }
      } else {
        const centerWorld = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
        gx = Math.round(centerWorld.x / gridSize);
        gy = Math.round(centerWorld.y / gridSize);
      }
    }

    const newComp: CircuitComponent = {
      id: `${type}_${Date.now()}`,
      type,
      x: gx,
      y: gy,
      rotation: 0,
      properties: { ...meta.defaultProps },
    };

    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    setComponents((prev) => [...prev, newComp]);
    setSelectedComponentId(newComp.id);
    soundFX.playClick(1.4);
    NativeBridge.haptic('medium');
    gameProgressService.awardActionXp(5, 2);
    spawnFloatingPopup('+5 XP', gx * gridSize * zoom + pan.x, gy * gridSize * zoom + pan.y - 20, 'xp');
    addToast('info', 'Component Added', `Placed ${meta.name} at (${gx}, ${gy}).`);
  };

  const handleAddWire = useCallback((fromPinId: string, toPinId: string) => {
    if (fromPinId === toPinId) return;
    const wireExists = wires.some(
      (w) =>
        (w.fromPinId === fromPinId && w.toPinId === toPinId) ||
        (w.fromPinId === toPinId && w.toPinId === fromPinId)
    );
    if (!wireExists) {
      const newWireColor = WIRE_COLORS[wires.length % WIRE_COLORS.length];
      const newWire: CircuitWire = {
        id: `w_${Date.now()}`,
        fromPinId,
        toPinId,
        color: newWireColor,
        current: 0,
      };
      pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
      setWires((prev) => [...prev, newWire]);
      soundFX.playConnect();
      NativeBridge.haptic('success');
      gameProgressService.awardActionXp(10, 5);
      spawnFloatingPopup('+10 XP', window.innerWidth / 2, window.innerHeight / 2 - 30, 'sparks');
      addToast('success', 'Wire Connected', `Linked ${fromPinId.split(':')[1]} ➔ ${toPinId.split(':')[1]}`);
    } else {
      addToast('info', 'Already Connected', 'Wire already exists between these pins.');
    }
  }, [wires, addToast, spawnFloatingPopup]);

  const handleRotateComponent = (id: string) => {
    NativeBridge.haptic('light');
    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    setComponents((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const newRot = ((c.rotation + 90) % 360);
        return { ...c, rotation: newRot };
      })
    );
  };

  const handleDeleteComponent = (id: string) => {
    NativeBridge.haptic('medium');
    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    setComponents((prev) => prev.filter((c) => c.id !== id));
    setWires((prev) => prev.filter((w) => !w.fromPinId.startsWith(`${id}:`) && !w.toPinId.startsWith(`${id}:`)));
    if (selectedComponentId === id) {
      setSelectedComponentId(null);
    }
  };

  const handleDuplicateComponent = (comp: CircuitComponent) => {
    NativeBridge.haptic('light');
    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    const newComp: CircuitComponent = {
      ...comp,
      id: `${comp.type}_${Date.now()}`,
      x: comp.x + 3,
      y: comp.y + 3,
      properties: { ...comp.properties, isBlown: false },
    };
    setComponents((prev) => [...prev, newComp]);
    setSelectedComponentId(newComp.id);
  };

  const handleRepairComponent = (id: string) => {
    NativeBridge.haptic('medium');
    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    solverRef.current.repairComponent(id);
    setComponents((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              properties: {
                ...c.properties,
                isBlown: false,
                blownReason: undefined,
              },
            }
          : c
      )
    );
    prevBlownRef.current.delete(id);
    soundFX.playConnect();
    addToast('success', 'Component Repaired', 'Component restored to working condition.');
  };

  const handleUpdateComponent = (id: string, partial: Partial<CircuitComponent['properties']>) => {
    pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    setComponents((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              properties: {
                ...c.properties,
                ...partial,
              },
            }
          : c
      )
    );
  };

  const handleClearBoard = () => {
    const hadComponents = components.length >= 3;
    if (componentsRef.current.length > 0 || wiresRef.current.length > 0) {
      pushSnapshot({ components: componentsRef.current, wires: wiresRef.current });
    }
    setComponents([]);
    setWires([]);
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    solverRef.current.reset();
    particleSystemRef.current.clear();
    prevBlownRef.current.clear();
    addToast('info', 'Breadboard Cleared', 'All components and wires removed.');
    if (hadComponents) {
      adService.triggerNaturalBreakInterstitial('clear_circuit').catch(() => {});
    }
  };

  const handleUndo = useCallback(() => {
    const prevSnap = popUndo({ components: componentsRef.current, wires: wiresRef.current });
    if (!prevSnap) return;
    setComponents(prevSnap.components);
    setWires(prevSnap.wires);
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    solverRef.current.reset();
    soundFX.playClick(0.95);
    NativeBridge.haptic('light');
  }, [popUndo]);

  const handleRedo = useCallback(() => {
    const nextSnap = popRedo({ components: componentsRef.current, wires: wiresRef.current });
    if (!nextSnap) return;
    setComponents(nextSnap.components);
    setWires(nextSnap.wires);
    setSelectedComponentId(null);
    setWiringFromPinId(null);
    solverRef.current.reset();
    soundFX.playClick(1.15);
    NativeBridge.haptic('light');
  }, [popRedo]);

  // 1-Click High-Res PNG Circuit Blueprint Export
  /** The circuit as it is on screen, with the board that the page keeps on a canvas of its own */
  const getBoardPicture = (): HTMLCanvasElement | null => {
    const canvas = canvasRef.current;
    const frame = lastFrameRef.current;
    if (!canvas || !frame) return null;
    const picture = document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    const ctx = picture.getContext('2d');
    if (!ctx) return null;
    rendererRef.current.render({ ...frame, ctx, boardCanvas: null });
    return picture;
  };

  const handleExportImage = () => {
    const canvas = getBoardPicture();
    if (!canvas) return;

    try {
      // Create watermark download
      const exportCanvas = document.createElement('canvas');
      const scale = canvas.width / window.innerWidth;
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;
      const expCtx = exportCanvas.getContext('2d');
      if (!expCtx) return;

      // Copy rendered board
      expCtx.drawImage(canvas, 0, 0);
      expCtx.scale(scale, scale);
      const width = exportCanvas.width / scale;
      const height = exportCanvas.height / scale;

      // Render sleek blueprint footer banner
      expCtx.fillStyle = 'rgba(5, 8, 17, 0.85)';
      expCtx.fillRect(0, height - 40, width, 40);
      expCtx.strokeStyle = '#06b6d4';
      expCtx.lineWidth = 1.5;
      expCtx.beginPath();
      expCtx.moveTo(0, height - 40);
      expCtx.lineTo(width, height - 40);
      expCtx.stroke();

      expCtx.fillStyle = '#ffffff';
      expCtx.font = 'bold 12px "JetBrains Mono", monospace';
      expCtx.fillText(width < 640 ? 'ELECTROLAB' : 'ELECTROLAB v1.0 — CIRCUIT BLUEPRINT', 20, height - 15);

      expCtx.fillStyle = '#38bdf8';
      expCtx.font = '10px "JetBrains Mono", monospace';
      expCtx.textAlign = 'right';
      expCtx.fillText(
        `COMPONENTS: ${components.length} | WIRES: ${wires.length} | ${new Date().toLocaleDateString()}`,
        width - 20,
        height - 15
      );

      const url = exportCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `electrolab-blueprint-${Date.now()}.png`;
      a.click();
      soundFX.playVictory();
      addToast('success', 'Blueprint Exported', 'PNG card downloaded to your device.');
      // Safe natural break interstitial ad trigger
      adService.triggerNaturalBreakInterstitial('export_blueprint').catch(() => {});
    } catch {}
  };

  // Simulation toggle with power-up audio juice (no interstitial here to prevent accidental clicks during rapid testing)
  const handleToggleSimulate = () => {
    setIsSimulating((prev) => {
      const next = !prev;
      if (next) {
        soundFX.playPowerUp();
        NativeBridge.haptic('medium');
      } else {
        soundFX.playClick(0.8);
        NativeBridge.haptic('light');
      }
      return next;
    });
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setIsSimulating((prev) => !prev);
        soundFX.playClick();
      } else if (e.key === 'r' || e.key === 'R') {
        if (selectedComponentId) {
          handleRotateComponent(selectedComponentId);
          soundFX.playClick(1.2);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedComponentId) {
          handleDeleteComponent(selectedComponentId);
          soundFX.playDisconnect();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        setMultimeter((prev) => ({ ...prev, enabled: !prev.enabled }));
        soundFX.playClick();
      } else if (e.key === 'o' || e.key === 'O') {
        setOscilloscope((prev) => ({ ...prev, enabled: !prev.enabled }));
        soundFX.playClick();
      } else if (e.key === 's' || e.key === 'S') {
        setViewMode((prev) => (prev === 'workbench' ? 'schematic' : 'workbench'));
        soundFX.playClick();
      } else if (e.key === 'Escape') {
        setSelectedComponentId(null);
        setWiringFromPinId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedComponentId, handleUndo, handleRedo]);

  const selectedComponent = components.find((c) => c.id === selectedComponentId) || null;
  const currentChallenge = CHALLENGE_LEVELS[currentLevelIndex];

  // Hidden with CSS, so open drawers and puzzle progress survive
  const controlsClass = controlsHidden ? 'hidden' : 'contents';

  return (
    <div className={`relative w-screen h-screen overflow-hidden bg-[#050811] text-slate-100 font-sans select-none ${isScreenShaking ? 'animate-screen-shake' : ''}`}>
      <div className={controlsClass}>
      {/* Top Cyber Command Bar */}
      <TopBar
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        viewMode={viewMode}
        onSetViewMode={setViewMode}
        glassTheme={glassTheme}
        onSelectGlassTheme={setGlassTheme}
        isSimulating={isSimulating}
        onToggleSimulate={handleToggleSimulate}
        oscilloscopeOpen={oscilloscope.enabled}
        onToggleOscilloscope={() => setOscilloscope((prev) => ({ ...prev, enabled: !prev.enabled }))}
        gameMode={gameMode}
        onSetGameMode={setGameMode}
        currentLevelIndex={currentLevelIndex}
        onSelectLevelIndex={setCurrentLevelIndex}
        willItBlow={willItBlow}
        onToggleWillItBlow={() => setWillItBlow((prev) => !prev)}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onOpenPresets={() => setShowPresetsModal(true)}
        onOpenShare={() => setShowShareModal(true)}
        onOpenPrivacy={() => setShowPrivacyModal(true)}
        onOpenSparksShop={() => setShowSparksShopModal(true)}
        settingsOpen={showSettingsDrawer}
        onSettingsOpenChange={setShowSettingsDrawer}
        onExportImage={handleExportImage}
        onClearBoard={handleClearBoard}
        isPro={isPro}
        hasPdfPack={hasPdfPack}
        onOpenProModal={openProModal}
        onOpenLabReport={handleOpenLabReport}
        onRateApp={() => setShowRatingModal(true)}
        onReplayTutorial={handleStartTutorial}
        onHideControls={tutorialActive ? undefined : () => setControlsHidden(true)}
        onCheckUpdates={() => {
          addToast('info', 'Connecting to Play Store...', 'Checking for the latest updates.');
          playStoreService.checkForUpdate().then((info) => {
            if (info.updateAvailable) {
              addToast(
                'success',
                'Update Found!',
                `Version ${info.availableVersionCode} is available on Google Play.`,
                {
                  label: 'Update Now',
                  onClick: () => {
                    if (info.immediateUpdateAllowed) {
                      playStoreService.startImmediateUpdate();
                    } else {
                      playStoreService.startFlexibleUpdate();
                    }
                  },
                }
              );
            } else {
              addToast('success', 'ElectroLab Up to Date', 'You are running the latest version from Play Store.');
            }
          });
        }}
      />

      </div>

      {/* Main Viewport: Instruments Studio + Persistent 3D WebGL Lab + 2D Workbench Canvas */}
      {activeScreen === 'instruments' && (
        <div
          className="w-full h-full pt-16 overflow-y-auto wood-bench"
          style={{ paddingBottom: 'calc(var(--ad-banner-height, 0px) + 104px)' }}
        >
          <Suspense fallback={<CyberGlassLoader label="Loading Instruments Studio..." />}>
            <InstrumentsDashboard
              isPro={isPro}
              onOpenProModal={() => setShowProModal(true)}
            />
          </Suspense>
        </div>
      )}

      {/* Keep Lab3DView mounted once initialized so switching tabs never destroys/recreates WebGL context on Android */}
      {hasMounted3D && (
        <div
          className={
            is3DVisible
              ? 'fixed inset-0 w-full h-full'
              : 'fixed inset-0 w-full h-full invisible pointer-events-none'
          }
          aria-hidden={!is3DVisible}
        >
          <Suspense fallback={<CyberGlassLoader label="Initializing 3D Lab..." />}>
            <Lab3DView
              components={components}
              wires={wires}
              simulation={simResult}
              selectedComponentId={selectedComponentId}
              onSelectComponent={(id) => setSelectedComponentId(id)}
              onUpdateComponent={handleUpdateComponent}
              onAddWire={handleAddWire}
              onSpawnComponent={handleSpawnComponent}
              glassTheme={glassTheme}
              hideControls={controlsHidden}
              resetCameraTrigger={reset3dCameraTrigger}
              onRegisterSnapshot={handleRegister3DSnapshot}
              onRegisterPinProjector={handleRegister3DPinProjector}
              isSimulating={isSimulating}
              isPaused={!is3DVisible || hasOverlayModal || showSettingsDrawer}
              multimeter={activeScreen === '3d' ? multimeter : undefined}
              onAttachProbe={(probe, pinId) =>
                setMultimeter((prev) => {
                  const key = probe === 'red' ? 'redProbe' : 'blackProbe';
                  return { ...prev, [key]: { ...prev[key], attachedPinId: pinId } };
                })
              }
            />
          </Suspense>
        </div>
      )}

      {activeScreen !== 'instruments' && !is3DVisible && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          <canvas ref={boardCanvasRef} className="absolute max-w-none" />
        </div>
      )}
      {activeScreen !== 'instruments' && !is3DVisible && (
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onWheel={handleWheel}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onContextMenu={(e) => e.preventDefault()}
          className="relative block w-full h-full cursor-crosshair touch-none select-none"
        />
      )}

      <div className={controlsClass}>
      {/* Persistent Circuit Health Status Pill (2D & 3D Workbench) */}
      {(activeScreen === 'circuit' || activeScreen === '3d') &&
        !tutorialActive &&
        !activeRealExperiment &&
        components.length > 0 && (() => {
        const hasGround = components.some((c) => c.type === 'ground');
        const hasSource = components.some((c) => c.type === 'battery' || c.type === 'ac_source');
        let statusLabel = 'Ready';
        let statusClass = 'border-slate-500/35 text-slate-300 bg-slate-950/85';
        let dotClass = 'bg-slate-400';

        if (simResult.hasShortCircuit) {
          statusLabel = 'Short Circuit!';
          statusClass = 'border-rose-500/60 text-rose-300 bg-rose-950/90 shadow-[0_0_16px_rgba(244,63,94,0.35)]';
          dotClass = 'bg-rose-400 animate-ping';
        } else if (simResult.blownComponents.size > 0) {
          statusLabel = `Overload (${simResult.blownComponents.size})`;
          statusClass = 'border-orange-500/60 text-orange-300 bg-orange-950/90 shadow-[0_0_16px_rgba(249,115,22,0.35)]';
          dotClass = 'bg-orange-400 animate-pulse';
        } else if (hasSource && !hasGround) {
          statusLabel = 'Add Ground';
          statusClass = 'border-amber-500/50 text-amber-300 bg-amber-950/85';
          dotClass = 'bg-amber-400 animate-pulse';
        } else if (!isSimulating) {
          statusLabel = 'Paused';
          statusClass = 'border-slate-500/35 text-slate-300 bg-slate-950/85';
          dotClass = 'bg-slate-500';
        } else if (simResult.activeNodeCount > 0 || simResult.totalCurrent > 0) {
          statusLabel = 'Circuit OK';
          statusClass = 'border-emerald-500/50 text-emerald-300 bg-emerald-950/85 shadow-[0_0_14px_rgba(16,185,129,0.25)]';
          dotClass = 'bg-emerald-400 animate-pulse';
        }

        return (
          <div
            style={{ top: 'calc(max(6px, env(safe-area-inset-top, 0px)) + 52px)' }}
            className={`fixed left-3 sm:left-4 z-20 pointer-events-none select-none flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-xl text-[11px] font-mono font-bold shadow-lg transition-colors ${statusClass}`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
            <span>{statusLabel}</span>
          </div>
        );
      })()}

      {/* 3D Mode Floating Quick-Action Pill (Rotate, Delete, Reset 3D Camera) */}
      {is3DVisible && !tutorialActive && (
        <div
          style={{
            // Below the mission card while a puzzle is open
            top: `calc(max(6px, env(safe-area-inset-top, 0px)) + ${gameMode === 'challenge' ? 130 : 102}px)`,
            borderColor: GLASS_THEMES[glassTheme].borderColor,
          }}
          className="fixed right-3 sm:right-4 z-20 flex flex-col gap-1.5 bg-slate-950/85 backdrop-blur-2xl border p-1.5 rounded-2xl shadow-2xl pointer-events-auto"
        >
          <button
            onClick={handleUndo}
            disabled={!canUndo}
            className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition flex items-center justify-center ${
              canUndo
                ? 'text-slate-200 hover:bg-white/10 active:scale-95'
                : 'text-slate-600 cursor-not-allowed opacity-50'
            }`}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleRedo}
            disabled={!canRedo}
            className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition flex items-center justify-center ${
              canRedo
                ? 'text-slate-200 hover:bg-white/10 active:scale-95'
                : 'text-slate-600 cursor-not-allowed opacity-50'
            }`}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-px bg-white/10 mx-1" />

          {activeScreen === '3d' && (
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                setMultimeter((prev) => ({ ...prev, enabled: !prev.enabled }));
              }}
              className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition flex items-center justify-center active:scale-95 ${
                multimeter.enabled ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
              }`}
              title="Multimeter (M)"
              aria-label="Multimeter"
              aria-pressed={multimeter.enabled}
            >
              <Gauge className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => {
              if (selectedComponentId) {
                soundFX.playClick(1.25);
                NativeBridge.haptic('light');
                handleRotateComponent(selectedComponentId);
              } else {
                addToast('info', 'Select a Part', 'Tap a 3D component first to rotate it.');
              }
            }}
            className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition flex items-center justify-center ${
              selectedComponentId
                ? 'text-slate-200 hover:bg-white/10 active:scale-95'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title="Rotate Selected 3D Component"
            aria-label="Rotate Selected 3D Component"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              if (selectedComponentId) {
                handleDeleteComponent(selectedComponentId);
                soundFX.playDisconnect();
              } else {
                addToast('info', 'Select to Delete', 'Tap a 3D component first to delete it.');
              }
            }}
            className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition flex items-center justify-center ${
              selectedComponentId
                ? 'text-slate-200 hover:text-red-400 hover:bg-red-500/10 active:scale-95'
                : 'text-slate-500 hover:text-red-400'
            }`}
            title="Delete Selected 3D Component"
            aria-label="Delete Selected 3D Component"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              soundFX.playClick(1.1);
              NativeBridge.haptic('light');
              setReset3dCameraTrigger((prev) => prev + 1);
            }}
            className="min-w-[40px] min-h-[40px] p-2 rounded-xl text-slate-200 hover:bg-white/10 active:scale-95 transition flex items-center justify-center"
            title="Reset 3D Camera"
            aria-label="Reset 3D Camera"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Right-Side Vertical Quick Toolbar (Screenshot 1) */}
      {(activeScreen === 'circuit' || activeScreen === 'challenges') && viewMode !== '3d' && (
        <div
          className={`fixed ${
            activeScreen === 'challenges' ? 'top-[132px]' : 'top-20'
          } right-3 sm:right-4 z-20 flex flex-col gap-1.5 bg-slate-950/85 backdrop-blur-2xl border border-cyan-500/30 p-1.5 rounded-2xl shadow-2xl`}
        >
          <button
            onClick={handleUndo}
            disabled={!canUndo}
            className={`p-2 rounded-xl transition ${
              canUndo ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-600 cursor-not-allowed opacity-50'
            }`}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleRedo}
            disabled={!canRedo}
            className={`p-2 rounded-xl transition ${
              canRedo ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-600 cursor-not-allowed opacity-50'
            }`}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-px bg-white/10 mx-1" />

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setActiveCanvasTool('select');
            }}
            className={`p-2 rounded-xl transition ${
              activeCanvasTool === 'select'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Select & Move Tool"
          >
            <MousePointer className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setActiveCanvasTool('wire');
              addToast('info', 'Wiring Mode', 'Click any component terminal pin to draw wires.');
            }}
            className={`p-2 rounded-xl transition ${
              activeCanvasTool === 'wire'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Wire Connector Tool"
          >
            <GitCommit className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setMultimeter((prev) => ({ ...prev, enabled: !prev.enabled }));
            }}
            className={`p-2 rounded-xl transition ${
              multimeter.enabled
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Toggle Multimeter Probes on Board"
            aria-label="Toggle Multimeter"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setOscilloscope((prev) => ({ ...prev, enabled: !prev.enabled }));
            }}
            className={`p-2 rounded-xl transition ${
              oscilloscope.enabled
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Toggle Oscilloscope (DSO) on Board"
            aria-label="Toggle Oscilloscope"
          >
            <Activity className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              const cam = getResponsiveCamera(tutorialActive, componentsRef.current, gridSize, true, wiresRef.current);
              setPan(cam.pan);
              setZoom(cam.zoom);
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white transition"
            title="Reset Camera & Center Board"
          >
            <Move className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              if (selectedComponentId) {
                handleDeleteComponent(selectedComponentId);
                soundFX.playDisconnect();
              } else {
                addToast('info', 'Select to Delete', 'Click a component or wire to delete it.');
              }
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-red-400 transition"
            title="Delete Selected Component (Del)"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}

      </div>

      {/* Floating Quick-Action HUD on Selected Component (in 2D mode) */}
      {viewMode !== '3d' && selectedComponent && (
        (() => {
          const rawX = selectedComponent.x * gridSize * zoom + pan.x;
          const rawY = selectedComponent.y * gridSize * zoom + pan.y - 48;
          const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
          const hasSlider = selectedComponent.type === 'potentiometer' || selectedComponent.type === 'ldr';
          const halfBarW = hasSlider ? 155 : 112;
          const compScreenX = Math.max(halfBarW + 12, Math.min(vw - halfBarW - 12, rawX));
          const minTopY = 124;
          const maxBottomY = Math.max(minTopY, vh - (96 + bannerSafeOffset));
          const compScreenY = Math.max(minTopY, Math.min(maxBottomY, rawY));
          const isBlown = selectedComponent.properties.isBlown || simResult.blownComponents.has(selectedComponent.id);

          return (
            <div
              style={{
                left: `${compScreenX}px`,
                top: `${compScreenY}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className="absolute z-25 flex items-center gap-1.5 glass-panel-glow border-cyan-400/50 rounded-2xl p-1.5 shadow-2xl select-none pointer-events-auto"
            >
              {/* Rotate */}
              <button
                onClick={() => {
                  soundFX.playClick(1.3);
                  handleRotateComponent(selectedComponent.id);
                }}
                className="p-1.5 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 rounded-xl transition"
                title="Rotate 90° (R)"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              {/* Duplicate */}
              <button
                onClick={() => {
                  soundFX.playConnect();
                  handleDuplicateComponent(selectedComponent);
                }}
                className="p-1.5 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 rounded-xl transition"
                title="Duplicate"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>

              {/* Quick toggle if switch */}
              {selectedComponent.type === 'switch' && (
                <button
                  onClick={() => {
                    soundFX.playClick(1.4);
                    handleUpdateComponent(selectedComponent.id, {
                      closed: !selectedComponent.properties.closed,
                    });
                  }}
                  className={`px-2 py-1 rounded-xl text-[10px] font-bold transition ${
                    selectedComponent.properties.closed
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                  title="Toggle Switch"
                >
                  {selectedComponent.properties.closed ? 'ON' : 'OFF'}
                </button>
              )}

              {/* Quick pulse if pushbutton */}
              {selectedComponent.type === 'pushbutton' && (
                <button
                  onMouseDown={() => {
                    soundFX.playClick(1.6);
                    handleUpdateComponent(selectedComponent.id, { closed: true });
                  }}
                  onMouseUp={() => {
                    handleUpdateComponent(selectedComponent.id, { closed: false });
                  }}
                  className="px-2 py-1 bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30 rounded-xl text-[10px] font-bold transition active:scale-95"
                  title="Click & Hold to Press"
                >
                  PUSH
                </button>
              )}

              {/* Quick Potentiometer / LDR Value Slider */}
              {(selectedComponent.type === 'potentiometer' || selectedComponent.type === 'ldr') && (
                <div className="flex items-center gap-1.5 px-1.5">
                  <span className="text-[10px] font-mono text-cyan-400 font-bold">
                    {Math.round((selectedComponent.properties.sliderValue ?? 0.5) * 100)}%
                  </span>
                  <input
                    id="quick-slider-input"
                    name="quickSlider"
                    aria-label="Component Value Slider"
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={selectedComponent.properties.sliderValue ?? 0.5}
                    onChange={(e) =>
                      handleUpdateComponent(selectedComponent.id, {
                        sliderValue: parseFloat(e.target.value),
                      })
                    }
                    className="w-16 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                  />
                </div>
              )}

              {/* Repair Button if Blown */}
              {isBlown && (
                <button
                  onClick={() => handleRepairComponent(selectedComponent.id)}
                  className="flex items-center gap-1 px-2 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 rounded-xl text-[10px] font-bold transition animate-pulse"
                  title="Repair Blown Part"
                >
                  <Wrench className="w-3 h-3" />
                  <span>Repair</span>
                </button>
              )}

              {/* Delete */}
              <button
                onClick={() => {
                  soundFX.playClick(0.9);
                  handleDeleteComponent(selectedComponent.id);
                }}
                className="p-1.5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-xl transition"
                title="Delete Part (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })()
      )}

      <div className={controlsClass}>
      {/* Floating HUD: Live Circuit Telemetry (Bottom Left) */}
      {activeScreen !== 'instruments' && (
      <div
        style={{ bottom: 'calc(var(--ad-banner-height, 0px) + 84px)' }}
        className="fixed left-4 z-20 hidden lg:flex items-center gap-4 glass-panel rounded-2xl px-3.5 py-2 text-xs font-mono shadow-2xl transition-[bottom] duration-200"
      >
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-slate-400">Nodes:</span>
          <span className="text-white font-bold">{simResult.activeNodeCount}</span>
        </div>
        <div className="w-px h-3 bg-white/10" />
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">Total I:</span>
          <span className="text-cyan-300 font-bold">
            {simResult.totalCurrent >= 1
              ? `${simResult.totalCurrent.toFixed(2)} A`
              : `${(simResult.totalCurrent * 1000).toFixed(1)} mA`}
          </span>
        </div>
        <div className="w-px h-3 bg-white/10" />
        <div className="flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-slate-400">Total P:</span>
          <span className="text-amber-300 font-bold">
            {simResult.totalPower >= 1
              ? `${simResult.totalPower.toFixed(2)} W`
              : `${(simResult.totalPower * 1000).toFixed(1)} mW`}
          </span>
        </div>
      </div>
      )}

      {/* Floating Zoom & Pan Controls (Below right toolbar on Mobile / Bottom Right on Desktop — zero banner or drawer overlap) */}
      {viewMode !== '3d' && activeScreen !== 'instruments' && (
        <div className="fixed top-[416px] right-3 flex-col max-md:[@media(max-height:760px)]:hidden md:top-auto md:bottom-[calc(var(--ad-banner-height,0px)+18px)] md:right-4 md:flex-row z-20 flex items-center gap-1.5 glass-panel p-1 rounded-2xl shadow-xl transition-[bottom] duration-200">
          <button
            onClick={() => setZoom((prev) => Math.min(2.5, prev * 1.15))}
            className="p-1.5 glass-button rounded-xl text-slate-300 transition"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((prev) => Math.max(0.4, prev * 0.85))}
            className="p-1.5 glass-button rounded-xl text-slate-300 transition"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const cam = getResponsiveCamera(tutorialActive, componentsRef.current, gridSize, true, wiresRef.current);
              setZoom(cam.zoom);
              setPan(cam.pan);
            }}
            className="p-1.5 glass-button rounded-xl text-slate-300 transition"
            title="Reset View"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Docked Live Split Meter & Component Card (Active in 2D & 3D Workbench) */}
      {(activeScreen === 'circuit' || activeScreen === '3d') &&
        !tutorialActive &&
        !multimeter.enabled &&
        !oscilloscope.enabled && (
          <DockedLabHUD
            components={components}
            selectedComponentId={selectedComponentId}
            simulation={simResult}
            isSimulating={isSimulating}
            onToggleSimulate={handleToggleSimulate}
            onSelectComponent={(id) => setSelectedComponentId(id)}
            onUpdateComponent={handleUpdateComponent}
            drawerOpen={componentDrawerOpen}
            drawerExpanded={componentDrawerExpanded}
            drawerHeight={componentDrawerHeight}
            glassTheme={glassTheme}
          />
        )}

      {/* Interactive Bottom Component Drawer */}
      {(activeScreen === 'circuit' || activeScreen === '3d' || activeScreen === 'challenges') && (
        <ComponentDrawer
          onSpawnComponent={handleSpawnComponent}
          isPro={isPro}
          hasLogicPack={hasLogicPack}
          hasSensorsPack={hasSensorsPack}
          onOpenProModal={openProModal}
          activeScreen={activeScreen}
          glassTheme={glassTheme}
          onOpenChange={setComponentDrawerOpen}
          onLayoutChange={handleDrawerLayoutChange}
        />
      )}

      {/* Interactive Truth Table & Live Input Toggle Drawer for Logic Gates & NE555 */}
      {selectedComponent && billingService.isLogicComponent(selectedComponent.type) && (
        <LogicTruthTableDrawer
          component={selectedComponent}
          components={components}
          wires={wires}
          simulation={simResult}
          onUpdateComponent={handleUpdateComponent}
        />
      )}

      {/* Real-time Component Property Inspector */}
      {selectedComponent && (
        <InspectorModal
          component={selectedComponent}
          simulation={simResult}
          onUpdateComponent={handleUpdateComponent}
          onRotateComponent={handleRotateComponent}
          onDeleteComponent={handleDeleteComponent}
          onDuplicateComponent={handleDuplicateComponent}
          onRepairComponent={handleRepairComponent}
          onClose={() => setSelectedComponentId(null)}
        />
      )}

      </div>

      {/* Digital Multimeter (DMM) floating widget on canvas */}
      {multimeter.enabled && (activeScreen === 'circuit' || activeScreen === '3d') && (
        <Multimeter
          state={multimeter}
          simulation={simResult}
          components={components}
          wires={wires}
          history={dmmHistory}
          onUpdateState={(partial) => setMultimeter((prev) => ({ ...prev, ...partial }))}
          onClose={() => setMultimeter((prev) => ({ ...prev, enabled: false }))}
        />
      )}

      {/* Real-Time Digital Oscilloscope (DSO) floating widget on canvas */}
      {oscilloscope.enabled && (activeScreen === 'circuit' || activeScreen === '3d') && (
        <Oscilloscope
          state={oscilloscope}
          simulation={simResult}
          history={scopeHistory}
          maxSourceHz={components.reduce(
            (hz, c) => (c.type === 'ac_source' ? Math.max(hz, c.properties.frequency ?? 60) : hz),
            0
          )}
          onUpdateState={(partial) => setOscilloscope((prev) => ({ ...prev, ...partial }))}
          onClose={() => setOscilloscope((prev) => ({ ...prev, enabled: false }))}
        />
      )}

      <div className={controlsClass}>
      {/* Challenge / Guided Puzzle HUD Panel (Screenshot 3) */}
      {(activeScreen === 'challenges' || gameMode === 'challenge') && currentChallenge && (
        <ChallengePanel
          level={currentChallenge}
          isLive={loadedLevelId === currentChallenge.id && simulatedBoard.get(simResult) === components}
          simulation={simResult}
          components={components}
          wires={wires}
          onResetLevel={() => {
            setComponents(currentChallenge.initialComponents);
            setWires(currentChallenge.initialWires);
            solverRef.current.reset();
            particleSystemRef.current.clear();
            prevBlownRef.current.clear();
          }}
          onSolved={handlePuzzleSolved}
          onNextLevel={() => {
            if (currentLevelIndex < CHALLENGE_LEVELS.length - 1) {
              setCurrentLevelIndex((prev) => prev + 1);
            }
          }}
          hasNextLevel={currentLevelIndex < CHALLENGE_LEVELS.length - 1}
          isPro={isPro}
          onOpenProModal={() => setShowProModal(true)}
          currentLevelIndex={currentLevelIndex}
          onPromptRating={() => setShowRatingModal(true)}
        />
      )}

      </div>

      {/* Presets Modal */}
      {showPresetsModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Presets..." overlay />}>
          <PresetsModal
            onSelectPreset={(comps, wrs, presetTitle) => {
              leavePuzzle();
              setComponents(comps);
              setWires(wrs);
              const cam = getResponsiveCamera(false, comps, gridSize, false, wrs);
              setPan(cam.pan);
              setZoom(cam.zoom);
              setActiveExperimentTitle(presetTitle || null);
              setActiveRealExperiment(null);
              setSelectedComponentId(null);
              setWiringFromPinId(null);
              clearHistory();
              solverRef.current.reset();
              particleSystemRef.current.clear();
              addToast('success', 'Circuit Loaded', `Loaded circuit with ${comps.length} components.`);
            }}
            onClose={() => setShowPresetsModal(false)}
            isPro={isPro}
            hasLogicPack={hasLogicPack}
            hasSensorsPack={hasSensorsPack}
            onOpenProModal={openProModal}
            currentComponents={components}
            currentWires={wires}
          />
        </Suspense>
      )}

      {/* Real Lab Viral DIY Experiments Modal */}
      {showRealLabModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Real Lab..." overlay />}>
          <RealLabModal
            onSelectExperiment={handleSelectRealExperiment}
            onClose={() => setShowRealLabModal(false)}
            isPro={isPro}
            hasSensorsPack={hasSensorsPack}
            onOpenProModal={openProModal}
          />
        </Suspense>
      )}

      <div className={controlsClass}>
      {/* Real-World Environment Simulator Controls (Day/Night, Water Level, Laser Beam) */}
      {activeRealExperiment && (activeScreen === 'circuit' || activeScreen === '3d') && (
        <RealEnvironmentWidget
          experiment={activeRealExperiment}
          components={components}
          simulation={simResult}
          is3D={activeScreen === '3d' || viewMode === '3d'}
          onUpdateComponentProperty={handleUpdateComponentProperty}
          onRepairComponent={handleRepairComponent}
          onClose={() => setActiveRealExperiment(null)}
        />
      )}

      </div>

      {/* Share / Export Modal */}
      {showShareModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Export Studio..." overlay />}>
          <ShareModal
            components={components}
            wires={wires}
            simulation={simResult}
            oscilloscopeVoltage={simResult.oscilloscopeVoltage}
            onLoadCircuit={(comps, wrs) => {
              leavePuzzle();
              setComponents(comps);
              setWires(wrs);
              setSelectedComponentId(null);
              setWiringFromPinId(null);
              solverRef.current.reset();
              particleSystemRef.current.clear();
              addToast('success', 'Circuit Imported', 'Loaded custom circuit.');
            }}
            onClose={() => setShowShareModal(false)}
            isPro={isPro}
            hasPdfPack={hasPdfPack}
            onOpenProModal={openProModal}
            onOpenLabReport={handleOpenLabReport}
            onExportBlueprintImage={handleExportImage}
            getBoardPicture={getBoardPicture}
            onPromptRating={() => setShowRatingModal(true)}
          />
        </Suspense>
      )}

      {/* Multi-Page PDF Lab Report & BOM Customization Modal */}
      {showLabReportModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Report Builder..." overlay />}>
          <LabReportModal
            components={components}
            wires={wires}
            simulation={simResult}
            activeExperimentTitle={
              activeExperimentTitle ||
              (gameMode === 'challenge' ? currentChallenge?.title : null)
            }
            isPro={isPro}
            onCapture3DSnapshot={() => live3dSnapshotRef.current?.() ?? null}
            onClose={() => setShowLabReportModal(false)}
            onSuccess={(msg) => addToast('success', 'PDF Lab Report Ready!', msg)}
            onError={(msg) => addToast('warning', 'PDF Export Notice', msg)}
          />
        </Suspense>
      )}

      {/* Privacy Policy & Google Sites Slide Modal */}
      {showPrivacyModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Privacy Policy..." overlay />}>
          <PrivacyPolicyModal
            isOpen={showPrivacyModal}
            onClose={() => setShowPrivacyModal(false)}
          />
        </Suspense>
      )}

      {/* Google Play Billing Pro Upgrade Modal */}
      {showProModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Pro Upgrade..." overlay />}>
          <ProUpgradeModal
            isOpen={showProModal}
            highlightReason={proHighlightReason}
            initialSection={proInitialSection}
            onClose={() => {
              setShowProModal(false);
              setProHighlightReason(undefined);
              setProInitialSection('pro');
            }}
            onSuccess={() => {
              setIsPro(billingService.isPro);
              setHasLogicPack(billingService.hasLogicPack());
              setHasSensorsPack(billingService.hasSensorsPack());
              setHasPdfPack(billingService.hasPdfPack());
              addToast('success', 'Welcome to Pro!', 'Ad-free experience & Pro features are now unlocked.');
            }}
          />
        </Suspense>
      )}

      {/* Google Play Rating & In-App Review Modal */}
      {showRatingModal && (
        <Suspense fallback={<CyberGlassLoader label="Loading Rating..." overlay />}>
          <RatingModal
            isOpen={showRatingModal}
            onClose={() => setShowRatingModal(false)}
            onToast={addToast}
          />
        </Suspense>
      )}

      {/* Sparks Store Modal */}
      {showSparksShopModal && (
        <Suspense fallback={<CyberGlassLoader label="Opening Sparks Store..." overlay />}>
          <SparksShopModal
            onClose={() => setShowSparksShopModal(false)}
            onToast={addToast}
            onOpenSparksPacks={() => {
              setShowSparksShopModal(false);
              setProInitialSection('addons');
              setShowProModal(true);
            }}
          />
        </Suspense>
      )}

      {/* Game-Style Hands-On Interactive Tutorial */}
      <InteractiveTutorial
        active={tutorialActive}
        components={components}
        wires={wires}
        pan={pan}
        zoom={zoom}
        gridSize={gridSize}
        wiringFromPinId={wiringFromPinId}
        selectedComponentId={selectedComponentId}
        activeScreen={activeScreen}
        viewMode={viewMode}
        pin3DProjectorRef={pin3DProjectorRef}
        onComplete={handleCompleteTutorial}
        onSkip={handleSkipTutorial}
      />

      {/* Floating +XP / OVERLOAD! Game Popups over the Circuit */}
      <div className="fixed inset-0 z-40 pointer-events-none overflow-hidden">
        {floatingPopups.map((p) => (
          <div
            key={p.id}
            style={{ left: `${p.x}px`, top: `${p.y}px` }}
            className={`absolute animate-float-popup font-display font-bold text-sm sm:text-base tracking-wider px-2.5 py-0.5 rounded-full shadow-lg border ${
              p.tone === 'danger'
                ? 'bg-red-600/90 text-white border-red-300 shadow-red-500/50'
                : p.tone === 'sparks'
                ? 'bg-amber-400/95 text-slate-950 border-yellow-200 shadow-amber-500/50'
                : 'bg-cyan-400/95 text-slate-950 border-cyan-200 shadow-cyan-500/50'
            }`}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Cyber Toast Notifications Container */}
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        hasBottomActionBar={activeScreen === 'challenges' || gameMode === 'challenge'}
      />

      <div className={controlsClass}>
      {/* 3D Mast Floating Bottom Navigation Bar */}
      <BottomNav3D
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        isRealLabActive={!!activeRealExperiment}
        glassTheme={glassTheme}
      />

      </div>

      {/* Dedicated Non-Interactive Safe-Zone Backdrop behind Native AdMob Banner (prevents accidental clicks & canvas overlap) */}
      {bannerSafeOffset > 0 && (
        <div
          aria-hidden="true"
          style={{ height: `${bannerSafeOffset}px` }}
          className="fixed bottom-0 left-0 right-0 z-30 bg-[#030712]/95 border-t border-white/10 pointer-events-auto"
        />
      )}

      <div className={controlsClass}>
      {/* Quick Status / Hints overlay at bottom right */}
      <div
        style={{ bottom: 'calc(var(--ad-banner-height, 0px) + 74px)' }}
        className="fixed right-4 z-20 pointer-events-none hidden md:flex items-center gap-3 text-[11px] font-mono text-slate-300 glass-pill px-3.5 py-1.5 rounded-full shadow-lg transition-[bottom] duration-200"
      >
        {viewMode === '3d' ? (
          <>
            <span className="text-cyan-400 font-semibold">Left-drag: Orbit</span>
            <span className="text-white/20">•</span>
            <span className="text-purple-300">Right-drag: Pan</span>
            <span className="text-white/20">•</span>
            <span className="text-emerald-300">Scroll: Zoom</span>
            <span className="text-white/20">•</span>
            <span>Click switch to flip</span>
            <span className="text-white/20">•</span>
            <span>Click pins to wire</span>
          </>
        ) : (
          <>
            <span>Click pin to wire</span>
            <span className="text-white/20">•</span>
            <span>Drag probes on board</span>
            <span className="text-white/20">•</span>
            <span>Space: Pause/Run</span>
            <span className="text-white/20">•</span>
            <span>R: Rotate</span>
            <span className="text-white/20">•</span>
            <span>Del: Remove</span>
          </>
        )}
      </div>
      </div>

      {controlsHidden && (
        <button
          onClick={() => {
            soundFX.playClick();
            NativeBridge.haptic('light');
            setControlsHidden(false);
          }}
          style={{ top: 'max(6px, env(safe-area-inset-top, 0px))' }}
          className="fixed right-2 sm:right-4 z-30 w-11 h-11 rounded-2xl bg-slate-950/70 border border-white/20 text-cyan-300 flex items-center justify-center active:scale-95 transition"
          title={t.showControls}
          aria-label={t.showControls}
        >
          <Eye className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

export default App;
