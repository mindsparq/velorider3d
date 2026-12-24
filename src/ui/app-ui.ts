import type {
  AppScreen,
  BiomeId,
  CameraMode,
  GameMode,
  PlayerSave,
  QualityTier,
  RaceConfig,
  RunTelemetry,
  TimeMood,
  TrafficDir,
  WeatherId
} from '../core/types';
import { applyDocumentLang, t, type I18nKey } from '../core/i18n';
import { QUALITY_PRESETS } from '../core/quality';
import { createDefaultSave, exportSaveJson, importSaveJson } from '../core/save';
import {
  BIKES,
  estimateZeroToHundredSec,
  getBikeById,
  getEffectiveStats,
  getTopSpeedKmh,
  getUpgradeCost,
  GLOVES,
  PAINTS
} from '../data/bikes';
import { formatMissionGoal, getMissionById, MISSIONS } from '../data/missions';
import { BLASTER_MAX_LEVEL, getBlasterStats, getBlasterUpgradeCost } from '../game/autofire';
import type { HudSnapshot } from '../game/engine';

export interface UiActions {
  onStartRace: (config: RaceConfig) => void;
  onEnterGarage: () => void;
  onRestartRace: () => void;
  onTogglePause: () => void;
  onCycleCamera: () => CameraMode;
  onSkipCheckpoint?: () => void;
  onSaveChanged: (save: PlayerSave) => void;
  onSettingsChanged: () => void;
  onTouch: (
    control: 'throttle' | 'brake' | 'left' | 'right' | 'wheelie' | 'horn' | 'fire' | 'nitro' | 'jump',
    pressed: boolean
  ) => void;
}

