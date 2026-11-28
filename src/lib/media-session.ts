/**
 * The page has one media session (media keys, Windows' media overlay, the lock screen, and whatever steers those: KDE
 * Connect pausing for a phone call and resuming after it). Whoever plays in front owns it: the music player by
 * default, the video player while it is open (it hands the session back when it closes). Otherwise the music player's
 * handlers answered for a film too: hanging up resumed the music under the paused film.
 */
export type SessionAction = 'play' | 'pause' | 'nexttrack' | 'previoustrack' | 'seekto' | 'seekbackward' | 'seekforward'
export type SessionDetails = { seekTime?: number | null; seekOffset?: number | null }
export type SessionHandlers = Partial<Record<SessionAction, (details: SessionDetails) => void>>

interface Owner {
  handlers: SessionHandlers
  metadata: MediaMetadataInit | null
}

const ACTIONS: SessionAction[] = ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto', 'seekbackward', 'seekforward']

const base: Owner = { handlers: {}, metadata: null }
/** Owners that took the session over, the latest in front. */
const claims: Owner[] = []

const front = () => claims.at(-1) ?? base
/** Off in Lumio's Android app: its notification comes from a native plugin, which hands its buttons to dispatchMediaAction. */
let useBrowser = true
const browserSession = () => (useBrowser && typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null)

/** Hands an action (from the browser or a native app's notification) to the owner in front. */
export function dispatchMediaAction(action: SessionAction, details: SessionDetails = {}) {
  front().handlers[action]?.(details)
}

function apply() {
  const session = browserSession()
  if (!session) return
  const owner = front()
  for (const action of ACTIONS) {
    try {
      // Only the actions the owner has: the overlay shows e.g. no "next" for a film without a next episode.
      session.setActionHandler(action, owner.handlers[action] ? (details) => dispatchMediaAction(action, details) : null)
    } catch {
      // Not supported by this browser.
    }
  }
  try {
    session.metadata = owner.metadata ? new MediaMetadata(owner.metadata) : null
  } catch {
    // An artwork entry the browser rejects: no metadata rather than a broken session.
  }
}

/** The music player's handlers: the session's owner whenever nothing else holds it. */
export function setDefaultMediaSession(handlers: SessionHandlers, { browser = true }: { browser?: boolean } = {}) {
  useBrowser = browser
  base.handlers = handlers
  if (!claims.length) apply()
}

/** What the music player plays (shown only while it owns the session). */
export function setDefaultMediaMetadata(metadata: MediaMetadataInit | null) {
  base.metadata = metadata
  if (!claims.length) apply()
}

/** Takes the session over (the video player while it is open); `release` hands it back to whoever had it before. */
export function claimMediaSession(handlers: SessionHandlers) {
  const owner: Owner = { handlers, metadata: null }
  claims.push(owner)
  apply()
  return {
    setMetadata(metadata: MediaMetadataInit | null) {
      owner.metadata = metadata
      if (front() === owner) apply()
    },
    release() {
      const index = claims.indexOf(owner)
      if (index < 0) return
      claims.splice(index, 1)
      apply()
    },
  }
}
