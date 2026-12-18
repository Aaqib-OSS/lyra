import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlaybackSnapshot } from '@shared/types'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }))
vi.mock('@core/lyrics/service', () => ({ lyricsService: { get: vi.fn() } }))
vi.mock('@core/userChoices', () => ({ userChoices: () => ({ getChoice: () => null }) }))
vi.mock('../logger', () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn() }) }))
vi.mock('../platform', () => ({ safeStorageCipher: {} }))
vi.mock('../settings', () => ({ settings: { get: () => ({}) } }))
vi.mock('../tray', () => ({ appIcon: vi.fn(), setTrayConnectLabel: vi.fn() }))
vi.mock('./deviceStore', () => ({ DeviceStore: class {} }))
vi.mock('./hub', () => ({ ConnectHub: class {} }))
vi.mock('./mdns', () => ({ MdnsAdvertiser: class {} }))

import { connectService } from './service'

const snapshot = (artworkUrl: string): PlaybackSnapshot => ({
  track: {
    id: 'same-track-id',
    uri: 'spotify:track:same-track-id',
    title: 'Same song',
    artists: ['Same artist'],
    album: 'Same album',
    releaseYear: null,
    durationMs: 180_000,
    artworkUrl,
    explicit: false,
    webUrl: 'https://open.spotify.com/track/same-track-id'
  },
  isPlaying: true,
  positionMs: 1000,
  sampledAt: 1000,
  device: null,
  shuffle: false,
  repeat: 'off',
  isAdOrUnknown: false
})

type HubStub = {
  running: boolean
  setNow: ReturnType<typeof vi.fn>
  setArt: ReturnType<typeof vi.fn>
  setPlay: ReturnType<typeof vi.fn>
}

const internals = connectService as unknown as {
  hubInstance: HubStub | null
  lastSong: string
}

let hub: HubStub

beforeEach(() => {
  hub = {
    running: true,
    setNow: vi.fn(),
    setArt: vi.fn(),
    setPlay: vi.fn()
  }
  internals.hubInstance = hub
  // Seed the same id so the test exercises an artwork-only change, not a new-track branch.
  internals.lastSong = 'same-track-id'
})

afterEach(() => {
  internals.hubInstance = null
  internals.lastSong = ''
})

describe('ConnectService artwork updates', () => {
  it('publishes new artwork when the player changes but the track id stays the same', () => {
    connectService.onSnapshot(snapshot('https://art.example/first.jpg'))
    connectService.onSnapshot(snapshot('https://art.example/second.jpg'))

    expect(hub.setArt).toHaveBeenNthCalledWith(1, 'same-track-id', 'https://art.example/first.jpg')
    expect(hub.setArt).toHaveBeenNthCalledWith(2, 'same-track-id', 'https://art.example/second.jpg')
    expect(hub.setArt).toHaveBeenCalledTimes(2)
  })
})
