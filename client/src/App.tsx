import { useEffect, useRef, useState } from 'react';
import { Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { ClientConfig } from '@ttrpgapp/shared';
import { availableClientPlugins } from './plugins';
import { PlayerProvider, usePlayer } from './player/PlayerProvider';
import { SfxProvider, useSfx } from './player/SfxProvider';
import PlayerBar from './player/PlayerBar';
import CommandPalette from './components/CommandPalette';
import QuickCaptureSheet, { openQuickCapture } from './components/QuickCaptureSheet';
import ToastHost from './components/ToastHost';
import DeckPage from './pages/DeckPage';
import MusicPage from './pages/MusicPage';
import NotesPage from './pages/NotesPage';
import SettingsPage, { SyncBadge } from './pages/SettingsPage';
import GeneratorsPage from './pages/GeneratorsPage';
import { syncManager, type SyncState } from './sync/manager';
import SessionClockPill from './components/SessionClockPill';
import PartyPassivesChip from './components/PartyPassivesChip';
import { applyKeepAwake } from './util/keepAwake';
import { backend } from './backend';
import { initCompendium, registerSceneActivator } from './compendium';
import { executeSceneTransition } from './scene/transition';

const CORE_NAV = [
  { path: '/', label: 'Deck', iconFantasy: '🎛️', iconHorror: '🎛️', iconScifi: '🎛️' },
  { path: '/music', label: 'Music', iconFantasy: '🎵', iconHorror: '👁️', iconScifi: '🔊' },
  { path: '/notes', label: 'Prep Notes', iconFantasy: '📜', iconHorror: '📜', iconScifi: '💻' },
  { path: '/generators', label: 'DM Tools', iconFantasy: '🎲', iconHorror: '🎲', iconScifi: '🎲' },
];

function getGenreIcon(item: { iconFantasy: string; iconHorror: string; iconScifi: string }, theme: string): string {
  if (theme === 'theme-horror') return item.iconHorror;
  if (theme === 'theme-scifi') return item.iconScifi;
  return item.iconFantasy;
}

function SyncIndicator() {
  const [state, setState] = useState<SyncState>(syncManager.state);
  useEffect(() => {
    const onStatus = (e: Event) => setState((e as CustomEvent<SyncState>).detail);
    window.addEventListener('ttrpg-sync-status', onStatus);
    return () => window.removeEventListener('ttrpg-sync-status', onStatus);
  }, []);
  if (state.status === 'disconnected') return null;
  return (
    <NavLink to="/settings" className="sync-indicator">
      <SyncBadge status={state.status} />
    </NavLink>
  );
}

function openPalette() {
  window.dispatchEvent(new CustomEvent('open-command-palette'));
}

function PluginRuntimeSceneBridge() {
  const player = usePlayer();
  const sfx = useSfx();
  const qc = useQueryClient();
  const playerRef = useRef(player);
  playerRef.current = player;
  const sfxRef = useRef(sfx);
  sfxRef.current = sfx;

  useEffect(() => {
    return registerSceneActivator(async (sceneId, opts) => {
      const [tracks, clips] = await Promise.all([
        qc.fetchQuery({ queryKey: ['tracks'], queryFn: () => backend().listTracks() }),
        qc.fetchQuery({ queryKey: ['sfxClips'], queryFn: () => backend().listSfx() }),
      ]);
      await executeSceneTransition({
        sceneId,
        tracks,
        clips,
        player: playerRef.current,
        sfx: sfxRef.current,
        toggleIfActive: false,
        skipHa: opts?.skipHa,
      });
    });
  }, [qc]);

  return null;
}

export default function App({ config }: { config: ClientConfig }) {
  const [liveConfig, setLiveConfig] = useState<ClientConfig>(config);
  useEffect(() => {
    setLiveConfig(config);
  }, [config]);

  useEffect(() => {
    const onConfigChanged = (e: Event) => {
      const next = (e as CustomEvent<ClientConfig>).detail;
      if (!next) return;
      setLiveConfig(next);
      const ids = new Set(next.plugins.filter((p) => p.enabled).map((p) => p.id));
      void initCompendium(availableClientPlugins, ids);
    };
    window.addEventListener('ttrpg-config-changed', onConfigChanged);
    return () => window.removeEventListener('ttrpg-config-changed', onConfigChanged);
  }, []);

  const enabledIds = new Set(liveConfig.plugins.filter((p) => p.enabled).map((p) => p.id));
  const activePlugins = availableClientPlugins.filter((p) => enabledIds.has(p.id));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<string>('theme-fantasy');
  const location = useLocation();

  useEffect(() => {
    const saved = localStorage.getItem('ttrpg-theme') || 'theme-fantasy';
    setTheme(saved);

    const onThemeChange = (e: Event) => {
      const newTheme = (e as CustomEvent<string>).detail;
      if (newTheme) {
        setTheme(newTheme);
        localStorage.setItem('ttrpg-theme', newTheme);
      }
    };
    window.addEventListener('ttrpg-theme-change', onThemeChange);
    return () => window.removeEventListener('ttrpg-theme-change', onThemeChange);
  }, []);

  useEffect(() => {
    const ALL_THEMES = ['theme-fantasy', 'theme-horror', 'theme-scifi', 'theme-universal'];
    const root = document.documentElement;
    root.classList.remove(...ALL_THEMES);
    root.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    void applyKeepAwake();
  }, []);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  return (
    <PlayerProvider>
      <SfxProvider>
        <PluginRuntimeSceneBridge />
        <div className={`app ${theme}`}>
          <div className="topbar">
            <button className="icon-btn" aria-label="Menu" onClick={() => setDrawerOpen(true)}>
              ☰
            </button>
            <span className="topbar-title">TTRPG Companion</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="icon-btn"
                aria-label="Quick Note"
                title="Quick capture note"
                onClick={() => openQuickCapture()}
              >
                📝
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Quick Search"
                title="Search rules, spells, monsters"
                onClick={openPalette}
              >
                🔍
              </button>
              <PartyPassivesChip />
              <SessionClockPill />
            </div>
          </div>

          {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}
          <nav className={`sidebar ${drawerOpen ? 'sidebar-open' : ''}`}>
            <div className="sidebar-brand">
              <img src="/favicon.png" alt="logo" className="sidebar-logo" />
              <span className="sidebar-title">TTRPG Companion</span>
            </div>

            <div className="sidebar-widgets">
              <SessionClockPill />
              <PartyPassivesChip />
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setDrawerOpen(false);
                  openQuickCapture();
                }}
                title="Capture a quick note into the active session"
              >
                📝 Quick Note
              </button>
            </div>
            <button
              type="button"
              className="nav-item nav-search"
              onClick={() => {
                setDrawerOpen(false);
                openPalette();
              }}
            >
              <span className="nav-icon">🔍</span>
              <span style={{ flex: 1 }}>Quick Search</span>
              <span className="kbd-hint muted small">⌘K</span>
            </button>
            {CORE_NAV.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className="nav-item"
                onClick={() => setDrawerOpen(false)}
              >
                <span className="nav-icon">{getGenreIcon(item, theme)}</span> {item.label}
              </NavLink>
            ))}

            <NavLink to="/settings" className="nav-item" onClick={() => setDrawerOpen(false)}>
              <span className="nav-icon">⚙️</span> Settings
            </NavLink>
            {activePlugins.map((plugin) => (
              <div key={plugin.id}>
                <div className="sidebar-section">{plugin.name}</div>
                {plugin.nav.map((item) => (
                  <NavLink key={item.path} to={`/p/${plugin.id}${item.path}`} className="nav-item">
                    <span className="nav-icon">{item.icon}</span> {item.label}
                  </NavLink>
                ))}
              </div>
            ))}
            <div className="sidebar-spacer" />
            <SyncIndicator />
          </nav>

          <main className="main">
            <div className="main-content">
              <Routes>
                <Route path="/" element={<DeckPage />} />
                <Route path="/music" element={<MusicPage />} />
                <Route path="/notes/*" element={<NotesPage />} />
                <Route path="/generators" element={<GeneratorsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                {activePlugins.flatMap((plugin) =>
                  plugin.routes.map((r) => (
                    <Route
                      key={`${plugin.id}${r.path}`}
                      path={`/p/${plugin.id}${r.path}`}
                      element={<r.component />}
                    />
                  )),
                )}
                <Route path="/p/*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
            <PlayerBar />
          </main>
          <CommandPalette />
          <QuickCaptureSheet />
          <ToastHost />
        </div>
      </SfxProvider>
    </PlayerProvider>
  );
}
