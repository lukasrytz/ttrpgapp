import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trackSignature, type Scene, type SfxClip, type Track } from '@ttrpgapp/shared';
import type { PlayerApi } from '../src/player/PlayerProvider';
import type { SfxApi } from '../src/player/SfxProvider';

const state = vi.hoisted(() => ({
  activeSceneId: null as string | null,
  scenes: [] as Scene[],
  triggerHaScene: vi.fn(async () => {}),
  setActiveCalls: [] as Array<string | null>,
}));

vi.mock('../src/scene/store', () => ({
  getActiveSceneState: async () => ({ sceneId: state.activeSceneId, enteredAt: null }),
  loadSceneLibrary: async () => ({ version: 1, scenes: state.scenes }),
  setActiveSceneState: async (sceneId: string | null) => {
    state.activeSceneId = sceneId;
    state.setActiveCalls.push(sceneId);
  },
}));

vi.mock('../src/backend', () => ({
  backend: () => ({
    triggerHaScene: state.triggerHaScene,
  }),
}));

import { executeSceneTransition } from '../src/scene/transition';

describe('executeSceneTransition', () => {
  const cryptTrack: Track = {
    id: 1,
    path: 'crypts/Catacombs.mp3',
    folder: './music',
    title: 'Catacombs',
    artist: null,
    durationSec: 180,
    intensity: 2,
    tags: { theme: ['horror'], mood: ['dread'], landscape: ['crypt'] },
  };
  const windClip: SfxClip = {
    id: 5,
    path: 'sfx/Wind.wav',
    folder: './sfx',
    name: 'Howling Wind',
    durationSec: 12,
  };
  const cryptScene: Scene = {
    id: 'scene-crypt',
    name: 'Catacombs',
    icon: '🦇',
    color: 'slate',
    music: { dims: { theme: ['horror'] }, minIntensity: 1, search: '' },
    ambience: [
      { sig: trackSignature(windClip.path, windClip.durationSec), name: 'Howling Wind', volume: 0.7 },
    ],
    noteSection: { path: 'sessions/1.md', heading: 'Crypts' },
    haScene: 'scene.ttrpg_dnd5e_crypt_tense',
  };

  beforeEach(() => {
    state.activeSceneId = 'scene-crypt';
    state.scenes = [cryptScene];
    state.setActiveCalls = [];
    state.triggerHaScene.mockClear();
  });

  it('keeps active scene active, skips note navigation, and honors skipHa for plugin bridge calls', async () => {
    const playQueue = vi.fn();
    const stopLoop = vi.fn();
    const startLoop = vi.fn();
    const navigate = vi.fn();

    await executeSceneTransition({
      sceneId: 'scene-crypt',
      tracks: [cryptTrack],
      clips: [windClip],
      player: { playQueue } as unknown as PlayerApi,
      sfx: { stopLoop, startLoop } as unknown as SfxApi,
      toggleIfActive: false,
      skipHa: true,
    });

    // Must not toggle off active scene
    expect(state.activeSceneId).toBe('scene-crypt');
    expect(state.setActiveCalls).toEqual(['scene-crypt']);
    // Must not restart identical loops when re-activating active scene
    expect(stopLoop).not.toHaveBeenCalled();
    expect(startLoop).not.toHaveBeenCalled();
    // Music filter still transitions/queues
    expect(playQueue).toHaveBeenCalledWith([cryptTrack]);
    // Never navigates away or triggers HA when skipHa is true
    expect(navigate).not.toHaveBeenCalled();
    expect(state.triggerHaScene).not.toHaveBeenCalled();
  });

  it('toggles off active scene when toggleIfActive is true (Stream Deck behavior)', async () => {
    const playQueue = vi.fn();
    const stopLoop = vi.fn();
    const startLoop = vi.fn();
    const navigate = vi.fn();

    await executeSceneTransition({
      sceneId: 'scene-crypt',
      tracks: [cryptTrack],
      clips: [windClip],
      player: { playQueue } as unknown as PlayerApi,
      sfx: { stopLoop, startLoop } as unknown as SfxApi,
      toggleIfActive: true,
      navigate,
    });

    expect(state.activeSceneId).toBeNull();
    expect(stopLoop).toHaveBeenCalledWith(trackSignature(windClip.path, windClip.durationSec));
  });
});
