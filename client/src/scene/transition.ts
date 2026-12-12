import { planTransition, trackSignature, type Scene, type SfxClip, type Track } from '@ttrpgapp/shared';
import { backend } from '../backend';
import { fromSerializable, matches } from '../music/filter';
import { shuffleTracks, type PlayerApi } from '../player/PlayerProvider';
import type { SfxApi } from '../player/SfxProvider';
import { showToast } from '../toast';
import { getActiveSceneState, loadSceneLibrary, setActiveSceneState } from './store';

export { planTransition, type SceneTransition } from '@ttrpgapp/shared';

export interface ExecuteSceneOptions {
  sceneId: string;
  tracks: Track[];
  clips: SfxClip[];
  player: PlayerApi;
  sfx: SfxApi;
  /** Stream Deck buttons toggle off when already active; plugin bridges keep it active. */
  toggleIfActive?: boolean;
  /** Optional navigator for `openNote`; omitted when caller must remain on current route. */
  navigate?: (to: string) => void;
  /** Skip triggering Home Assistant lighting even if configured on the scene. */
  skipHa?: boolean;
  /** Emit user-facing scene enter/exit toasts. */
  showSceneToast?: boolean;
  /** Optional fallback name shown when exiting a missing/deleted scene. */
  fallbackName?: string;
}

/**
 * Transitions ambience loops, music queue, optional HA lighting, and active scene state.
 * Used identically by Stream Deck scene buttons and the plugin runtime bridge.
 */
export async function executeSceneTransition(opts: ExecuteSceneOptions): Promise<Scene | null> {
  const activeState = await getActiveSceneState();
  const lib = await loadSceneLibrary();
  const current = activeState.sceneId
    ? (lib.scenes.find((s) => s.id === activeState.sceneId) ?? null)
    : null;
  const target = lib.scenes.find((s) => s.id === opts.sceneId) ?? null;

  if (!target) {
    showToast('Scene not found', '⚠️');
    return null;
  }

  const isCurrentlyActive = activeState.sceneId === opts.sceneId;
  const next = opts.toggleIfActive && isCurrentlyActive ? null : target;
  const transition = planTransition(current, next);

  for (const sig of transition.stopLoops) {
    opts.sfx.stopLoop(sig);
  }

  for (const loop of transition.startLoops) {
    const clip = opts.clips.find((c) => trackSignature(c.path, c.durationSec) === loop.sig);
    if (clip) {
      opts.sfx.startLoop(clip, loop.volume);
    }
  }

  if (transition.music) {
    const filter = fromSerializable(transition.music);
    const filtered = opts.tracks.filter((t) => matches(t, filter));
    if (filtered.length > 0) {
      opts.player.playQueue(shuffleTracks(filtered));
    }
  }

  if (transition.openNote && opts.navigate) {
    opts.navigate(`/notes?path=${encodeURIComponent(transition.openNote.path)}`);
  }

  if (transition.haScene && !opts.skipHa) {
    const be = backend();
    if ('triggerHaScene' in be && typeof be.triggerHaScene === 'function') {
      void be.triggerHaScene(transition.haScene).catch((err: unknown) => {
        showToast(`Lighting failed: ${err instanceof Error ? err.message : String(err)}`, '💡');
      });
    }
  }

  await setActiveSceneState(next ? next.id : null);
  if (opts.showSceneToast) {
    if (next) {
      showToast(`Scene: ${next.name}`, next.icon || '🎭');
    } else {
      showToast(`Exited ${opts.fallbackName || 'scene'}`, '🎭');
    }
  }
  return next;
}
