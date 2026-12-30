import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { CH, EV, type LyraApi, type Unsubscribe } from '@shared/ipc'

const invoke = <T>(ch: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(ch, ...args) as Promise<T>

function subscribe<T>(ch: string, cb: (v: T) => void): Unsubscribe {
  const listener = (_e: IpcRendererEvent, v: T): void => cb(v)
  ipcRenderer.on(ch, listener)
  return () => ipcRenderer.removeListener(ch, listener)
}

const api: LyraApi = {
  settings: {
    get: () => invoke(CH.settingsGet),
    set: (patch) => invoke(CH.settingsSet, patch),
    reset: () => invoke(CH.settingsReset),
    onChange: (cb) => subscribe(EV.settings, cb)
  },
  window: {
    setMode: (mode) => invoke(CH.windowSetMode, mode),
    getMode: () => invoke(CH.windowGetMode),
    onMode: (cb) => subscribe(EV.mode, cb),
    onFade: (cb) => subscribe(EV.fade, cb),
    dragStart: () => ipcRenderer.send(CH.windowDragStart),
    dragMove: () => ipcRenderer.send(CH.windowDragMove),
    dragEnd: () => ipcRenderer.send(CH.windowDragEnd),
    settle: () => ipcRenderer.send(CH.windowSettle),
    resizeStart: () => ipcRenderer.send(CH.windowResizeStart),
    resizeMove: () => ipcRenderer.send(CH.windowResizeMove),
    resizeEnd: () => ipcRenderer.send(CH.windowResizeEnd),
    resizeBy: (dw, dh) => ipcRenderer.send(CH.windowResizeBy, dw, dh),
    nowLine: (text) => ipcRenderer.send(CH.windowNowLine, text),
    lock: (on) => ipcRenderer.send(CH.windowSetLock, !!on),
    hide: () => ipcRenderer.send(CH.windowHide),
    minimize: () => ipcRenderer.send(CH.windowMinimize),
    quit: () => ipcRenderer.send(CH.windowQuit)
  },
  spotify: {
    connect: (clientId) => invoke(CH.spotifyConnect, clientId),
    disconnect: () => invoke(CH.spotifyDisconnect),
    startDemo: () => invoke(CH.spotifyDemo),
    useLocal: () => invoke(CH.spotifyLocal),
    getStatus: () => invoke(CH.spotifyStatus),
    getSnapshot: () => invoke(CH.spotifySnapshot),
    onStatus: (cb) => subscribe(EV.status, cb),
    onPlayback: (cb) => subscribe(EV.playback, cb)
  },
  player: {
    command: (cmd) => invoke(CH.playerCommand, cmd),
    isLiked: (id) => invoke(CH.playerLikeGet, id),
    setLiked: (id, liked) => invoke(CH.playerLikeSet, id, liked),
    queue: () => invoke(CH.playerQueue),
    recent: () => invoke(CH.playerRecent),
    openInSpotify: (track) => invoke(CH.playerOpen, track)
  },
  lyrics: {
    get: (track) => invoke(CH.lyricsGet, track),
    refresh: (track) => invoke(CH.lyricsRefresh, track),
    candidates: (track) => invoke(CH.lyricsCandidates, track),
    choose: (track, provider, id) => invoke(CH.lyricsChoose, track, provider, id),
    clearPin: (track) => invoke(CH.lyricsClearPin, track),
    importText: (track, text) => invoke(CH.lyricsImport, track, text),
    importFile: (track) => invoke(CH.lyricsImportFile, track),
    health: () => invoke(CH.lyricsHealth)
  },
  cache: { clear: () => invoke(CH.cacheClear) },
  art: { get: (url) => invoke(CH.artGet, url) },
  moments: {
    list: () => invoke(CH.momentsList),
    add: (m) => invoke(CH.momentsAdd, m),
    remove: (id) => invoke(CH.momentsRemove, id)
  },
  personal: { get: () => invoke(CH.personalGet), add: () => invoke(CH.personalAdd), remove: (path: string) => invoke(CH.personalRemove, path) },
  background: {
    resolve: (track) => invoke(CH.bgResolve, track),
    pick: (scope, trackId) => invoke(CH.bgPick, scope, trackId),
    clear: (scope, trackId) => invoke(CH.bgClear, scope, trackId),
    clipCacheInfo: () => invoke(CH.bgCacheInfo),
    clipCacheClear: () => invoke(CH.bgCacheClear),
    hasYoutubeKey: () => invoke(CH.bgKeyHas),
    setYoutubeKey: (key) => invoke(CH.bgKeySet, key),
    clearYoutubeKey: () => invoke(CH.bgKeyClear),
    youtubeCandidates: (track) => invoke(CH.bgYtCandidates, track),
    karaokeVideos: (track) => invoke(CH.bgKaraoke, track),
    youtubeChoose: (trackId, videoId) => invoke(CH.bgYtChoose, trackId, videoId),
    youtubeFailed: (songKey, videoId) => invoke(CH.bgYtFailed, songKey, videoId)
  },
  choices: {
    get: (track) => invoke(CH.choicesGet, track),
    setOffset: (track, ms) => invoke(CH.choicesSet, track, ms),
    clear: (track, field) => invoke(CH.choicesClear, track, field)
  },
  update: {
    get: () => invoke(CH.updateGet),
    check: () => invoke(CH.updateCheck),
    install: () => invoke(CH.updateInstall),
    onState: (cb) => subscribe(EV.update, cb)
  },
  studio: {
    open: (name, test) => invoke(CH.studioOpen, name, test),
    play: (path) => invoke(CH.studioPlay, path),
    write: (id, position, chunk) => invoke(CH.studioWrite, id, position, chunk),
    close: (id) => invoke(CH.studioClose, id),
    discard: (path) => invoke(CH.studioDiscard, path),
    end: () => invoke(CH.studioEnd),
    reveal: (path) => invoke(CH.studioReveal, path),
    setMic: (on) => invoke(CH.studioMic, on),
    saveImage: (videoPath, jpeg) => invoke(CH.studioSaveImage, videoPath, jpeg),
    saveText: (videoPath, ext, text) => invoke(CH.studioSaveText, videoPath, ext, text),
    frameCaptureStart: () => invoke(CH.studioFrameCaptureStart),
    frameCaptureStop: () => invoke(CH.studioFrameCaptureStop),
    frameRead: (index) => invoke(CH.studioFrameRead, index),
    frameCaptureClear: () => invoke(CH.studioFrameCaptureClear),
    audioStart: () => invoke(CH.studioAudioStart),
    audioStop: () => invoke(CH.studioAudioStop),
    onAudio: (cb) => subscribe(EV.studioAudio, cb),
    stageStart: (o) => invoke(CH.studioStageStart, o),
    uiStart: (o) => invoke(CH.studioUiStart, o),
    stageSeek: (sec) => invoke(CH.studioStageSeek, sec),
    stageSync: (sec) => invoke(CH.studioStageSync, sec),
    stageStop: () => invoke(CH.studioStageStop),
    onFrame: (cb) => subscribe(EV.studioFrame, cb)
  },
  connect: {
    status: () => invoke(CH.connectStatus),
    setEnabled: (on) => invoke(CH.connectEnable, on),
    newCode: (role) => invoke(CH.connectCode, role),
    party: (on) => invoke(CH.connectParty, on),
    revoke: (id) => invoke(CH.connectRevoke, id),
    setRole: (id, role) => invoke(CH.connectRole, id, role),
    publishView: (v) => void invoke(CH.connectView, v),
    addOverlay: () => invoke(CH.connectOverlayAdd),
    overlayLink: (id) => invoke(CH.connectOverlayLink, id),
    rename: (id, name) => invoke(CH.connectRename, id, name),
    revokeAll: () => invoke(CH.connectRevokeAll),
    test: () => invoke(CH.connectTest),
    setIdleStop: (hours) => invoke(CH.connectIdle, hours),
    onChange: (cb) => subscribe(EV.connectChange, cb)
  },
  app: {
    info: () => invoke(CH.appInfo),
    diagnostics: () => invoke(CH.appDiagnostics),
    openLogs: () => invoke(CH.appOpenLogs),
    resetGraphics: () => invoke(CH.appResetGraphics),
    copy: (text) => invoke(CH.appCopy, text),
    copyImage: (dataUrl) => invoke(CH.appCopyImage, dataUrl),
    shareImage: (dataUrl, name) => invoke(CH.appShareImage, dataUrl, name),
    failedShortcuts: () => invoke(CH.appShortcutStatus),
    onCommand: (cb) => subscribe(EV.command, cb),
    onNotice: (cb) => subscribe(EV.notice, cb)
  }
}

contextBridge.exposeInMainWorld('lyra', api)
