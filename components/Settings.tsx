import React, { useContext, useState } from 'react';
import {
  Volume2,
  Keyboard as KeyboardIcon,
  AlertCircle,
  CheckCircle2,
  Hand,
  Play,
  ArrowUpFromLine,
} from 'lucide-react';
import { soundManager, SoundProfile } from '../utils/soundManager';
import { AppContext } from '../context/AppContext';

const SOUND_PROFILES: { id: SoundProfile; label: string; desc: string }[] = [
  { id: 'tactile', label: 'Tactile', desc: 'Balanced soft bump' },
  { id: 'thock', label: 'Thock', desc: 'Deep warm keycap' },
  { id: 'clicky', label: 'Typewriter', desc: 'Crisp leaf click' },
];

export const Settings: React.FC = () => {
  const appContext = useContext(AppContext) as any;
  const [settings, setSettings] = useState(soundManager.getSettings());

  const updateSound = (updates: Partial<typeof settings.sound>) => {
    soundManager.updateSettings({ sound: updates });
    setSettings(soundManager.getSettings());
  };

  const anySoundEnabled =
    settings.sound.typingSoundEnabled ||
    settings.sound.errorSoundEnabled ||
    settings.sound.successSoundEnabled;

  const allSoundEnabled =
    settings.sound.typingSoundEnabled &&
    settings.sound.errorSoundEnabled &&
    settings.sound.successSoundEnabled;

  const toggleAllSounds = () => {
    const next = !allSoundEnabled;
    updateSound({
      typingSoundEnabled: next,
      errorSoundEnabled: next,
      successSoundEnabled: next,
    });
  };

  const SwitchButton: React.FC<{
    checked: boolean;
    onToggle: () => void;
    label: string;
  }> = ({ checked, onToggle, label }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative w-10 h-6 rounded-full shrink-0 btn-press cursor-pointer border ${
        checked
          ? 'bg-[var(--accent)] border-[var(--accent)]'
          : 'bg-[var(--bg-subtle)] border-[var(--border-strong)]'
      }`}
    >
      <span
        className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );

  const ToggleRow: React.FC<{
    checked: boolean;
    onToggle: () => void;
    label: string;
    icon: React.ReactNode;
  }> = ({ checked, onToggle, label, icon }) => (
    <div className="flex items-center justify-between py-2.5 gap-3">
      <div className="flex items-center gap-2.5 text-[var(--text-primary)] text-[13.5px] font-medium">
        <span className="text-[var(--text-muted)]">{icon}</span>
        <span>{label}</span>
      </div>
      <SwitchButton checked={checked} onToggle={onToggle} label={label} />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Hand Guide & Visuals Section */}
      {appContext && (
        <section className="p-4 rounded-card bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
          <div className="flex items-center gap-2 pb-2.5 mb-1 border-b border-[var(--border-hairline)]">
            <Hand className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.75} />
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Keyboard & hand guide
            </h3>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            <ToggleRow
              checked={!!appContext.showKeyboard}
              onToggle={() => appContext.toggleKeyboard?.()}
              label="Show virtual keyboard"
              icon={<KeyboardIcon className="w-4 h-4" strokeWidth={1.75} />}
            />
            <ToggleRow
              checked={!!appContext.showHandGuide}
              onToggle={() => appContext.toggleHandGuide?.()}
              label="Show finger zone colors"
              icon={<Hand className="w-4 h-4" strokeWidth={1.75} />}
            />
          </div>
        </section>
      )}

      {/* Sound Effects Section */}
      <section className="p-4 rounded-card bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
        <div className="flex items-center justify-between pb-2.5 mb-1 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.75} />
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Sound effects
            </h3>
          </div>
          <SwitchButton
            checked={anySoundEnabled}
            onToggle={toggleAllSounds}
            label="Toggle all sound effects"
          />
        </div>

        {/* Auditionable Switch Profiles */}
        <div className="py-3 border-b border-[var(--border-hairline)] space-y-2">
          <span className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
            Switch sound profile
          </span>
          <div className="grid grid-cols-3 gap-2">
            {SOUND_PROFILES.map((profile) => {
              const active = settings.sound.keyboardStyle === profile.id;
              return (
                <div
                  key={profile.id}
                  className={`flex flex-col justify-between p-2.5 rounded-control border ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      updateSound({ keyboardStyle: profile.id });
                      soundManager.previewProfile(profile.id);
                    }}
                    className="text-left cursor-pointer"
                  >
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      {profile.label}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] leading-tight mt-0.5">
                      {profile.desc}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => soundManager.previewProfile(profile.id)}
                    aria-label={`Test ${profile.label} sound`}
                    className="mt-2 inline-flex items-center justify-center gap-1 h-6 px-2 rounded-[5px] bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] btn-press cursor-pointer"
                  >
                    <Play className="w-2.5 h-2.5" strokeWidth={2.2} />
                    Test
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          <ToggleRow
            checked={settings.sound.typingSoundEnabled}
            onToggle={() => updateSound({ typingSoundEnabled: !settings.sound.typingSoundEnabled })}
            label="Key press sound"
            icon={<KeyboardIcon className="w-4 h-4" strokeWidth={1.75} />}
          />
          <ToggleRow
            checked={settings.sound.keyReleaseSoundEnabled}
            onToggle={() =>
              updateSound({ keyReleaseSoundEnabled: !settings.sound.keyReleaseSoundEnabled })
            }
            label="Key release tick"
            icon={<ArrowUpFromLine className="w-4 h-4" strokeWidth={1.75} />}
          />
          <ToggleRow
            checked={settings.sound.errorSoundEnabled}
            onToggle={() => updateSound({ errorSoundEnabled: !settings.sound.errorSoundEnabled })}
            label="Error feedback"
            icon={<AlertCircle className="w-4 h-4" strokeWidth={1.75} />}
          />
          <ToggleRow
            checked={settings.sound.successSoundEnabled}
            onToggle={() => updateSound({ successSoundEnabled: !settings.sound.successSoundEnabled })}
            label="Completion chime"
            icon={<CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />}
          />
        </div>

        {/* Volume Slider */}
        <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] space-y-2">
          <div className="flex items-center justify-between text-[12.5px]">
            <label htmlFor="sound-volume" className="font-medium text-[var(--text-secondary)]">
              Volume
            </label>
            <span className="font-mono text-[12px] text-[var(--text-primary)] tabular-nums">
              {Math.round(settings.sound.volume * 100)}%
            </span>
          </div>
          <input
            id="sound-volume"
            type="range"
            min="0"
            max="100"
            value={Math.round(settings.sound.volume * 100)}
            onChange={(e) => updateSound({ volume: Number(e.target.value) / 100 })}
            className="w-full h-1.5 bg-[var(--bg-subtle)] rounded-full appearance-none cursor-pointer accent-[var(--accent)]"
          />
        </div>
      </section>
    </div>
  );
};
