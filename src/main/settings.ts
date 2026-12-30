import { EventEmitter } from 'node:events'
import { ACCEL_PATTERN, GLOBAL_SHORTCUTS } from '@shared/shortcuts'
import { sanitizePoint } from '@shared/windowGeometry'
import { ALL_VIBES } from '@shared/vibes'
import { DEFAULT_SETTINGS, LYRIC_STYLES, type Settings } from '@shared/types'
import { JsonStore } from './jsonStore'

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo))

/** Validate/normalise a settings object so corrupt files can't break the UI. */
export function sanitize(s: Settings): Settings {
  const d = DEFAULT_SETTINGS
  const pos = sanitizePoint(s && typeof s === 'object' ? s.position : null)
  // Settings that were removed from the page (or renamed in an older Lyra) must never break loading: only keys that
  // still exist are kept, everything else in an old settings.json is dropped on the next save.
  const known = Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k]) => k in d)) as Settings
  // Every plain on/off, number and text value must be the same kind as its default ("false" or 5 for a switch,
  // NaN for a slider, a 5 MB string for an id are all replaced by the default); ranges are clamped below.
  const loose = known as unknown as Record<string, unknown>
  const defaults = d as unknown as Record<string, unknown>
  for (const k of Object.keys(loose)) {
    const dv = defaults[k]
    const v = loose[k]
    if ((typeof dv === 'boolean' || typeof dv === 'number' || typeof dv === 'string') && typeof v !== typeof dv) loose[k] = dv
    else if (typeof v === 'number' && !Number.isFinite(v)) loose[k] = dv
    else if (typeof v === 'string' && v.length > 300) loose[k] = dv
  }
  s = known
  return {
    ...d,
    ...s,
    // the page no longer offers these (each vibe designs its own type, size, spacing, motion and edge glow)
    lyricFont: d.lyricFont,
    lyricFontSize: d.lyricFontSize,
    lineSpacing: d.lineSpacing,
    lyricAnimation: d.lyricAnimation,
    rimLight: true,
    theme: (['adaptive', 'dark', 'light'] as const).includes(s.theme) ? s.theme : d.theme,
    reducedMotion: (['system', 'on', 'off'] as const).includes(s.reducedMotion) ? s.reducedMotion : d.reducedMotion,
    updateChannel: s.updateChannel === 'beta' ? 'beta' : 'stable',
    source: s.source === 'api' ? 'api' : 'local',
    opacity: clamp(s.opacity, 0.4, 1),
    lyricStyle: (LYRIC_STYLES as readonly string[]).includes(s.lyricStyle) ? s.lyricStyle : d.lyricStyle,
    vibe: (ALL_VIBES as readonly string[]).includes(s.vibe) ? s.vibe : d.vibe,
    vibeMode: (['fixed', 'cycle', 'smart'] as const).includes(s.vibeMode) ? s.vibeMode : d.vibeMode,
    songVibes: Object.fromEntries(Object.entries(s.songVibes && typeof s.songVibes === 'object' ? s.songVibes : {}).filter(([id, v]) => id.length <= 300 && (ALL_VIBES as readonly string[]).includes(v as string)).slice(-300)),
    vibePool: Array.isArray(s.vibePool) ? s.vibePool.filter((v) => (ALL_VIBES as readonly string[]).includes(v)) : d.vibePool,
    performance: (['auto', 'smooth', 'light'] as const).includes(s.performance) ? s.performance : d.performance,
    lyricOffsetMs: clamp(s.lyricOffsetMs, -5000, 5000),
    compactWidth: clamp(s.compactWidth, 320, 520),
    shortcuts: Object.fromEntries(
      Object.entries(s.shortcuts && typeof s.shortcuts === 'object' ? s.shortcuts : {}).filter(
        ([id, accel]) => GLOBAL_SHORTCUTS.some((g) => g.id === id) && typeof accel === 'string' && ACCEL_PATTERN.test(accel)
      )
    ),
    onboarded: !!s.onboarded,
    startInTray: !!s.startInTray,
    backgroundStyle: (['auto', 'living', 'custom', 'youtube', 'still'] as const).includes(s.backgroundStyle) ? s.backgroundStyle : d.backgroundStyle,
    backgroundDim: clamp(s.backgroundDim, 0.2, 0.9),
    backgroundInMini: !!s.backgroundInMini,
    wordByWord: s.wordByWord !== false,
    keepScreenOn: !!s.keepScreenOn,
    keepRunning: !!s.keepRunning,
    ambientBrightness: clamp(s.ambientBrightness, 0.02, 0.6),
    ambientAutoBrightness: s.ambientAutoBrightness !== false,
    ambientStyle: s.ambientStyle === 'minimal' || s.ambientStyle === 'glow' || s.ambientStyle === 'video' ? s.ambientStyle : 'video',
    autoDim: s.autoDim !== false,
    startGate: s.startGate === true,
    customBackground:
      s.customBackground && /^[a-f0-9]{16}\.(mp4|webm|gif|png|jpe?g|webp|apng)$/i.test(s.customBackground.file ?? '')
        ? { file: s.customBackground.file, name: String(s.customBackground.name ?? '').slice(0, 120), kind: s.customBackground.kind === 'video' ? 'video' : 'image' }
        : null,
    miniSize:
      s.miniSize && Number.isFinite(s.miniSize.width) && Number.isFinite(s.miniSize.height)
        ? { width: Math.round(clamp(s.miniSize.width, 360, 700)), height: Math.round(clamp(s.miniSize.height, 480, 1200)) }
        : null,
    defaultMode: (['minimal', 'compact', 'mini'] as const).includes(s.defaultMode as 'mini') ? s.defaultMode : d.defaultMode,
    position: pos,
    spotifyClientId: typeof s.spotifyClientId === 'string' ? s.spotifyClientId.trim() : '',
    personalFolders: Array.isArray(s.personalFolders)
      ? [...new Set(s.personalFolders.filter((f): f is string => typeof f === 'string' && f.length > 0 && f.length < 500 && !f.includes('\0')))].slice(0, 20)
      : []
  }
}

class SettingsService extends EventEmitter {
  private store: JsonStore<Settings> | null = null

  private ensure(): JsonStore<Settings> {
    if (!this.store) {
      this.store = new JsonStore<Settings>('settings.json', DEFAULT_SETTINGS, true)
      this.store.set(sanitize(this.store.get()))
    }
    return this.store
  }

  get(): Settings {
    return this.ensure().get()
  }

  update(patch: Partial<Settings>): Settings {
    const next = sanitize({ ...this.get(), ...patch })
    this.ensure().set(next)
    this.emit('change', next, patch)
    return next
  }

  /** Back to factory defaults. The welcome card isn't shown again. */
  reset(): Settings {
    const next = sanitize({ ...DEFAULT_SETTINGS, onboarded: true })
    this.ensure().set(next)
    this.emit('change', next, {})
    return next
  }

  flush(): void {
    this.store?.flush()
  }
}

export const settings = new SettingsService()
