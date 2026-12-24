import './ui/tokens.css';
import { loadSave, persistSave } from './core/save';
import type { PlayerSave, RunTelemetry } from './core/types';
import { GameEngine } from './game/engine';
import { AppUI } from './ui/app-ui';

const canvasWrap = document.getElementById('canvas-wrap')!;
const uiRoot = document.getElementById('ui-root')!;

let save: PlayerSave = loadSave();

const ui = new AppUI(uiRoot, save, {
  onStartRace(cfg) {
    engine.startRace(cfg);
  },
  onEnterGarage() {
    engine.enterGarage();
  },
  onRestartRace() {
    engine.restartRace();
  },
  onTogglePause() {
    engine.togglePause();
  },
  onCycleCamera() {
    return engine.cycleCamera();
  },
  onSkipCheckpoint() {
    engine.skipCheckpointSequence();
  },
  onSaveChanged(nextSave) {
    save = nextSave;
    persistSave(save);
    engine.updateSaveRef(save);
  },
  onSettingsChanged() {
    engine.applySettings(save.settings);
  },
  onTouch(control, pressed) {
    engine.setTouchControl(control, pressed);
  }
});

const engine = new GameEngine(canvasWrap, save, {
  onHudUpdate(snap) {
    ui.updateHud(snap);
  },
  onPauseChange(paused) {
    ui.setPaused(paused);
  },
  onCameraModeChange(mode) {
    save.settings.cameraMode = mode;
    persistSave(save);
  },
  onRunEnd(tel: RunTelemetry) {
    save.cash += tel.cashTotal;
    save.totalOvertakes += tel.closeOvertakes;
    save.totalDistanceKm = Number((save.totalDistanceKm + tel.distanceM / 1000).toFixed(2));

    if (tel.config.mode === 'career' && tel.config.missionId && tel.starsEarned > 0) {
      const prev = save.missionStars[tel.config.missionId] ?? 0;
      if (tel.starsEarned > prev) save.missionStars[tel.config.missionId] = tel.starsEarned as 1 | 2 | 3;
    }
    if (tel.config.mode === 'endless' && tel.score > save.bestEndlessScore) {
      save.bestEndlessScore = tel.score;
      save.bestEndlessDistM = Math.max(save.bestEndlessDistM, tel.distanceM);
      save.pbGhost = tel.ghostSamples;
    }
    if (tel.config.mode === 'timetrial' && tel.distanceM > save.bestTimeTrialDistM) {
      save.bestTimeTrialDistM = tel.distanceM;
    }
    if (tel.config.mode === 'riot' && tel.score > save.bestRiotScore) {
      save.bestRiotScore = tel.score;
    }

    persistSave(save);
    ui.setSave(save);
    ui.showResults(tel);
  }
});

// Unlock Web Audio (and start the background music) on the first user gesture.
window.addEventListener('pointerdown', () => engine.unlockAudio(), { passive: true });

// Keyboard quick jump from Results -> Garage
window.addEventListener('keydown', e => {
  if (e.code === 'KeyG' && !(e.target instanceof HTMLInputElement)) {
    engine.enterGarage();
    ui.showScreen('garage');
  }
});
