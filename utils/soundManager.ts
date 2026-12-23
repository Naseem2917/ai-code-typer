/**
 * Sound & Hand-Guide Preferences Manager
 *
 * Manages:
 *  - Physically-modeled typing sounds (press + optional release)
 *  - Throttling & AudioContext unlock (autoplay safe)
 *  - Live profile audition / preview helper
 *  - Hand guide & animation preference persistence in localStorage
 */

import { AudioGenerator, SoundProfile, KeyWeight } from './audioGenerator';

export interface AppSettings {
  sound: {
    typingSoundEnabled: boolean;
    keyReleaseSoundEnabled: boolean;
    errorSoundEnabled: boolean;
    successSoundEnabled: boolean;
    volume: number;
    keyboardStyle: SoundProfile;
  };
  visuals: {
    showHandGuide: boolean;
    handAnimationEnabled: boolean;
    autoDisableHandGuideAt: number;
  };
  mobile: {
    disableHandGuideOnMobile: boolean;
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  sound: {
    typingSoundEnabled: true,
    keyReleaseSoundEnabled: true,
    errorSoundEnabled: true,
    successSoundEnabled: true,
    volume: 0.55,
    keyboardStyle: 'tactile',
  },
  visuals: {
    showHandGuide: true,
    handAnimationEnabled: true,
    autoDisableHandGuideAt: 101, // Do not unexpectedly hide guide while user wants it
  },
  mobile: {
    disableHandGuideOnMobile: true,
  },
};

function getKeyWeight(key?: string): KeyWeight {
  if (key === ' ') return 'space';
  if (key === 'Enter' || key === '\n') return 'enter';
  if (key === 'Backspace') return 'backspace';
  return 'normal';
}

class SoundManager {
  private audio: AudioGenerator;
  private settings: AppSettings;
  private lastTypingSoundTime = 0;
  private lastReleaseSoundTime = 0;
  private readonly TYPING_THROTTLE_MS = 24;

  constructor() {
    this.audio = new AudioGenerator();
    this.settings = this.loadSettings();
    this.setupAudioUnlock();
  }

  private setupAudioUnlock(): void {
    const unlock = () => {
      this.audio.unlock();
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('pointerdown', unlock);
    };
    document.addEventListener('click', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
    document.addEventListener('pointerdown', unlock, { once: true });
  }

  private loadSettings(): AppSettings {
    try {
      const saved = localStorage.getItem('appSettings');
      if (!saved) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(saved);
      return {
        sound: { ...DEFAULT_SETTINGS.sound, ...(parsed?.sound || {}) },
        visuals: { ...DEFAULT_SETTINGS.visuals, ...(parsed?.visuals || {}) },
        mobile: { ...DEFAULT_SETTINGS.mobile, ...(parsed?.mobile || {}) },
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  updateSettings(updates: {
    sound?: Partial<AppSettings['sound']>;
    visuals?: Partial<AppSettings['visuals']>;
    mobile?: Partial<AppSettings['mobile']>;
  }): void {
    this.settings = {
      sound: { ...this.settings.sound, ...(updates.sound || {}) },
      visuals: { ...this.settings.visuals, ...(updates.visuals || {}) },
      mobile: { ...this.settings.mobile, ...(updates.mobile || {}) },
    };
    localStorage.setItem('appSettings', JSON.stringify(this.settings));
  }

  private triggerProfile(profile: SoundProfile, volume: number, weight: KeyWeight): void {
    switch (profile) {
      case 'clicky':
        this.audio.playClicky(volume, weight);
        break;
      case 'thock':
        this.audio.playThock(volume, weight);
        break;
      case 'tactile':
      default:
        this.audio.playTactile(volume, weight);
        break;
    }
  }

  playTyping(key?: string): void {
    if (!this.settings.sound.typingSoundEnabled) return;
    const now = Date.now();
    if (now - this.lastTypingSoundTime < this.TYPING_THROTTLE_MS) return;
    this.lastTypingSoundTime = now;

    this.triggerProfile(
      this.settings.sound.keyboardStyle,
      this.settings.sound.volume,
      getKeyWeight(key)
    );
  }

  playKeyRelease(key?: string): void {
    if (!this.settings.sound.typingSoundEnabled || !this.settings.sound.keyReleaseSoundEnabled) {
      return;
    }
    const now = Date.now();
    if (now - this.lastReleaseSoundTime < this.TYPING_THROTTLE_MS) return;
    this.lastReleaseSoundTime = now;

    this.audio.playRelease(
      this.settings.sound.keyboardStyle,
      this.settings.sound.volume,
      getKeyWeight(key)
    );
  }

  /**
   * Audition a specific sound profile with a realistic 3-tap cadence (key, key, space)
   */
  previewProfile(profile: SoundProfile): void {
    this.audio.unlock();
    const vol = Math.max(0.25, this.settings.sound.volume);
    this.triggerProfile(profile, vol, 'normal');
    window.setTimeout(() => {
      if (this.settings.sound.keyReleaseSoundEnabled) {
        this.audio.playRelease(profile, vol, 'normal');
      }
    }, 65);
    window.setTimeout(() => this.triggerProfile(profile, vol, 'normal'), 135);
    window.setTimeout(() => this.triggerProfile(profile, vol, 'space'), 270);
  }

  playError(): void {
    if (!this.settings.sound.errorSoundEnabled) return;
    this.audio.playError(this.settings.sound.volume);
  }

  playStar(num: number): void {
    if (!this.settings.sound.successSoundEnabled) return;
    this.audio.playStar(num, this.settings.sound.volume);
  }

  getSettings(): AppSettings {
    return this.settings;
  }

  shouldShowHandGuide(currentAccuracy?: number): boolean {
    const { showHandGuide, autoDisableHandGuideAt } = this.settings.visuals;
    if (!showHandGuide) return false;
    if (currentAccuracy && currentAccuracy >= autoDisableHandGuideAt) return false;
    if (this.settings.mobile.disableHandGuideOnMobile && window.innerWidth < 768) return false;
    return true;
  }
}

export const soundManager = new SoundManager();
export type { SoundProfile };