function buildSpeedSparklineSvg(samples: number[]): string {
  const w = 480;
  const h = 104;
  if (samples.length < 2) {
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="104" role="img" aria-label="Speed graph"><text x="12" y="56" fill="#94a3b8" font-size="12">Ride longer for speed telemetry</text></svg>`;
  }
  const maxV = Math.max(140, ...samples);
  const plotTop = 26;
  const plotBottom = h - 12;
  const yFor = (v: number) => plotBottom - (v / maxV) * (plotBottom - plotTop);
  const pts = samples
    .map((v, i) => {
      const x = ((i / (samples.length - 1)) * (w - 20) + 10).toFixed(1);
      return `${x},${yFor(v).toFixed(1)}`;
    })
    .join(' ');
  const y100 = yFor(100).toFixed(1);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="104" role="img" aria-label="Speed over time">
    <line x1="10" y1="${y100}" x2="${w - 10}" y2="${y100}" stroke="#f59e0b" stroke-dasharray="4 4" stroke-opacity="0.55" />
    <text x="14" y="${Number(y100) - 5}" fill="#f59e0b" font-size="10">100 km/h bonus</text>
    <polyline fill="none" stroke="#22d3ee" stroke-width="2.5" points="${pts}" stroke-linejoin="round" stroke-linecap="round" />
    <text x="${w - 12}" y="14" text-anchor="end" fill="#cbd5e1" font-size="10">Peak ${Math.max(...samples)} km/h</text>
  </svg>`;
}

export class AppUI {
  private root: HTMLElement;
  private save: PlayerSave;
  private actions: UiActions;
  private screen: AppScreen = 'garage';
  private paused = false;
  private settingsOpen = false;
  private activeChapter: 1 | 2 | 3 | 4 | 5 = 1;
  private garageDrawer: 'closed' | 'upgrades' | 'style' = 'closed';
  private lastTelemetry: RunTelemetry | null = null;
  private draftConfig: RaceConfig;
  private garageBrowseIdx = 0;
  private touchUi = false;
  private lastBanterSeq = -1;

  // Cached HUD element refs for zero-alloc 15 Hz updates
  private hudEls: Record<string, HTMLElement | null> = {};

  private isTouchUi(): boolean {
    const mode = this.save.settings.touchControls;
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  }

  private releaseTouchControls(): void {
    for (const c of ['throttle', 'brake', 'left', 'right', 'wheelie', 'horn', 'fire', 'nitro', 'jump'] as const) {
      this.actions.onTouch(c, false);
    }
  }

  constructor(root: HTMLElement, save: PlayerSave, actions: UiActions) {
    this.root = root;
    this.save = save;
    this.actions = actions;
    this.draftConfig = { ...save.lastRaceConfig };
    this.garageBrowseIdx = Math.max(0, BIKES.findIndex(b => b.id === save.selectedBikeId));
    applyDocumentLang(save.settings.lang);
    document.documentElement.dataset.contrast = save.settings.highContrast ? 'high' : 'default';
    this.render();
  }

  public setSave(save: PlayerSave): void {
    this.save = save;
    applyDocumentLang(save.settings.lang);
    document.documentElement.dataset.contrast = save.settings.highContrast ? 'high' : 'default';
  }

  public showScreen(screen: AppScreen): void {
    this.screen = screen;
    if (screen !== 'garage') this.garageDrawer = 'closed';
    this.paused = false;
    this.render();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (this.screen === 'race') this.render();
  }

  public showResults(telemetry: RunTelemetry): void {
    this.lastTelemetry = telemetry;
    this.screen = 'results';
    this.paused = false;
    this.render();
  }

  public updateHud(snap: HudSnapshot): void {
    if (this.screen !== 'race' || !this.hudEls.speed) return;
    const isMph = this.save.settings.speedUnit === 'mph';
    const lang = this.save.settings.lang;
    const spd = isMph ? Math.round(snap.speedKmh * 0.621371) : Math.round(snap.speedKmh);
    const unitLabel = isMph ? 'MPH' : 'KM/H';
    this.hudEls.speed.textContent = String(spd);
    this.hudEls.speed.classList.toggle('bonus', snap.speedKmh >= 100);
    if (this.hudEls.unitGear) this.hudEls.unitGear.textContent = `${unitLabel} · ${t('gear', this.save.settings.lang)} ${snap.speedKmh < 1 ? 'N' : snap.gear}`;
    if (this.hudEls.score) this.hudEls.score.textContent = snap.score.toLocaleString();
    if (this.hudEls.cash) this.hudEls.cash.textContent = `$${snap.cashRun.toLocaleString()}`;
    if (this.hudEls.dist) this.hudEls.dist.textContent = `${(snap.distanceM / 1000).toFixed(2)} km`;

    if (this.hudEls.timer && this.hudEls.timerWrap) {
      if (snap.timeRemainingSec !== null) {
        this.hudEls.timerWrap.style.display = 'block';
        this.hudEls.timer.textContent = `${snap.timeRemainingSec.toFixed(1)}s`;
      } else {
        this.hudEls.timerWrap.style.display = 'none';
      }
    }

    if (this.hudEls.missionWrap && this.hudEls.missionText && this.hudEls.missionFill) {
      if (snap.missionLabel) {
        this.hudEls.missionWrap.style.display = 'block';
        const gapStr = snap.rivalGapM !== null ? ` · Rival ${snap.rivalGapM >= 0 ? '+' : ''}${snap.rivalGapM}m` : '';
        this.hudEls.missionText.textContent = `${snap.missionLabel} (${snap.missionProgressPct}%)${gapStr}`;
        this.hudEls.missionFill.style.width = `${snap.missionProgressPct}%`;
      } else {
        this.hudEls.missionWrap.style.display = 'none';
      }
    }

    if (this.hudEls.fps) {
      this.hudEls.fps.style.display = this.save.settings.showFps && !this.touchUi ? 'block' : 'none';
      this.hudEls.fps.textContent = `${snap.fps} FPS · ${snap.drawCalls} dc`;
      this.hudEls.fps.dataset.fps = String(snap.fps);
      this.hudEls.fps.dataset.drawCalls = String(snap.drawCalls);
      this.hudEls.fps.dataset.triangles = String(snap.triangles);
    }

    if (this.hudEls.steerLeft) this.hudEls.steerLeft.classList.toggle('active', snap.steer < -0.12);
    if (this.hudEls.steerRight) this.hudEls.steerRight.classList.toggle('active', snap.steer > 0.12);

    if (this.hudEls.callout) {
      this.hudEls.callout.textContent = snap.calloutText;
      this.hudEls.callout.className = `hud-center-callout tone-${snap.calloutTone}`;
    }

    if (this.hudEls.banter) {
      const showBanter = !!snap.banterText;
      if (showBanter) {
        const changed = snap.banterSeq !== this.lastBanterSeq;
        const banterEl = this.hudEls.banter;
        banterEl.className = `hud-banter banter-${snap.banterSpeaker}`;
        if (changed) {
          // Restart the pop-in animation on every new line/speaker.
          void banterEl.offsetWidth;
          banterEl.classList.add('pop');
        }
        this.lastBanterSeq = snap.banterSeq;
        if (this.hudEls.banterSpeaker) {
          this.hudEls.banterSpeaker.textContent =
            snap.banterSpeaker === 'enemy' ? t('banterEnemy', lang)
              : snap.banterSpeaker === 'crew' ? (lang === 'ne' ? 'रेडियो' : 'CREW')
                : t('banterRider', lang);
        }
        if (this.hudEls.banterText) this.hudEls.banterText.textContent = snap.banterText;
        banterEl.style.display = 'flex';
      } else {
        this.hudEls.banter.style.display = 'none';
      }
    }

    if (this.hudEls.pillWrong) this.hudEls.pillWrong.style.display = snap.wrongWay ? 'inline-flex' : 'none';
    if (this.hudEls.pillWheelie) this.hudEls.pillWheelie.style.display = snap.wheelie ? 'inline-flex' : 'none';
    if (this.hudEls.pillDraft) this.hudEls.pillDraft.style.display = snap.slipstream ? 'inline-flex' : 'none';
    if (this.hudEls.pillCombo) {
      this.hudEls.pillCombo.style.display = snap.combo > 1 ? 'inline-flex' : 'none';
      this.hudEls.pillCombo.textContent = `COMBO ×${snap.combo}`;
    }
    if (this.hudEls.camBtn) {
      const camKey = snap.cameraMode === 'third' ? 'camThird' : snap.cameraMode === 'cinematic' ? 'camCine' : 'camFirst';
      this.hudEls.camBtn.textContent = this.touchUi ? 'CAM' : `${t('camera', lang)} · ${t(camKey, lang)}`;
      this.hudEls.camBtn.dataset.camera = snap.cameraMode;
    }

    // --- Road Riot Evolution vitals, pickups & combat reticle ---
    if (this.hudEls.healthFill) this.hudEls.healthFill.style.width = `${Math.max(0, Math.min(100, (snap.health / Math.max(1, snap.maxHealth)) * 100))}%`;
    if (this.hudEls.healthVal) this.hudEls.healthVal.textContent = String(Math.round(snap.health));
    if (this.hudEls.healthRow) this.hudEls.healthRow.classList.toggle('critical', snap.health < 35);
    if (this.hudEls.shieldFill) this.hudEls.shieldFill.style.width = `${Math.max(0, Math.min(100, snap.shield))}%`;
    if (this.hudEls.shieldVal) this.hudEls.shieldVal.textContent = String(Math.round(snap.shield));
    if (this.hudEls.shieldRow) this.hudEls.shieldRow.style.display = this.touchUi && snap.shield <= 0 ? 'none' : 'flex';
    if (this.hudEls.nitroFill) this.hudEls.nitroFill.style.width = `${Math.max(0, Math.min(100, snap.nitro))}%`;
    if (this.hudEls.nitroVal) this.hudEls.nitroVal.textContent = String(Math.round(snap.nitro));
    if (this.hudEls.nitroRow) this.hudEls.nitroRow.classList.toggle('active', snap.nitroActive);
    if (this.hudEls.blasterFill) this.hudEls.blasterFill.style.width = `${Math.max(0, Math.min(100, snap.blaster))}%`;
    if (this.hudEls.blasterVal) this.hudEls.blasterVal.textContent = String(Math.round(snap.blaster));
    if (this.hudEls.coins) this.hudEls.coins.textContent = String(snap.coinsRun);
    if (this.hudEls.drones) this.hudEls.drones.textContent = String(snap.dronesRun);
    if (this.hudEls.air) {
      this.hudEls.air.style.display = snap.airborne ? 'inline-flex' : 'none';
      if (snap.airborne) this.hudEls.air.textContent = `${t('air', lang)} ${snap.airTimeSec.toFixed(1)}s`;
    }
    if (this.hudEls.reticle) {
      this.hudEls.reticle.classList.toggle('locked', snap.lockActive);
      this.hudEls.reticle.classList.toggle('hit', snap.hitMarker > 0.02);
      if (snap.lockActive && snap.reticleVisible) {
        this.hudEls.reticle.style.left = `${snap.reticleX.toFixed(1)}%`;
        this.hudEls.reticle.style.top = `${snap.reticleY.toFixed(1)}%`;
      } else {
        this.hudEls.reticle.style.left = '50%';
        this.hudEls.reticle.style.top = '50%';
      }
      if (this.hudEls.lockLabel) {
        if (snap.lockActive && snap.lockName) {
          const phaseLabel = snap.lockPhase ? ` (${snap.lockPhase})` : '';
          this.hudEls.lockLabel.textContent = `LOCK · ${snap.lockName}${phaseLabel}`;
        } else {
          this.hudEls.lockLabel.textContent = snap.lockActive ? 'LOCK · —' : '';
        }
      }
    }
    if (this.hudEls.damage) {
      this.hudEls.damage.style.opacity = Math.max(0, Math.min(0.85, snap.damageFlash * 0.85)).toFixed(2);
    }
    if (this.hudEls.pillPed) this.hudEls.pillPed.style.display = snap.pedAlert ? 'inline-flex' : 'none';
    if (this.hudEls.checkpointBanner) {
      if (snap.checkpointActive) {
        this.hudEls.checkpointBanner.style.display = 'flex';
        if (this.hudEls.checkpointText) {
          this.hudEls.checkpointText.textContent = `${t('checkpointRank', lang)} ${snap.checkpointRank} · +${snap.checkpointBonusSec}s · ${t('megaPower', lang)}`;
        }
      } else {
        this.hudEls.checkpointBanner.style.display = 'none';
      }
    }
  }

  private totalStars(): number {
    return Object.values(this.save.missionStars).reduce((a, b) => a + b, 0);
  }

  private ensureBikeProgress(bikeId: string) {
    if (!this.save.bikeProgress[bikeId]) {
      const b = getBikeById(bikeId);
      this.save.bikeProgress[bikeId] = { powerLvl: 0, handlingLvl: 0, brakingLvl: 0, paintId: b.defaultPaint, gloveId: 'carbon-black' };
    }
    return this.save.bikeProgress[bikeId];
  }

  private renderTopBar(): string {
    const lang = this.save.settings.lang;
    return `
      <header class="topbar interactive ${this.screen === 'garage' ? 'topbar-garage' : ''}">
        <div class="brand"><span class="brand-dot" aria-hidden="true"></span><span>${t('brand', lang)}</span></div>
        <nav class="nav-tabs" aria-label="Main navigation">
          <button data-nav="garage" class="${this.screen === 'garage' ? 'btn-active' : ''}">${t('garage', lang)}</button>
          <button data-nav="career" class="${this.screen === 'career' ? 'btn-active' : ''}">${t('career', lang)}</button>
          <button data-nav="modes" class="${this.screen === 'modes' ? 'btn-active' : ''}">${t('modes', lang)}</button>
          <button data-action="open-settings">${t('settings', lang)}</button>
        </nav>
        <div class="topbar-right">
          <span class="pill num" style="color:var(--color-info)">${t('riderLevel', lang)} ${this.save.riderLevel ?? 1}</span>
          <span class="pill pill-cash num">$${this.save.cash.toLocaleString()}</span>
          <span class="pill pill-star num">★ ${this.totalStars()}/${MISSIONS.length * 3}</span>
          <button data-action="toggle-lang" aria-label="Toggle language">${lang === 'en' ? 'ने' : 'EN'}</button>
          <button data-action="toggle-mute" aria-label="Toggle sound">${this.save.settings.muted ? '🔇' : '🔊'}</button>
          <button class="btn-primary btn-ride" data-action="quick-ride">${t('rideNow', lang)}</button>
        </div>
      </header>
    `;
  }

  private renderGarage(): string {
    const lang = this.save.settings.lang;
    const bike = BIKES[this.garageBrowseIdx] ?? getBikeById(this.save.selectedBikeId);
    const owned = this.save.ownedBikes.includes(bike.id);
    const selected = this.save.selectedBikeId === bike.id;
    const prog = this.ensureBikeProgress(bike.id);
    const stats = getEffectiveStats(bike, prog);
    const topKmh = getTopSpeedKmh(stats);
    const z100 = estimateZeroToHundredSec(stats);
    const blasterLvl = Math.max(0, Math.min(BLASTER_MAX_LEVEL, Math.floor(this.save.blasterLevel ?? 0)));
    const blasterStats = getBlasterStats(blasterLvl);
    const blasterCost = getBlasterUpgradeCost(blasterLvl);
    const topSpeedText = this.save.settings.speedUnit === 'mph' ? `${Math.round(topKmh * 0.621371)} mph` : `${topKmh} km/h`;
    const blasterRow = `
      <div class="stat-row">
        <div class="stat-head">
          <span>${t('fireIntensity', lang)} <span class="mono" style="color:var(--color-text-muted)">(${blasterLvl}/${BLASTER_MAX_LEVEL})</span></span>
          <span class="stat-right">
            <span class="mono stat-val-sm">DMG ${blasterStats.damage} · ${blasterStats.rangeM}m · ${Math.round(1 / blasterStats.cooldownSec)}/s</span>
            ${blasterCost !== null
              ? `<button class="btn-upg" data-upgrade-blaster ${this.save.cash >= blasterCost ? '' : 'disabled'}>${t('upgrade', lang)} $${blasterCost}</button>`
              : `<span class="mono" style="color:var(--color-success);font-size:0.74rem">${t('maxed', lang)}</span>`}
          </span>
        </div>
        <div class="stat-track">
          <div class="stat-fill" style="width:${(blasterLvl / BLASTER_MAX_LEVEL) * 100}%"></div>
        </div>
        <div class="garage-sub-note">${t('autoFire', lang)}</div>
      </div>
    `;

    const makeStatRow = (label: string, val: number, _maxVal: number, lvlKey: 'powerLvl' | 'handlingLvl' | 'brakingLvl', statName: 'power' | 'handling' | 'braking') => {
      const lvl = prog[lvlKey];
      const nextPreview = owned && lvl < 5 ? Math.round(((bike.max[statName] - bike.base[statName]) / 5)) : 0;
      const cost = getUpgradeCost(bike, lvl);
      const canAfford = this.save.cash >= cost;
      return `
        <div class="stat-row">
          <div class="stat-head">
            <span>${label} <span class="mono" style="color:var(--color-text-muted)">(${lvl}/5)</span></span>
            <span class="stat-right">
              <span class="mono">${val}${nextPreview ? ` <span style="color:var(--color-success)">+${nextPreview}</span>` : ''}</span>
              ${owned && lvl < 5
                ? `<button class="btn-upg" data-upgrade="${statName}" data-bike="${bike.id}" ${canAfford ? '' : 'disabled'}>${t('upgrade', lang)} $${cost}</button>`
                : owned ? `<span class="mono" style="color:var(--color-success);font-size:0.74rem">${t('maxed', lang)}</span>` : ''}
            </span>
          </div>
          <div class="stat-track">
            <div class="stat-fill" style="width:${Math.min(100, val)}%"></div>
            ${nextPreview ? `<div class="stat-delta" style="left:${val}%;width:${Math.min(100 - val, nextPreview)}%"></div>` : ''}
          </div>
        </div>
      `;
    };

    const paintSwatches = PAINTS.map(p => {
      const has = this.save.ownedPaints.includes(p.id);
      const act = prog.paintId === p.id;
      return `<button class="swatch ${act ? 'active' : ''}" data-paint="${p.id}" style="background:${p.hex}" title="${p.name}${has ? '' : ` ($${p.price})`}" aria-label="${p.name}"></button>`;
    }).join('');

    const gloveSwatches = GLOVES.map(g => {
      const has = this.save.ownedGloves.includes(g.id);
      const act = prog.gloveId === g.id;
      return `<button class="swatch ${act ? 'active' : ''}" data-glove="${g.id}" style="background:${g.hex};border-color:${g.accent ?? g.hex}" title="${g.name}${has ? '' : ` ($${g.price})`}" aria-label="${g.name}"></button>`;
    }).join('');

    const drawerHtml = this.garageDrawer === 'closed' ? '' : `
      <section class="panel garage-drawer" aria-label="Bike customization">
        <div class="garage-drawer-head">
          <button class="drawer-tab ${this.garageDrawer === 'upgrades' ? 'btn-active' : ''}" data-drawer="upgrades">${t('upgrades', lang)}</button>
          <button class="drawer-tab ${this.garageDrawer === 'style' ? 'btn-active' : ''}" data-drawer="style">${t('paint', lang)}</button>
          <button class="drawer-close" data-drawer="closed" aria-label="Close">✕</button>
        </div>
        <div class="garage-drawer-body">
          ${this.garageDrawer === 'upgrades' ? `
            ${makeStatRow(t('power', lang), stats.power, bike.max.power, 'powerLvl', 'power')}
            ${makeStatRow(t('handling', lang), stats.handling, bike.max.handling, 'handlingLvl', 'handling')}
            ${makeStatRow(t('braking', lang), stats.braking, bike.max.braking, 'brakingLvl', 'braking')}
            ${blasterRow}
          ` : `
            <div class="garage-label">${t('paint', lang)}</div>
            <div class="swatch-grid">${paintSwatches}</div>
            <div class="garage-label">${t('gloves', lang)}</div>
            <div class="swatch-grid">${gloveSwatches}</div>
          `}
        </div>
      </section>
    `;

    return `
      ${this.renderTopBar()}
      <div class="garage-layout">
        ${drawerHtml}
        <section class="panel garage-dock">
          <div class="dock-top">
            <button class="dock-arrow" data-action="prev-bike" aria-label="Previous bike">‹</button>
            <div class="dock-meta">
              <div class="dock-title-row">
                <h1 class="bike-title">${bike.name}</h1>
                <span class="tier-badge">T${bike.tier} · ${bike.styleLabel}</span>
              </div>
              <div class="dock-specs-row">
                <span class="spec-chip">${t('topSpeed', lang)} <span class="mono">${topSpeedText}</span></span>
                <span class="spec-chip">${t('zeroToHundred', lang)} <span class="mono">${z100}s</span></span>
                <span class="dock-perk">${bike.perk}</span>
              </div>
            </div>
            <button class="dock-arrow" data-action="next-bike" aria-label="Next bike">›</button>
          </div>
          <div class="dock-actions">
            ${owned
              ? `<button class="dock-btn ${selected ? 'btn-active' : 'btn-primary'}" data-action="select-bike" data-bike="${bike.id}">${selected ? `✓ ${t('selected', lang)}` : t('select', lang)}</button>`
              : `<button class="dock-btn btn-primary" data-action="buy-bike" data-bike="${bike.id}" ${this.save.cash >= bike.price ? '' : 'disabled'}>${t('buy', lang)} $${bike.price.toLocaleString()}</button>`
            }
            <button class="dock-btn ${this.garageDrawer === 'upgrades' ? 'btn-active' : ''}" data-drawer="upgrades">${t('upgrades', lang)}</button>
            <button class="dock-btn ${this.garageDrawer === 'style' ? 'btn-active' : ''}" data-drawer="style">${t('paint', lang)}</button>
            <button class="btn-primary dock-ride" data-action="quick-ride">${t('rideNow', lang)}</button>
          </div>
          <div class="hint-bar">${t('controlsHint', lang)}</div>
        </section>
      </div>
    `;
  }

  private renderCareer(): string {
    const lang = this.save.settings.lang;
    const chNames = ['', t('highway', lang), t('desert', lang), t('city', lang), t('winter', lang), t('riotOps', lang)];
    const tabs = ([1, 2, 3, 4, 5] as const)
      .map(c => `<button data-chapter="${c}" class="${this.activeChapter === c ? 'btn-active' : ''}">${t('chapter', lang)} ${c}: ${chNames[c]}</button>`)
      .join('');
    const cards = MISSIONS.filter(m => m.chapter === this.activeChapter)
      .map(m => {
        const stars = this.save.missionStars[m.id] ?? 0;
        const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        return `
          <div class="mission-card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="tier-badge">M${String(m.index).padStart(2, '0')} · T${m.recommendedTier}</span>
              <span class="pill-star mono">${starText}</span>
            </div>
            <h3>${m.title}</h3>
            <div class="mission-meta">${formatMissionGoal(m)}</div>
            <div class="mission-meta">${m.mood} · ${m.weather} · ${m.trafficDir === 'twoway' ? '2-Way' : '1-Way'}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px">
              <span class="pill-cash mono" style="font-size:0.82rem">$${m.baseReward.toLocaleString()}</span>
              <button class="btn-primary" style="padding:4px 12px;min-height:30px" data-mission="${m.id}">${t('startMode', lang)}</button>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${this.renderTopBar()}
      <div class="sheet-wrap">
        <div class="sheet">
          <h2>${t('career', lang)} — ${MISSIONS.length} ${lang === 'ne' ? 'मिशनहरू' : 'Missions'}</h2>
          <div class="chapter-tabs">${tabs}</div>
          <div class="mission-grid">${cards}</div>
        </div>
      </div>
    `;
  }

  private renderModes(): string {
    const lang = this.save.settings.lang;
    const cfg = this.draftConfig;
    const chip = (attr: string, val: string, label: string, cur: string) =>
      `<button data-${attr}="${val}" class="${cur === val ? 'btn-active' : ''}">${label}</button>`;

    return `
      ${this.renderTopBar()}
      <div class="sheet-wrap">
        <div class="sheet" style="width:min(680px,95vw)">
          <h2>${t('modes', lang)}</h2>
          <div class="option-group">
            <label>Mode</label>
            <div class="chip-row">
              ${chip('mode', 'endless', t('endless', lang), cfg.mode)}
              ${chip('mode', 'riot', t('riot', lang), cfg.mode)}
              ${chip('mode', 'timetrial', t('timetrial', lang), cfg.mode)}
              ${chip('mode', 'freeride', t('freeride', lang), cfg.mode)}
              ${chip('mode', 'pursuit', t('pursuit', lang), cfg.mode)}
            </div>
            <p class="hint-bar">${t('riotBest', lang)}: ${this.save.bestRiotScore.toLocaleString()}</p>
          </div>
          <div class="option-group">
            <label>Traffic Direction</label>
            <div class="chip-row">
              ${chip('dir', 'oneway', t('oneWay', lang), cfg.trafficDir)}
              ${chip('dir', 'twoway', t('twoWay', lang), cfg.trafficDir)}
            </div>
          </div>
          <div class="option-group">
            <label>Biome</label>
            <div class="chip-row">
              ${chip('biome', 'highway', t('highway', lang), cfg.biome)}
              ${chip('biome', 'desert', t('desert', lang), cfg.biome)}
              ${chip('biome', 'city', t('city', lang), cfg.biome)}
              ${chip('biome', 'winter', t('winter', lang), cfg.biome)}
            </div>
          </div>
          <div class="option-group">
            <label>Time of Day</label>
            <div class="chip-row">
              ${chip('mood', 'morning', t('morning', lang), cfg.mood)}
              ${chip('mood', 'sunset', t('sunset', lang), cfg.mood)}
              ${chip('mood', 'night', t('night', lang), cfg.mood)}
            </div>
          </div>
          <div class="option-group">
            <label>Weather (affects grip!)</label>
            <div class="chip-row">
              ${chip('weather', 'dry', t('dry', lang), cfg.weather)}
              ${chip('weather', 'rain', t('rain', lang), cfg.weather)}
              ${chip('weather', 'snow', t('snow', lang), cfg.weather)}
            </div>
          </div>
          <div class="btn-row">
            <button class="btn-primary btn-ride" data-action="launch-mode">${t('startMode', lang)}</button>
            <button data-nav="garage">${t('garage', lang)}</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderRaceHud(): string {
    const lang = this.save.settings.lang;
    const isTouch = this.isTouchUi();
    const steerMode = this.save.settings.steerMode;
    return `
      <div class="hud-damage" id="hud-damage" aria-hidden="true"></div>
      <div class="hud-reticle" id="hud-reticle" aria-hidden="true">
        <span class="reticle-ring"></span>
        <span class="reticle-dot"></span>
        <span class="reticle-label" id="hud-lock-label"></span>
      </div>
      <div class="hud-top">
        <div class="hud-top-left">
          <div class="hud-box hud-stat"><div class="hud-label">${t('score', lang)}</div><div class="hud-val" id="hud-score">0</div></div>
          <div class="hud-box hud-stat"><div class="hud-label">${t('distance', lang)}</div><div class="hud-val" id="hud-dist">0.00 km</div></div>
          <div class="hud-box hud-stat hud-timer" id="hud-timer-wrap" style="display:none"><div class="hud-label">${t('time', lang)}</div><div class="hud-val tone-amber" id="hud-timer">40.0s</div></div>
          <div class="hud-box hud-mission" id="hud-mission-wrap" style="display:none">
            <div class="hud-label" id="hud-mission-text">Mission</div>
            <div class="mission-bar"><div class="mission-bar-fill" id="hud-mission-fill" style="width:0%"></div></div>
          </div>
        </div>
        <div class="hud-top-right interactive">
          <div class="hud-box hud-cash"><div class="hud-label">${t('cash', lang)}</div><div class="hud-val tone-green" id="hud-cash">$0</div></div>
          <div class="hud-box mono hud-fps" id="hud-fps" style="font-size:0.78rem;padding:8px 10px">60 FPS</div>
          <button class="hud-btn" data-action="cycle-cam" id="hud-cam" title="Camera [C]" aria-label="Camera mode">CAM · COCKPIT</button>
          <button class="hud-btn hud-pause" data-action="pause-race" aria-label="Pause">II</button>
        </div>
      </div>
      <div class="hud-center-callout tone-amber" id="hud-callout"></div>
      <div class="hud-checkpoint-banner interactive" id="hud-checkpoint-banner" data-action="skip-checkpoint" style="display:none">
        <span class="ck-rank" id="hud-checkpoint-text">RANK S · +15s · MEGA POWER!</span>
        <span class="ck-skip">${t('skipHint', lang)}</span>
      </div>
      <div class="hud-banter" id="hud-banter" style="display:none" aria-live="polite">
        <span class="banter-speaker" id="hud-banter-speaker"></span>
        <span class="banter-text" id="hud-banter-text"></span>
      </div>
      ${isTouch ? `
        <div class="touch-layer">
          <div class="steer-ind steer-ind-left" id="steer-left-ind" aria-hidden="true">‹</div>
          <div class="steer-ind steer-ind-right" id="steer-right-ind" aria-hidden="true">›</div>
          ${steerMode === 'buttons' ? `
            <div class="touch-steer-buttons">
              <button class="tbtn tbtn-steer" data-touch="left" aria-label="Steer left">‹</button>
              <button class="tbtn tbtn-steer" data-touch="right" aria-label="Steer right">›</button>
            </div>` : ''}
          <div class="touch-actions">
            <button class="tbtn tbtn-nitro" data-touch="nitro" aria-label="Nitro">N2O</button>
            <button class="tbtn tbtn-jump" data-touch="jump" aria-label="Jump">JMP</button>
            <button class="tbtn tbtn-brk" data-touch="brake" aria-label="Brake">BRK</button>
          </div>
        </div>
      ` : ''}
      <div class="hud-bottom">
        <div class="status-stack">
          <span class="status-pill tone-crimson" id="pill-wrong" style="display:none">▲ ${t('wrongWay', lang)}</span>
          <span class="status-pill tone-amber pill-ped" id="pill-ped" style="display:none">${t('crosswalkAlert', lang)}</span>
          <span class="status-pill tone-amber" id="pill-combo" style="display:none">COMBO ×2</span>
          <span class="status-pill tone-amber" id="pill-wheelie" style="display:none">⤒ ${t('wheelie', lang)}</span>
          <span class="status-pill tone-cyan" id="pill-draft" style="display:none">⟫ ${t('slipstream', lang)}</span>
        </div>
        <div class="vitals-panel">
          <div class="vital-row" id="hud-health-row">
            <span class="vital-label">${t('hull', lang)}</span>
            <div class="vital-track"><div class="vital-fill hull" id="hud-health-fill" style="width:100%"></div></div>
            <span class="vital-val mono" id="hud-health-val">100</span>
          </div>
          <div class="vital-row" id="hud-shield-row">
            <span class="vital-label">${t('shield', lang)}</span>
            <div class="vital-track"><div class="vital-fill shield" id="hud-shield-fill" style="width:0%"></div></div>
            <span class="vital-val mono" id="hud-shield-val">0</span>
          </div>
          <div class="vital-row" id="hud-nitro-row">
            <span class="vital-label">${t('nitro', lang)}</span>
            <div class="vital-track"><div class="vital-fill nitro" id="hud-nitro-fill" style="width:45%"></div></div>
            <span class="vital-val mono" id="hud-nitro-val">45</span>
          </div>
          <div class="vital-row">
            <span class="vital-label">${t('blaster', lang)}</span>
            <div class="vital-track"><div class="vital-fill blaster" id="hud-blaster-fill" style="width:100%"></div></div>
            <span class="vital-val mono" id="hud-blaster-val">100</span>
          </div>
          <div class="action-counts">
            <span class="action-chip coin">◎ <b id="hud-coins">0</b></span>
            <span class="action-chip drone">✦ <b id="hud-drones">0</b></span>
            <span class="action-chip air" id="hud-air" style="display:none">${t('air', lang)} 0.0s</span>
          </div>
        </div>
        <div class="speed-cluster">
          <div class="speed-big" id="hud-speed">0</div>
          <div class="speed-sub mono" id="hud-unit-gear">KM/H · GEAR 1</div>
          <div class="speed-sub speed-hint">${t('blaster', lang)} [F] · ${t('nitro', lang)} [X] · ${t('camera', lang)} [C] · Restart [R]</div>
        </div>
      </div>
      ${this.paused ? `
        <div class="modal-backdrop">
          <div class="modal">
            <h2>${t('paused', lang)}</h2>
            ${isTouch ? '' : `<p class="hint-bar">${t('controlsHint', lang)}</p>`}
            <div class="btn-row">
              <button class="btn-primary" data-action="pause-race">${t('resume', lang)}</button>
              <button data-action="restart-race">${t('restart', lang)}</button>
              <button data-action="open-settings">${t('settings', lang)}</button>
              <button data-action="go-garage">${t('backToGarage', lang)}</button>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  }

  private renderResults(): string {
    const tel = this.lastTelemetry;
    if (!tel) return this.renderGarage();
    const lang = this.save.settings.lang;
    const titleKey = tel.reason === 'completed' ? 'runComplete' : tel.reason === 'timeup' ? 'timeUp' : tel.reason === 'rival_won' ? 'rivalWon' : tel.reason === 'wrecked' ? 'wrecked' : tel.reason === 'pedestrian' ? 'pedestrian' : 'crashed';
    const nextMission = tel.config.mode === 'career' && tel.config.missionId
      ? MISSIONS[MISSIONS.findIndex(m => m.id === tel.config.missionId) + 1]
      : undefined;

    return `
      <div class="modal-backdrop">
        <div class="modal">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2 style="margin:0">${t(titleKey, lang)} ${tel.newBest ? '<span class="pill pill-star">NEW PB!</span>' : ''}</h2>
            ${tel.starsEarned > 0 ? `<span class="pill-star mono" style="font-size:1.3rem">${'★'.repeat(tel.starsEarned)}${'☆'.repeat(3 - tel.starsEarned)}</span>` : ''}
          </div>
          <div class="spark-wrap">${buildSpeedSparklineSvg(tel.speedSamples)}</div>
          <table class="breakdown-table">
            <tr><td>Distance (${(tel.distanceM / 1000).toFixed(2)} km)</td><td>+$${tel.cashDistance}</td></tr>
            <tr><td>Close Overtakes (${tel.closeOvertakes}, Max Combo ×${tel.maxCombo})</td><td>+$${tel.cashOvertakes}</td></tr>
            <tr><td>Wrong-Way (${tel.wrongWaySec}s)</td><td>+$${tel.cashWrongWay}</td></tr>
            <tr><td>Wheelie (${tel.wheelieSec}s) · Draft Snaps (${tel.draftSnaps})</td><td>+$${tel.cashWheelie}</td></tr>
            ${tel.cashAction > 0 || tel.coinsCollected > 0 || tel.dronesDestroyed > 0 || tel.airTimeSec > 0 ? `<tr><td>${t('actionBreakdown', lang)} · ${t('coins', lang)} (${tel.coinsCollected}) · ${t('drones', lang)} (${tel.dronesDestroyed}) · ${t('air', lang)} (${tel.airTimeSec}s)${tel.nearMissPedestrians ? ` · Near-miss peds (${tel.nearMissPedestrians})` : ''}</td><td>+$${tel.cashAction}</td></tr>` : ''}
            ${tel.cashMission > 0 ? `<tr><td>Mission Reward</td><td>+$${tel.cashMission}</td></tr>` : ''}
            <tr style="font-weight:700;color:var(--color-success)"><td>Total Earned</td><td>+$${tel.cashTotal}</td></tr>
          </table>
          <div class="btn-row">
            <button class="btn-primary" data-action="restart-race">${t('rideAgain', lang)}</button>
            ${tel.reason === 'completed' && nextMission ? `<button data-mission="${nextMission.id}">${t('nextMission', lang)}</button>` : ''}
            <button data-action="go-garage">${t('backToGarage', lang)}</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderSettingsModal(): string {
    const s = this.save.settings;
    const lang = s.lang;
    return `
      <div class="modal-backdrop">
        <div class="modal">
          <h2>${t('settings', lang)}</h2>
          <div class="setting-row"><span>Graphics Preset</span>
            <select id="set-quality">
              <option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low (iGPU 60 FPS)</option>
              <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option>
            </select>
          </div>
          <div class="setting-row"><span>${t('camera', lang)}</span>
            <select id="set-camera">
              <option value="first" ${s.cameraMode === 'first' ? 'selected' : ''}>${t('camFirst', lang)}</option>
              <option value="third" ${s.cameraMode === 'third' ? 'selected' : ''}>${t('camThird', lang)}</option>
              <option value="cinematic" ${s.cameraMode === 'cinematic' ? 'selected' : ''}>${t('camCine', lang)}</option>
            </select>
          </div>
          <div class="setting-row"><span>Resolution Scale (${Math.round(s.resScale * 100)}%)</span><input id="set-res" type="range" min="0.5" max="1" step="0.05" value="${s.resScale}" /></div>
          <div class="setting-row"><span>Live Rear-View Mirror</span><input id="set-mirror" type="checkbox" ${s.liveMirror ? 'checked' : ''} /></div>
          <div class="setting-row"><span>Adaptive FPS Guard</span><input id="set-adapt" type="checkbox" ${s.adaptiveDpr ? 'checked' : ''} /></div>
          <div class="setting-row"><span>${t('viewFromAbove', lang)} (${Math.round((s.cameraElevation ?? 0.6) * 100)}%)</span><input id="set-elev" type="range" min="0" max="1" step="0.05" value="${s.cameraElevation ?? 0.6}" /></div>
          <div class="setting-row"><span>Camera Lean Comfort (${Math.round(s.cameraLeanPercent * 100)}%)</span><input id="set-lean" type="range" min="0" max="1" step="0.05" value="${s.cameraLeanPercent}" /></div>
          <div class="setting-row"><span>Base FOV (${s.fov}°)</span><input id="set-fov" type="range" min="60" max="95" step="1" value="${s.fov}" /></div>
          <div class="setting-row"><span>Screen Shake (${Math.round(s.screenShakePercent * 100)}%)</span><input id="set-shake" type="range" min="0" max="1" step="0.05" value="${s.screenShakePercent}" /></div>
          <div class="setting-row"><span>Speed Unit</span>
            <select id="set-unit">
              <option value="kmh" ${s.speedUnit === 'kmh' ? 'selected' : ''}>KM/H</option>
              <option value="mph" ${s.speedUnit === 'mph' ? 'selected' : ''}>MPH</option>
            </select>
          </div>
          <div class="setting-row"><span>High-Contrast Mode</span><input id="set-hc" type="checkbox" ${s.highContrast ? 'checked' : ''} /></div>
          <div class="setting-row"><span>Master Volume (${Math.round(s.masterVolume * 100)}%)</span><input id="set-vol" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" /></div>
          <div class="setting-row"><span>Engine Volume (${Math.round(s.engineVolume * 100)}%)</span><input id="set-eng" type="range" min="0" max="1" step="0.05" value="${s.engineVolume}" /></div>
          <div class="setting-row"><span>${t('musicVolume', lang)} (${Math.round(s.musicVolume * 100)}%)</span><input id="set-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" /></div>
          <div class="setting-row"><span>${t('sfxVolume', lang)} (${Math.round(s.sfxVolume * 100)}%)</span><input id="set-sfx-vol" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" /></div>
          <div class="setting-row"><span>${t('voiceEnabled', lang)}</span><input id="set-voice-en" type="checkbox" ${s.voiceEnabled !== false ? 'checked' : ''} /></div>
          <div class="setting-row"><span>${t('voiceVolume', lang)} (${Math.round((s.voiceVolume ?? 0.9) * 100)}%)</span><input id="set-voice-vol" type="range" min="0" max="1" step="0.05" value="${s.voiceVolume ?? 0.9}" /></div>
          <div class="setting-row"><span>${t('voiceLang', lang)}</span>
            <select id="set-voice-lang">
              <option value="en" ${(s.voiceLang ?? 'en') === 'en' ? 'selected' : ''}>English</option>
              <option value="ne" ${s.voiceLang === 'ne' ? 'selected' : ''}>नेपाली (Nepali)</option>
              <option value="hi" ${s.voiceLang === 'hi' ? 'selected' : ''}>हिन्दी (Hindi)</option>
            </select>
          </div>
          <div class="setting-row"><span>${t('riderVoice', lang)}</span>
            <select id="set-voice">
              <option value="female" ${s.riderVoice !== 'male' ? 'selected' : ''}>${t('voiceFemale', lang)}</option>
              <option value="male" ${s.riderVoice === 'male' ? 'selected' : ''}>${t('voiceMale', lang)}</option>
            </select>
          </div>
          <div class="setting-row"><span>Show FPS Counter</span><input id="set-fps" type="checkbox" ${s.showFps ? 'checked' : ''} /></div>
          <div class="setting-row"><span>Language</span>
            <select id="set-lang">
              <option value="en" ${s.lang === 'en' ? 'selected' : ''}>English</option>
              <option value="ne" ${s.lang === 'ne' ? 'selected' : ''}>नेपाली (Nepali)</option>
            </select>
          </div>
          <div class="setting-row"><span>${t('steering', lang)}</span>
            <select id="set-steer-mode">
              <option value="touch" ${s.steerMode === 'touch' ? 'selected' : ''}>${t('steerTouch', lang)}</option>
              <option value="buttons" ${s.steerMode === 'buttons' ? 'selected' : ''}>${t('steerButtons', lang)}</option>
              <option value="tilt" ${s.steerMode === 'tilt' ? 'selected' : ''}>${t('steerTilt', lang)}</option>
            </select>
          </div>
          ${s.steerMode === 'tilt' ? `<div class="setting-row"><span>${t('tiltSensitivity', lang)} (${Math.round(s.tiltSensitivity * 100)}%)</span><input id="set-tilt-sens" type="range" min="0.3" max="2.5" step="0.05" value="${s.tiltSensitivity}" /></div>` : ''}
          <div class="btn-row">
            <button data-action="export-save">${t('exportSave', lang)}</button>
            <button data-action="import-save">${t('importSave', lang)}</button>
            <button class="btn-danger" data-action="reset-save">${t('resetSave', lang)}</button>
            <button class="btn-primary" style="margin-left:auto" data-action="close-settings">Done</button>
          </div>
        </div>
      </div>
    `;
  }

  public render(): void {
    const isTouch = this.isTouchUi();
    this.touchUi = isTouch;
    this.root.classList.toggle('touch-ui', isTouch);
    this.root.classList.toggle('steer-buttons', isTouch && this.save.settings.steerMode === 'buttons');
    this.root.classList.toggle('steer-tilt', isTouch && this.save.settings.steerMode === 'tilt');
    if (this.root.querySelector('[data-touch]')) this.releaseTouchControls();
    let html = '';
    if (this.screen === 'garage') html = this.renderGarage();
    else if (this.screen === 'career') html = this.renderCareer();
    else if (this.screen === 'modes') html = this.renderModes();
    else if (this.screen === 'race') html = this.renderRaceHud();
    else if (this.screen === 'results') html = this.renderResults();
    if (this.settingsOpen) html += this.renderSettingsModal();

    this.root.innerHTML = html;

    if (this.screen === 'race') {
      this.hudEls = {
        speed: this.root.querySelector('#hud-speed'),
        unitGear: this.root.querySelector('#hud-unit-gear'),
        score: this.root.querySelector('#hud-score'),
        cash: this.root.querySelector('#hud-cash'),
        dist: this.root.querySelector('#hud-dist'),
        timerWrap: this.root.querySelector('#hud-timer-wrap'),
        timer: this.root.querySelector('#hud-timer'),
        missionWrap: this.root.querySelector('#hud-mission-wrap'),
        missionText: this.root.querySelector('#hud-mission-text'),
        missionFill: this.root.querySelector('#hud-mission-fill'),
        fps: this.root.querySelector('#hud-fps'),
        callout: this.root.querySelector('#hud-callout'),
        banter: this.root.querySelector('#hud-banter'),
        banterSpeaker: this.root.querySelector('#hud-banter-speaker'),
        banterText: this.root.querySelector('#hud-banter-text'),
        pillWrong: this.root.querySelector('#pill-wrong'),
        pillCombo: this.root.querySelector('#pill-combo'),
        pillWheelie: this.root.querySelector('#pill-wheelie'),
        pillDraft: this.root.querySelector('#pill-draft'),
        pillPed: this.root.querySelector('#pill-ped'),
        camBtn: this.root.querySelector('#hud-cam'),
        steerLeft: this.root.querySelector('#steer-left-ind'),
        steerRight: this.root.querySelector('#steer-right-ind'),
        healthRow: this.root.querySelector('#hud-health-row'),
        healthFill: this.root.querySelector('#hud-health-fill'),
        healthVal: this.root.querySelector('#hud-health-val'),
        shieldRow: this.root.querySelector('#hud-shield-row'),
        shieldFill: this.root.querySelector('#hud-shield-fill'),
        shieldVal: this.root.querySelector('#hud-shield-val'),
        nitroRow: this.root.querySelector('#hud-nitro-row'),
        nitroFill: this.root.querySelector('#hud-nitro-fill'),
        nitroVal: this.root.querySelector('#hud-nitro-val'),
        blasterFill: this.root.querySelector('#hud-blaster-fill'),
        blasterVal: this.root.querySelector('#hud-blaster-val'),
        coins: this.root.querySelector('#hud-coins'),
        drones: this.root.querySelector('#hud-drones'),
        air: this.root.querySelector('#hud-air'),
        reticle: this.root.querySelector('#hud-reticle'),
        lockLabel: this.root.querySelector('#hud-lock-label'),
        damage: this.root.querySelector('#hud-damage'),
        checkpointBanner: this.root.querySelector('#hud-checkpoint-banner'),
        checkpointText: this.root.querySelector('#hud-checkpoint-text')
      };
    }

    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav as AppScreen;
        this.screen = nav;
        if (nav !== 'garage') this.garageDrawer = 'closed';
        if (nav === 'garage') this.actions.onEnterGarage();
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.drawer as 'closed' | 'upgrades' | 'style';
        this.garageDrawer = target === 'closed' || this.garageDrawer === target ? 'closed' : target;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeChapter = Number(btn.dataset.chapter) as 1 | 2 | 3 | 4 | 5;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = getMissionById(btn.dataset.mission);
        if (!m) return;
        const cfg: RaceConfig = { mode: 'career', missionId: m.id, biome: m.biome, mood: m.mood, weather: m.weather, trafficDir: m.trafficDir };
        this.save.lastRaceConfig = cfg;
        this.actions.onSaveChanged(this.save);
        this.screen = 'race';
        this.actions.onStartRace(cfg);
        this.render();
      });
    });

    for (const [attr, field] of [['mode', 'mode'], ['dir', 'trafficDir'], ['biome', 'biome'], ['mood', 'mood'], ['weather', 'weather']] as const) {
      this.root.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach(btn => {
        btn.addEventListener('click', () => {
          (this.draftConfig as unknown as Record<string, string>)[field] = btn.dataset[attr]!;
          this.render();
        });
      });
    }

    this.root.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(btn => {
      btn.addEventListener('click', () => {
        const bike = getBikeById(btn.dataset.bike!);
        const stat = btn.dataset.upgrade as 'power' | 'handling' | 'braking';
        const key = `${stat}Lvl` as 'powerLvl' | 'handlingLvl' | 'brakingLvl';
        const prog = this.ensureBikeProgress(bike.id);
        const cost = getUpgradeCost(bike, prog[key]);
        if (prog[key] < 5 && this.save.cash >= cost) {
          this.save.cash -= cost;
          prog[key]++;
          this.actions.onSaveChanged(this.save);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-upgrade-blaster]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lvl = Math.max(0, Math.min(BLASTER_MAX_LEVEL, Math.floor(this.save.blasterLevel ?? 0)));
        const cost = getBlasterUpgradeCost(lvl);
        if (cost === null || this.save.cash < cost) return;
        this.save.cash -= cost;
        this.save.blasterLevel = lvl + 1;
        this.actions.onSaveChanged(this.save);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach(btn => {
      btn.addEventListener('click', () => {
        const paint = PAINTS.find(p => p.id === btn.dataset.paint);
        if (!paint) return;
        if (!this.save.ownedPaints.includes(paint.id)) {
          if (this.save.cash < paint.price) return;
          this.save.cash -= paint.price;
          this.save.ownedPaints.push(paint.id);
        }
        const bike = BIKES[this.garageBrowseIdx];
        this.ensureBikeProgress(bike.id).paintId = paint.id;
        this.actions.onSaveChanged(this.save);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-glove]').forEach(btn => {
      btn.addEventListener('click', () => {
        const glove = GLOVES.find(g => g.id === btn.dataset.glove);
        if (!glove) return;
        if (!this.save.ownedGloves.includes(glove.id)) {
          if (this.save.cash < glove.price) return;
          this.save.cash -= glove.price;
          this.save.ownedGloves.push(glove.id);
        }
        const bike = BIKES[this.garageBrowseIdx];
        this.ensureBikeProgress(bike.id).gloveId = glove.id;
        this.actions.onSaveChanged(this.save);
        this.render();
      });
    });

    // Touch buttons: capture each pointer so sliding a thumb never releases the
    // control prematurely or leaves it stuck (the old pointerleave jitter bug).
    this.root.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach(btn => {
      const ctrl = btn.dataset.touch as 'throttle' | 'brake' | 'left' | 'right' | 'wheelie' | 'horn' | 'fire' | 'nitro' | 'jump';
      const activePointers = new Set<number>();
      const release = (e: PointerEvent) => {
        if (!activePointers.delete(e.pointerId)) return;
        if (activePointers.size === 0) {
          btn.classList.remove('is-pressed');
          this.actions.onTouch(ctrl, false);
        }
      };
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        if (activePointers.size === 0) {
          btn.classList.add('is-pressed');
          this.actions.onTouch(ctrl, true);
        }
        activePointers.add(e.pointerId);
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture is best-effort
        }
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.action;
        if (act === 'prev-bike') {
          this.garageBrowseIdx = (this.garageBrowseIdx - 1 + BIKES.length) % BIKES.length;
          const b = BIKES[this.garageBrowseIdx];
          if (this.save.ownedBikes.includes(b.id)) { this.save.selectedBikeId = b.id; this.actions.onSaveChanged(this.save); }
          this.render();
        } else if (act === 'next-bike') {
          this.garageBrowseIdx = (this.garageBrowseIdx + 1) % BIKES.length;
          const b = BIKES[this.garageBrowseIdx];
          if (this.save.ownedBikes.includes(b.id)) { this.save.selectedBikeId = b.id; this.actions.onSaveChanged(this.save); }
          this.render();
        } else if (act === 'select-bike') {
          this.save.selectedBikeId = btn.dataset.bike!;
          this.actions.onSaveChanged(this.save);
          this.render();
        } else if (act === 'buy-bike') {
          const b = getBikeById(btn.dataset.bike!);
          if (this.save.cash >= b.price && !this.save.ownedBikes.includes(b.id)) {
            this.save.cash -= b.price;
            this.save.ownedBikes.push(b.id);
            this.save.selectedBikeId = b.id;
            this.ensureBikeProgress(b.id);
            this.actions.onSaveChanged(this.save);
            this.render();
          }
        } else if (act === 'quick-ride' || act === 'launch-mode') {
          const cfg = act === 'launch-mode' ? { ...this.draftConfig } : { ...this.save.lastRaceConfig };
          this.save.lastRaceConfig = cfg;
          this.actions.onSaveChanged(this.save);
          this.screen = 'race';
          this.actions.onStartRace(cfg);
          this.render();
        } else if (act === 'pause-race') {
          this.actions.onTogglePause();
        } else if (act === 'cycle-cam') {
          this.actions.onCycleCamera();
        } else if (act === 'restart-race') {
          this.screen = 'race';
          this.paused = false;
          this.actions.onRestartRace();
          this.render();
        } else if (act === 'go-garage') {
          this.screen = 'garage';
          this.paused = false;
          this.actions.onEnterGarage();
          this.render();
        } else if (act === 'toggle-lang') {
          this.save.settings.lang = this.save.settings.lang === 'en' ? 'ne' : 'en';
          applyDocumentLang(this.save.settings.lang);
          this.actions.onSaveChanged(this.save);
          this.render();
        } else if (act === 'toggle-mute') {
          this.save.settings.muted = !this.save.settings.muted;
          this.actions.onSettingsChanged();
          this.actions.onSaveChanged(this.save);
          this.render();
        } else if (act === 'open-settings') {
          this.settingsOpen = true;
          this.render();
        } else if (act === 'close-settings') {
          this.settingsOpen = false;
          this.render();
        } else if (act === 'skip-checkpoint') {
          this.actions.onSkipCheckpoint?.();
        } else if (act === 'export-save') {
          const blob = new Blob([exportSaveJson(this.save)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'velorider3d-save.json';
          a.click();
          URL.revokeObjectURL(a.href);
        } else if (act === 'import-save') {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'application/json';
          inp.onchange = async () => {
            const file = inp.files?.[0];
            if (!file) return;
            try {
              const next = importSaveJson(await file.text());
              this.save = next;
              this.actions.onSaveChanged(this.save);
              this.actions.onSettingsChanged();
              this.render();
            } catch {
              alert('Invalid save JSON file.');
            }
          };
          inp.click();
        } else if (act === 'reset-save') {
          if (confirm('Reset all bikes, cash, missions and settings?')) {
            this.save = createDefaultSave();
            this.garageBrowseIdx = 0;
            this.actions.onSaveChanged(this.save);
            this.actions.onSettingsChanged();
            this.render();
          }
        }
      });
    });

    // Bind Settings controls
    if (this.settingsOpen) {
      const bindSel = (id: string, fn: (v: string) => void) => {
        const el = this.root.querySelector<HTMLSelectElement>(id);
        el?.addEventListener('change', () => { fn(el.value); this.actions.onSaveChanged(this.save); this.actions.onSettingsChanged(); this.render(); });
      };
      const bindRng = (id: string, fn: (v: number) => void) => {
        const el = this.root.querySelector<HTMLInputElement>(id);
        el?.addEventListener('input', () => { fn(Number(el.value)); this.actions.onSaveChanged(this.save); this.actions.onSettingsChanged(); });
      };
      const bindChk = (id: string, fn: (v: boolean) => void) => {
        const el = this.root.querySelector<HTMLInputElement>(id);
        el?.addEventListener('change', () => { fn(el.checked); this.actions.onSaveChanged(this.save); this.actions.onSettingsChanged(); this.render(); });
      };

      bindSel('#set-quality', v => {
        const q = v as QualityTier;
        this.save.settings.quality = q;
        this.save.settings.resScale = QUALITY_PRESETS[q].resScale;
        this.save.settings.liveMirror = QUALITY_PRESETS[q].liveMirror;
      });
      bindSel('#set-camera', v => { this.save.settings.cameraMode = v as CameraMode; });
      bindSel('#set-steer-mode', v => {
        this.save.settings.steerMode = v as 'touch' | 'buttons' | 'tilt';
        if (v === 'tilt' && typeof DeviceOrientationEvent !== 'undefined') {
          const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
          if (typeof req === 'function') {
            req.call(DeviceOrientationEvent).catch(() => {});
          }
        }
      });
      bindRng('#set-tilt-sens', v => { this.save.settings.tiltSensitivity = v; });
      this.root.querySelector<HTMLInputElement>('#set-tilt-sens')?.addEventListener('change', () => this.render());
      bindRng('#set-res', v => { this.save.settings.resScale = v; });
      bindChk('#set-mirror', v => { this.save.settings.liveMirror = v; });
      bindChk('#set-adapt', v => { this.save.settings.adaptiveDpr = v; });
      bindRng('#set-lean', v => { this.save.settings.cameraLeanPercent = v; });
      bindRng('#set-elev', v => { this.save.settings.cameraElevation = v; });
      this.root.querySelector<HTMLInputElement>('#set-elev')?.addEventListener('change', () => this.render());
      bindRng('#set-fov', v => { this.save.settings.fov = v; });
      bindRng('#set-shake', v => { this.save.settings.screenShakePercent = v; });
      bindSel('#set-unit', v => { this.save.settings.speedUnit = v as 'kmh' | 'mph'; });
      bindChk('#set-hc', v => {
        this.save.settings.highContrast = v;
        document.documentElement.dataset.contrast = v ? 'high' : 'default';
      });
      bindRng('#set-vol', v => { this.save.settings.masterVolume = v; });
      bindRng('#set-eng', v => { this.save.settings.engineVolume = v; });
      bindRng('#set-music', v => { this.save.settings.musicVolume = v; });
      this.root.querySelector<HTMLInputElement>('#set-music')?.addEventListener('change', () => this.render());
      bindRng('#set-sfx-vol', v => { this.save.settings.sfxVolume = v; });
      this.root.querySelector<HTMLInputElement>('#set-sfx-vol')?.addEventListener('change', () => this.render());
      bindChk('#set-voice-en', v => { this.save.settings.voiceEnabled = v; });
      bindRng('#set-voice-vol', v => { this.save.settings.voiceVolume = v; });
      this.root.querySelector<HTMLInputElement>('#set-voice-vol')?.addEventListener('change', () => this.render());
      bindSel('#set-voice-lang', v => { this.save.settings.voiceLang = (v === 'ne' || v === 'hi' ? v : 'en'); });
      bindSel('#set-voice', v => { this.save.settings.riderVoice = v === 'male' ? 'male' : 'female'; });
      bindChk('#set-fps', v => { this.save.settings.showFps = v; });
      bindSel('#set-lang', v => {
        this.save.settings.lang = v as 'en' | 'ne';
        applyDocumentLang(this.save.settings.lang);
      });
    }
  }
}
