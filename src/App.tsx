import React, { useState, useEffect, useCallback, useRef } from 'react';
import { STATIONS, STATION_COVERS, GTAVC_COVER_ART } from './data/stations';
import { GTA4_STATIONS } from './data/gta4Stations';
import { useTranslation } from './i18n/useTranslation';
import { Smartphone } from 'lucide-react';
import trackCovers from './data/trackCovers.json';
import { PLAYLISTS, getLocalizedProviders } from './data/ondemandProviders';
import { youtubeMusicService, YTM_CURATED_MIXES } from './services/youtubeMusic';
import { PlaybackMode } from './types/radio';
import { OnDemandViewLevel, OnDemandTrack, OnDemandPlaylist } from './types/ondemand';
import { AppSettings, YouTubeMusicConfig } from './types/settings';
import { loadSettings, saveSettings } from './utils/settingsStore';
import { RadioWheel } from './components/RadioWheel';
import { radioPlayer, RadioTrack } from './audio/radioPlayer';
import { soundEngine } from './audio/soundEngine';
import {
  isTauri,
  setNativeClickThrough,
  setNativeSettingsMode,
  setNativeWindowVisibility,
  listenToGlobalOverlayEvents,
  updateDiscordPresence,
  clearDiscordPresence,
  DiscordActivityPayload
} from './utils/tauriBridge';
import { useNativeHitRegions } from './utils/useNativeHitRegions';
import { useNews } from './utils/useNews';
import { NewsToast, NewsPanel } from './components/NewsPanel';

const PhoneOverlay = React.lazy(() =>
  import('./components/PhoneOverlay').then(module => ({ default: module.PhoneOverlay }))
);
const SettingsDialog = React.lazy(() =>
  import('./components/SettingsDialog').then(module => ({ default: module.SettingsDialog }))
);
const OnboardingDialog = React.lazy(() =>
  import('./components/OnboardingDialog').then(module => ({ default: module.OnboardingDialog }))
);

const EMPTY_PLAYLISTS: OnDemandPlaylist[] = [];
const EMPTY_QUEUE: OnDemandTrack[] = [];

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const { t } = useTranslation(settings.language);
  const stations = settings.overlay.theme === 'gta4' ? GTA4_STATIONS : STATIONS;
  const [isPhoneOpen, setIsPhoneOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(() => !settings.hasCompletedOnboarding);
  const [hasOpenedOnboarding, setHasOpenedOnboarding] = useState(isOnboardingOpen);
  const isOnboardingOpenRef = useRef(isOnboardingOpen);
  useEffect(() => {
    isOnboardingOpenRef.current = isOnboardingOpen;
  }, [isOnboardingOpen]);
  useEffect(() => {
    if (isSettingsOpen) setHasOpenedSettings(true);
  }, [isSettingsOpen]);
  useEffect(() => {
    if (isOnboardingOpen) setHasOpenedOnboarding(true);
  }, [isOnboardingOpen]);
  const [isOpen, setIsOpen] = useState(false);
  const isSelectorVisible = isOpen && !isSettingsOpen && !isOnboardingOpen && !isPhoneOpen;
  const gamepadContextRef = useRef({
    isSelectorVisible,
    isModalOpen: isSettingsOpen || isOnboardingOpen || isPhoneOpen,
    isOnboardingOpen,
    cadence: settings.controls.gamepadCadenceMs
  });
  useEffect(() => {
    gamepadContextRef.current = {
      isSelectorVisible,
      isModalOpen: isSettingsOpen || isOnboardingOpen || isPhoneOpen,
      isOnboardingOpen,
      cadence: settings.controls.gamepadCadenceMs
    };
  }, [isSelectorVisible, isSettingsOpen, isOnboardingOpen, isPhoneOpen, settings.controls.gamepadCadenceMs]);

  // Mode state: 'radio' or 'ondemand'
  const [mode, setMode] = useState<PlaybackMode>('radio');
  const modeRef = useRef<PlaybackMode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const [virtualRadioIndex, setVirtualRadioIndex] = useState(2); // V-ROCK by default
  const [trackProgress, setTrackProgress] = useState(0);
  const trackProgressRef = useRef(trackProgress);
  useEffect(() => {
    trackProgressRef.current = trackProgress;
  }, [trackProgress]);
  const lastDiscordSignatureRef = useRef<string>('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(() => settings.audio.muteOnStartup);
  const news = useNews(settings, isMuted, isOnboardingOpen);
  const [isTuning, setIsTuning] = useState(false);

  // On Demand 3-Level State with Continuous Virtual Indices (No jumping / No popping)
  const [onDemandLevel, setOnDemandLevel] = useState<OnDemandViewLevel>('providers');
  const [onDemandDirection, setOnDemandDirection] = useState<number>(1); // 1 = elevator up, -1 = elevator down
  const [virtualProviderIndex, setVirtualProviderIndex] = useState(0);
  const [virtualPlaylistIndex, setVirtualPlaylistIndex] = useState(0);
  const [virtualQueueIndex, setVirtualQueueIndex] = useState(0);

  // Progress is only drawn by the queue scrubber and the phone; skip the per-second App render otherwise.
  const isProgressVisible = isPhoneOpen || (isSelectorVisible && mode === 'ondemand' && onDemandLevel === 'queue');
  const isProgressVisibleRef = useRef(isProgressVisible);
  useEffect(() => {
    isProgressVisibleRef.current = isProgressVisible;
    if (isProgressVisible) setTrackProgress(trackProgressRef.current);
  }, [isProgressVisible]);

  const [activeLiveTrack, setActiveLiveTrack] = useState<RadioTrack | null>(null);
  const [ytmPlaylists, setYtmPlaylists] = useState<OnDemandPlaylist[]>(YTM_CURATED_MIXES);

  // Refresh the YouTube access token when expired so user playlists keep loading
  const ensureFreshYtmConfig = useCallback(async (): Promise<YouTubeMusicConfig> => {
    const ytm = settings.services.youtubeMusic;
    if (youtubeMusicService.hasValidToken(ytm) || !ytm.refreshToken) return ytm;
    const fresh = await youtubeMusicService.refreshAccessToken(ytm);
    if (fresh !== ytm) {
      const next: AppSettings = { ...settings, services: { ...settings.services, youtubeMusic: fresh } };
      setSettings(next);
      saveSettings(next);
    }
    return fresh;
  }, [settings]);

  // Fetch YouTube Music playlists whenever account/settings update
  useEffect(() => {
    let cancelled = false;
    const loadPlaylists = async () => {
      const cfg = await ensureFreshYtmConfig();
      if (cancelled) return;
      const lists = await youtubeMusicService.fetchUserPlaylists(cfg);
      if (cancelled || lists.length === 0) return;
      setYtmPlaylists(lists);

      // Preserve full queue metadata without opening every API request at once.
      const queue = lists.filter(pl => !pl.tracks || pl.tracks.length === 0);
      let next = 0;
      const worker = async () => {
        while (!cancelled && next < queue.length) {
          const pl = queue[next++];
          const tracks = await youtubeMusicService.fetchPlaylistItems(pl.id, cfg);
          if (cancelled) return;
          if (tracks.length > 0) {
            setYtmPlaylists(prev => prev.map(p => p.id === pl.id ? { ...p, tracks } : p));
          }
        }
      };
      await Promise.all([worker(), worker()]);
    };
    void loadPlaylists().catch(error => console.warn('Could not load YouTube playlists:', error));
    return () => { cancelled = true; };
  }, [settings.services.youtubeMusic]);

  const tuningTimeoutRef = useRef<number | null>(null);

  const isRadio = mode === 'radio';
  const activeStationIndex = ((virtualRadioIndex % stations.length) + stations.length) % stations.length;
  const activeStation = stations[activeStationIndex];

  // Dynamic active items based on continuous virtual indices
  const currentProviders = React.useMemo(() => getLocalizedProviders(settings.language, settings.overlay.theme), [settings.language, settings.overlay.theme]);
  const pLen = currentProviders.length;
  const activeProviderIndex = ((virtualProviderIndex % pLen) + pLen) % pLen;
  const activeProvider = currentProviders[activeProviderIndex] || currentProviders[0];

  const currentPlaylists = activeProvider.id === 'youtube_music'
    ? ytmPlaylists
    : (PLAYLISTS[activeProvider.id] || EMPTY_PLAYLISTS);
  const plLen = currentPlaylists.length || 1;
  const activePlaylistIndex = ((virtualPlaylistIndex % plLen) + plLen) % plLen;
  const activePlaylist = currentPlaylists[activePlaylistIndex] || currentPlaylists[0];

  const currentQueue: OnDemandTrack[] = activePlaylist?.tracks || EMPTY_QUEUE;
  const qLen = currentQueue.length || 1;
  const activeQueueIndex = ((virtualQueueIndex % qLen) + qLen) % qLen;
  const activeQueueTrack = currentQueue[activeQueueIndex] || activePlaylist?.tracks[0];

  // What the player is actually playing (not what the carousel is browsing), found by its audio URL
  const playingOnDemand = React.useMemo(() => {
    const url = activeLiveTrack?.url;
    if (mode !== 'ondemand' || !url) return null;
    for (const provider of currentProviders) {
      const lists = provider.id === 'youtube_music' ? ytmPlaylists : (PLAYLISTS[provider.id] || []);
      for (const playlist of lists) {
        const track = playlist.tracks?.find(t => t.audioUrl === url);
        if (track) return { provider, playlist, track };
      }
    }
    return null;
  }, [mode, activeLiveTrack?.url, currentProviders, ytmPlaylists]);
  // Auto-fetch tracks for active YouTube Music playlist if empty
  useEffect(() => {
    if (activeProvider.id !== 'youtube_music') return;
    if (!activePlaylist) return;
    if (activePlaylist.tracks && activePlaylist.tracks.length > 0) return;

    let isMounted = true;
    ensureFreshYtmConfig().then(cfg => {
      youtubeMusicService.fetchPlaylistItems(activePlaylist.id, cfg).then(tracks => {
        if (!isMounted || !tracks || tracks.length === 0) return;
        setYtmPlaylists(prev => prev.map(pl => {
          if (pl.id === activePlaylist.id) {
            return { ...pl, tracks };
          }
          return pl;
        }));
      });
    });

    return () => {
      isMounted = false;
    };
  }, [activeProvider.id, activePlaylist?.id, settings.services.youtubeMusic]);
  // Auto-advance helper for On Demand queue
  const advanceOnDemandTrack = useCallback(() => {
    setVirtualQueueIndex(v => {
      const nextV = v + 1;
      const targetIdx = ((nextV % qLen) + qLen) % qLen;
      const tr = currentQueue[targetIdx];
      if (tr) {
        setTrackProgress(0);
        radioPlayer.playTrack(tr.audioUrl || '', {
          filename: `${tr.title}.mp3`,
          title: tr.title,
          artist: tr.artist,
          duration: tr.duration,
          url: tr.audioUrl || ''
        });
      }
      return nextV;
    });
  }, [qLen, currentQueue]);

  const advanceRef = useRef(advanceOnDemandTrack);
  useEffect(() => {
    advanceRef.current = advanceOnDemandTrack;
  }, [advanceOnDemandTrack]);

  // Initialize Radio Audio Player & Listeners
  useEffect(() => {
    radioPlayer.init();
    radioPlayer.setVolume(isMuted ? 0 : settings.audio.masterVolume / 100);
    radioPlayer.setMute(isMuted);

    // Track progress listener: strictly filters by active mode!
    const unsubscribeTrack = radioPlayer.subscribeTrackChange((stationId, track, progressSeconds) => {
      // In On Demand mode, reject radio broadcast tickers!
      if (modeRef.current === 'ondemand' && stationId !== 'ondemand') return;
      // In Radio mode, reject ondemand tickers!
      if (modeRef.current === 'radio' && stationId === 'ondemand') return;

      trackProgressRef.current = progressSeconds;
      setActiveLiveTrack(track);
      if (isProgressVisibleRef.current) setTrackProgress(progressSeconds);
    });
    // Auto-advance On Demand queue when a song finishes
    const unsubscribeEnded = radioPlayer.subscribeTrackEnded(() => {
      if (modeRef.current === 'ondemand') {
        advanceRef.current();
      }
    });

    radioPlayer.tuneToStation(activeStation.id, false);

    return () => {
      unsubscribeTrack();
      unsubscribeEnded();
    };
  }, []);

  // Update Settings handler with persistence
  const handleUpdateSettings = (newSettings: AppSettings) => {
    if (newSettings.overlay.theme !== settings.overlay.theme) {
      const nextStations = newSettings.overlay.theme === 'gta4' ? GTA4_STATIONS : STATIONS;
      setVirtualRadioIndex(0);
      setVirtualPlaylistIndex(0);
      setVirtualQueueIndex(0);
      setOnDemandLevel('providers');
      setTrackProgress(0);
      setActiveLiveTrack(null);
      modeRef.current = 'radio';
      setMode('radio');
      radioPlayer.tuneToStation(nextStations[0].id, false);
    }
    setSettings(newSettings);
    saveSettings(newSettings);

    if (!isMuted) {
      radioPlayer.setVolume(newSettings.audio.masterVolume / 100);
    }
  };

  // Sync window visibility and mode
  useEffect(() => {
    const isModalOpen = isSettingsOpen || isOnboardingOpen || isPhoneOpen;
    const isAnyOpen = isOpen || isModalOpen;
    setNativeWindowVisibility(isAnyOpen);
    setNativeSettingsMode(isModalOpen, isOpen, settings.overlay.uiStyle === 'gta_arc');
    setNativeClickThrough(!isAnyOpen);
  }, [isSettingsOpen, isOnboardingOpen, isPhoneOpen, isOpen, settings.overlay.uiStyle]);

  // Real-time Discord Rich Presence synchronization
  useEffect(() => {
    if (!settings.discord?.enabled) {
      if (lastDiscordSignatureRef.current !== 'disabled') {
        lastDiscordSignatureRef.current = 'disabled';
        clearDiscordPresence();
      }
      return;
    }
    let details: string | undefined;
    let state: string | undefined;
    let large_image: string | undefined = 'rradio_logo';
    let large_text: string | undefined = 'TuneWheel GTA 6';
    let small_image: string | undefined = 'vice_city';
    let small_text: string | undefined = 'Vice City';
    let start_timestamp: number | undefined;
    let end_timestamp: number | undefined;

    const nowSec = Math.floor(Date.now() / 1000);

    if (mode === 'radio') {
      const station = activeStation;
      const track = activeLiveTrack;
      const trackKey = track ? `${track.title} - ${track.artist}` : '';
      const songCover = (trackCovers as Record<string, string>)[trackKey];

      // Real album cover of the song currently playing
      large_image = songCover || STATION_COVERS[station.id] || (settings.overlay.theme === 'gta4' ? 'rradio_logo' : GTAVC_COVER_ART);
      large_text = track ? `${track.title} • ${track.artist}` : `${station.name} (${station.frequency})`;
      small_image = STATION_COVERS[station.id] || (settings.overlay.theme === 'gta4' ? 'rradio_logo' : GTAVC_COVER_ART);
      small_text = `${station.name} (${station.frequency})`;

      if (settings.discord.showTrack) {
        if (track && track.title) {
          details = track.artist ? `${track.title} - ${track.artist}` : track.title;
        } else {
          details = 'En direct des ondes';
        }
      }

      if (settings.discord.showStation) {
        state = `📻 ${station.name} (${station.genre})`;
      }

      if (settings.discord.showTimeRemaining && track && track.duration) {
        let progress = Math.max(0, Math.floor(trackProgressRef.current));
        // If progress is >= track.duration - 2, it's a residual/stale value from the previous song!
        if (progress >= track.duration - 2) {
          progress = Math.max(0, Math.floor(radioPlayer.getCurrentProgress()));
          if (progress >= track.duration - 2) {
            progress = 0;
          }
        }
        const duration = Math.max(1, Math.floor(track.duration));
        start_timestamp = nowSec - progress;
        end_timestamp = start_timestamp + duration;
      }
    } else {
      // On Demand mode: report the track the player is playing, not the one the carousel shows
      const track = activeLiveTrack;
      const provider = playingOnDemand?.provider ?? activeProvider;
      const playlist = playingOnDemand?.playlist;
      const videoId = track?.url.startsWith('youtube:') ? track.url.slice('youtube:'.length) : '';
      large_image = playingOnDemand?.track.coverUrl
        || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : playlist?.coverUrl)
        || GTAVC_COVER_ART;
      large_text = `${provider.name} • ${playlist?.title || 'Lecture à la demande'}`;
      small_image = provider.id;
      small_text = provider.name;

      if (settings.discord.showTrack) {
        if (track && track.title) {
          details = track.artist ? `${track.title} - ${track.artist}` : track.title;
        } else {
          details = 'Morceau à la demande';
        }
      }

      if (settings.discord.showStation) {
        state = `🎧 ${provider.name} • ${playlist?.title || 'Playlist'}`;
      }

      if (settings.discord.showTimeRemaining && track && track.duration) {
        let progress = Math.max(0, Math.floor(trackProgressRef.current));
        if (progress >= track.duration - 2) {
          progress = Math.max(0, Math.floor(radioPlayer.getCurrentProgress()));
          if (progress >= track.duration - 2) {
            progress = 0;
          }
        }
        const duration = Math.max(1, Math.floor(track.duration));
        start_timestamp = nowSec - progress;
        end_timestamp = start_timestamp + duration;
      }
    }
    if (isMuted) {
      if (details) {
        details = `[En sourdine] ${details}`;
      } else {
        details = '[En sourdine]';
      }
      // Muted On-Demand is paused: a running progress bar would lie
      start_timestamp = undefined;
      end_timestamp = undefined;
    }

    const payload: DiscordActivityPayload = {
      enabled: true,
      application_id: settings.discord.applicationId?.trim() || '1544561243615002624',
      details,
      state,
      activity_type: settings.discord.activityType || 'listening',
      large_image,
      large_text,
      small_image,
      small_text,
      start_timestamp,
      end_timestamp,
      button_label: settings.discord.showGitHubButton ? 'Voir sur GitHub' : undefined,
      button_url: settings.discord.showGitHubButton
        ? (settings.discord.githubUrl?.trim() || 'https://github.com/sifly/RRadio')
        : undefined
    };
    const signature = JSON.stringify({
      enabled: settings.discord?.enabled,
      mode,
      details,
      state,
      activityType: settings.discord.activityType,
      large_image,
      isMuted,
      appId: settings.discord?.applicationId,
      track: activeLiveTrack?.url,
      startBucket: start_timestamp ? Math.round(start_timestamp / 10) : 0
    });

    if (lastDiscordSignatureRef.current === signature) {
      return;
    }
    lastDiscordSignatureRef.current = signature;

    updateDiscordPresence(payload);
  }, [
    mode,
    activeStation.id,
    activeStation.name,
    activeStation.frequency,
    activeStation.genre,
    activeLiveTrack?.title,
    activeLiveTrack?.artist,
    activeLiveTrack?.duration,
    activeLiveTrack?.url,
    activeProvider.id,
    activeProvider.name,
    playingOnDemand,
    isMuted,
    settings.discord
  ]);

  // Clear Discord Presence on App unmount
  useEffect(() => {
    return () => {
      clearDiscordPresence();
    };
  }, []);

  // Toggle Mode (RADIO <-> ON DEMAND)
  const handleToggleMode = useCallback(() => {
    soundEngine.playMechanicalClick();
    setMode(prev => {
      const nextMode = prev === 'radio' ? 'ondemand' : 'radio';
      modeRef.current = nextMode;
      setTrackProgress(0);

      if (nextMode === 'radio') {
        radioPlayer.tuneToStation(activeStation.id, settings.audio.playTuningSound);
      } else {
        // Switch to On Demand: resume queue track or start first
        const track = currentQueue[activeQueueIndex];
        if (track) {
          radioPlayer.playTrack(track.audioUrl || '', {
            filename: `${track.title}.mp3`,
            title: track.title,
            artist: track.artist,
            duration: track.duration,
            url: track.audioUrl || ''
          });
        }
      }
      return nextMode;
    });
  }, [activeStation, currentQueue, activeQueueIndex, settings.audio.playTuningSound]);

  // Tune to station when virtualRadioIndex changes
  const switchStation = useCallback((newVirtualIndex: number) => {
    const nextStation = stations[((newVirtualIndex % stations.length) + stations.length) % stations.length];
    
    setIsTuning(true);
    if (tuningTimeoutRef.current) window.clearTimeout(tuningTimeoutRef.current);
    tuningTimeoutRef.current = window.setTimeout(() => setIsTuning(false), 200);

    setVirtualRadioIndex(newVirtualIndex);
    radioPlayer.tuneToStation(nextStation.id, settings.audio.playTuningSound);
  }, [settings.audio.playTuningSound, stations]);

  // On Demand Offset Handlers (Continuous tape sliding on click)
  const handleSelectProviderOffset = useCallback((offset: number) => {
    if (offset === 0) return;
    soundEngine.playMechanicalClick();
    setVirtualProviderIndex(v => v + offset);
  }, []);

  const handleSelectPlaylistOffset = useCallback((offset: number) => {
    if (offset === 0) return;
    soundEngine.playMechanicalClick();
    setVirtualPlaylistIndex(v => v + offset);
  }, []);

  const handleSelectQueueOffset = useCallback((offset: number) => {
    if (offset === 0) return;
    soundEngine.playMechanicalClick();
    setVirtualQueueIndex(v => {
      const nextV = v + offset;
      const targetIdx = ((nextV % qLen) + qLen) % qLen;
      const tr = currentQueue[targetIdx];
      if (tr) {
        setTrackProgress(0);
        radioPlayer.playTrack(tr.audioUrl || '', {
          filename: `${tr.title}.mp3`,
          title: tr.title,
          artist: tr.artist,
          duration: tr.duration,
          url: tr.audioUrl || ''
        });
      }
      return nextV;
    });
  }, [qLen, currentQueue]);

  // Drill-Down Confirm Handler (Pressing Enter or clicking active center card)
  const handleConfirm = useCallback(() => {
    if (isRadio) return;

    if (onDemandLevel === 'providers') {
      const targetProvider = currentProviders[activeProviderIndex];
      if (targetProvider.isComingSoon) {
        soundEngine.playTuningNoise(120);
        return;
      }
      soundEngine.playMechanicalClick();
      setOnDemandDirection(1); // Elevator moves UP
      setVirtualPlaylistIndex(0);
      setOnDemandLevel('playlists');
    } else if (onDemandLevel === 'playlists') {
      soundEngine.playMechanicalClick();
      setOnDemandDirection(1); // Elevator moves UP
      setVirtualQueueIndex(0);
      setTrackProgress(0);
      setOnDemandLevel('queue');
      if (isMuted) {
        setIsMuted(false);
        radioPlayer.setMute(false);
        radioPlayer.setVolume(settings.audio.masterVolume / 100);
      }
      // Start playing first track of selected playlist with real MP3 stream!
      // Start playing first track of selected playlist!
      const pl = currentPlaylists[activePlaylistIndex];
      if (pl && pl.tracks && pl.tracks[0]) {
        const tr = pl.tracks[0];
        radioPlayer.playTrack(tr.audioUrl || '', {
          filename: `${tr.title}.mp3`,
          title: tr.title,
          artist: tr.artist,
          duration: tr.duration,
          url: tr.audioUrl || ''
        });
      } else if (pl && activeProvider.id === 'youtube_music') {
        // If tracks are still loading, fetch them immediately and start playing track 0
        youtubeMusicService.fetchPlaylistItems(pl.id, settings.services.youtubeMusic).then(tracks => {
          if (tracks && tracks.length > 0) {
            setYtmPlaylists(prev => prev.map(p => p.id === pl.id ? { ...p, tracks } : p));
            const tr = tracks[0];
            radioPlayer.playTrack(tr.audioUrl || '', {
              filename: `${tr.title}.mp3`,
              title: tr.title,
              artist: tr.artist,
              duration: tr.duration,
              url: tr.audioUrl || ''
            });
          }
        });
      }
    } else if (onDemandLevel === 'queue') {
      // Play currently active center song
      soundEngine.playMechanicalClick();
      setTrackProgress(0);
      if (isMuted) {
        setIsMuted(false);
        radioPlayer.setMute(false);
        radioPlayer.setVolume(settings.audio.masterVolume / 100);
      }
      const tr = currentQueue[activeQueueIndex];
      if (tr) {
        radioPlayer.playTrack(tr.audioUrl || '', {
          filename: `${tr.title}.mp3`,
          title: tr.title,
          artist: tr.artist,
          duration: tr.duration,
          url: tr.audioUrl || ''
        });
      }
    }
  }, [isRadio, onDemandLevel, activeProviderIndex, currentProviders, currentPlaylists, activePlaylistIndex, currentQueue, activeQueueIndex]);

  // Navigate Back (Elevator moves DOWN)
  const handleNavigateBack = useCallback(() => {
    soundEngine.playMechanicalClick();
    if (onDemandLevel === 'queue') {
      setOnDemandDirection(-1); // Elevator moves DOWN
      setOnDemandLevel('playlists');
    } else if (onDemandLevel === 'playlists') {
      setOnDemandDirection(-1); // Elevator moves DOWN
      setOnDemandLevel('providers');
    } else if (onDemandLevel === 'providers') {
      modeRef.current = 'radio';
      setMode('radio');
      radioPlayer.tuneToStation(activeStation.id, false);
    }
  }, [onDemandLevel, activeStation]);

  // Continuous Horizontal Navigation: Next / Prev
  const handleNext = useCallback(() => {
    if (isRadio) {
      switchStation(virtualRadioIndex + 1);
    } else if (onDemandLevel === 'providers') {
      soundEngine.playMechanicalClick();
      setVirtualProviderIndex(v => v + 1);
    } else if (onDemandLevel === 'playlists') {
      soundEngine.playMechanicalClick();
      setVirtualPlaylistIndex(v => v + 1);
    } else if (onDemandLevel === 'queue') {
      soundEngine.playMechanicalClick();
      advanceOnDemandTrack();
    }
  }, [isRadio, virtualRadioIndex, switchStation, onDemandLevel, qLen, currentQueue]);

  const handlePrev = useCallback(() => {
    if (isRadio) {
      switchStation(virtualRadioIndex - 1);
    } else if (onDemandLevel === 'providers') {
      soundEngine.playMechanicalClick();
      setVirtualProviderIndex(v => v - 1);
    } else if (onDemandLevel === 'playlists') {
      soundEngine.playMechanicalClick();
      setVirtualPlaylistIndex(v => v - 1);
    } else if (onDemandLevel === 'queue') {
      soundEngine.playMechanicalClick();
      setVirtualQueueIndex(v => {
        const prevV = v - 1;
        const targetIdx = ((prevV % qLen) + qLen) % qLen;
        const tr = currentQueue[targetIdx];
        if (tr) {
          setTrackProgress(0);
          radioPlayer.playTrack(tr.audioUrl || '', {
            filename: `${tr.title}.mp3`,
            title: tr.title,
            artist: tr.artist,
            duration: tr.duration,
            url: tr.audioUrl || ''
          });
        }
        return prevV;
      });
    }
  }, [isRadio, virtualRadioIndex, switchStation, onDemandLevel, qLen, currentQueue]);

  const handleSelectRadioOffset = useCallback((offset: number) => {
    if (offset === 0) return;
    switchStation(virtualRadioIndex + offset);
  }, [virtualRadioIndex, switchStation]);

  const handleToggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      radioPlayer.setMute(next);
      if (!next) {
        radioPlayer.setVolume(settings.audio.masterVolume / 100);
        if (isRadio) {
          radioPlayer.tuneToStation(activeStation.id, settings.audio.playTuningSound);
        }
      }
      return next;
    });
  }, [settings.audio.masterVolume, settings.audio.playTuningSound, isRadio, activeStation]);

  const handleTogglePhone = useCallback(() => {
    if (isOnboardingOpenRef.current) return;
    setIsSettingsOpen(false);
    setIsPhoneOpen(open => !open);
  }, []);
  const handleToggleSettings = useCallback(() => {
    setIsPhoneOpen(false);
    setIsSettingsOpen(prev => !prev);
  }, []);

  // Stable handlers ref
  const handlersRef = useRef({
    onShow: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(true); } },
    onHide: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(false); } },
    onToggle: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(prev => !prev); } },
    onToggleMute: handleToggleMute,
    onOpenSettings: handleToggleSettings,
    onTogglePhone: handleTogglePhone,
    onNext: handleNext,
    onPrev: handlePrev,
    onToggleMode: handleToggleMode,
    onNavigateBack: handleNavigateBack,
    onConfirm: handleConfirm,
    onSeekEnd: () => {
      if (modeRef.current === 'ondemand' && currentQueue[activeQueueIndex]) {
        radioPlayer.seek(currentQueue[activeQueueIndex].duration - 2.5);
      }
    }
  });

  useEffect(() => {
    handlersRef.current = {
      onShow: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(true); } },
      onHide: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(false); } },
      onToggle: () => { if (!isSettingsOpen) { setIsPhoneOpen(false); setIsOpen(prev => !prev); } },
      onToggleMute: handleToggleMute,
      onOpenSettings: handleToggleSettings,
      onTogglePhone: handleTogglePhone,
      onNext: handleNext,
      onPrev: handlePrev,
      onToggleMode: handleToggleMode,
      onNavigateBack: handleNavigateBack,
      onConfirm: handleConfirm,
      onSeekEnd: () => {
        if (modeRef.current === 'ondemand' && currentQueue[activeQueueIndex]) {
          radioPlayer.seek(currentQueue[activeQueueIndex].duration - 2.5);
        }
      }
    };
  }, [isSettingsOpen, handleToggleMute, handleToggleSettings, handleNext, handlePrev, handleToggleMode, handleNavigateBack, handleConfirm]);

  // Global System-Wide Shortcuts listener
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    let isCancelled = false;

    listenToGlobalOverlayEvents({
      onShow: () => { if (!isCancelled) handlersRef.current.onShow(); },
      onHide: () => { if (!isCancelled) handlersRef.current.onHide(); },
      onToggle: () => { if (!isCancelled) handlersRef.current.onToggle(); },
      onToggleMute: () => { if (!isCancelled) handlersRef.current.onToggleMute(); },
      onOpenSettings: () => { if (!isCancelled) handlersRef.current.onOpenSettings(); },
      onTogglePhone: () => { if (!isCancelled) handlersRef.current.onTogglePhone(); },
      onToggleMode: () => { if (!isCancelled) handlersRef.current.onToggleMode(); },
      onNext: () => { if (!isCancelled) handlersRef.current.onNext(); },
      onPrev: () => { if (!isCancelled) handlersRef.current.onPrev(); },
      onConfirm: () => { if (!isCancelled) handlersRef.current.onConfirm(); },
      onBack: () => { if (!isCancelled) handlersRef.current.onNavigateBack(); },
      onSeekEnd: () => { if (!isCancelled) handlersRef.current.onSeekEnd(); }
    }).then(fn => {
      if (isCancelled) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      isCancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  // In-App Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (isOnboardingOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setIsOnboardingOpen(false);
        }
        return;
      }

      if (e.code === 'F5') {
        e.preventDefault();
        if (!isTauri() && !e.repeat) handleTogglePhone();
        return;
      }
      if (isPhoneOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (isSettingsOpen) {
          setIsSettingsOpen(false);
          return;
        }
        if (!isRadio && onDemandLevel !== 'providers') {
          handlersRef.current.onNavigateBack();
          return;
        }
        setIsOpen(false);
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        handlersRef.current.onConfirm();
      } else if (e.code === 'F10' || (e.altKey && e.code === 'KeyS')) {
        e.preventDefault();
        handleToggleSettings();
      } else if ((e.altKey && (e.code === 'KeyQ' || e.code === 'KeyA' || e.code === 'KeyV')) || e.code === 'F8') {
        e.preventDefault();
        if (!isSettingsOpen) setIsOpen(prev => !prev);
      } else if (e.code === 'KeyO' || e.code === 'F7' || (e.altKey && e.code === 'KeyO')) {
        e.preventDefault();
        handleToggleMode();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        handlePrev();
      } else if ((e.altKey && e.code === 'KeyM') || e.code === 'KeyM' || e.code === 'F9') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'F6') {
        e.preventDefault();
        handlersRef.current.onSeekEnd();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPhoneOpen, isSettingsOpen, isOnboardingOpen, isRadio, onDemandLevel, handleTogglePhone, handleToggleSettings, handleNext, handlePrev, handleToggleMode, handleToggleMute]);

  // Mouse Wheel navigation
  useEffect(() => {
    let lastWheelTime = 0;
    const handleWheel = (e: WheelEvent) => {
      if (!isSelectorVisible) return;
      const now = Date.now();
      if (now - lastWheelTime < 180) return;

      if (e.deltaY > 0 || e.deltaX > 0) {
        handleNext();
        lastWheelTime = now;
      } else if (e.deltaY < 0 || e.deltaX < 0) {
        handlePrev();
        lastWheelTime = now;
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [isSelectorVisible, handleNext, handlePrev]);

  // Gamepad Loop: keep hidden-window buttons responsive without a 60 FPS idle loop.
  useEffect(() => {
    let pollTimeoutId: number;
    let prevLbPressed = false;
    let prevRbPressed = false;
    let prevXPressed = false;
    let prevR3Pressed = false;
    let prevYPressed = false;
    let prevAPressed = false;
    let prevBPressed = false;
    let lastStepTime = 0;
    let gamepadOpenedOverlay = false;
    let navigationArmed = false;

    const checkGamepad = () => {
      const context = gamepadContextRef.current;
      let canNavigate = context.isSelectorVisible;
      if (!canNavigate) {
        navigationArmed = false;
        lastStepTime = 0;
      }
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      let hasGamepad = false;

      for (let i = 0; i < gamepads.length; i++) {
        const gp = gamepads[i];
        if (!gp) continue;
        hasGamepad = true;

        const now = Date.now();

        // 1. LB Bumper: Hold to Open / Release to Close
        const lbPressed = !!gp.buttons[4]?.pressed;
        if (lbPressed && !prevLbPressed && !context.isModalOpen) {
          gamepadOpenedOverlay = true;
          setIsOpen(true);
        } else if (!lbPressed && prevLbPressed && gamepadOpenedOverlay) {
          setIsOpen(false);
          gamepadOpenedOverlay = false;
          canNavigate = false;
          navigationArmed = false;
          lastStepTime = 0;
        }
        prevLbPressed = lbPressed;

        // 2. A Button (Select / Drill Down)
        const aPressed = !!gp.buttons[0]?.pressed;
        if (canNavigate && aPressed && !prevAPressed) {
          handlersRef.current.onConfirm();
        }
        prevAPressed = aPressed;

        // 3. B Button (Back / Drill Up)
        const bPressed = !!gp.buttons[1]?.pressed;
        if (canNavigate && bPressed && !prevBPressed) {
          handlersRef.current.onNavigateBack();
        }
        prevBPressed = bPressed;

        // 4. Mute Toggle: RB, X, or R3
        const rbPressed = !!gp.buttons[5]?.pressed;
        const xPressed = !!gp.buttons[2]?.pressed;
        const r3Pressed = !!gp.buttons[11]?.pressed;

        if (!context.isOnboardingOpen && ((rbPressed && !prevRbPressed) || (xPressed && !prevXPressed) || (r3Pressed && !prevR3Pressed))) {
          handlersRef.current.onToggleMute();
        }
        prevRbPressed = rbPressed;
        prevXPressed = xPressed;
        prevR3Pressed = r3Pressed;

        // 5. Y Button: Toggle Radio / On Demand
        const yPressed = !!gp.buttons[3]?.pressed;
        if (canNavigate && yPressed && !prevYPressed) {
          handlersRef.current.onToggleMode();
        }
        prevYPressed = yPressed;

        // 6. Navigation (D-Pad & Left Stick)
        const dpadLeft = !!gp.buttons[14]?.pressed;
        const dpadRight = !!gp.buttons[15]?.pressed;
        const axisX = gp.axes[0] || 0;

        if (canNavigate && !dpadLeft && !dpadRight && Math.abs(axisX) <= 0.55) {
          navigationArmed = true;
          lastStepTime = 0;
        }
        if (canNavigate && navigationArmed && (now - lastStepTime >= context.cadence)) {
          if (dpadRight || axisX > 0.55) {
            handlersRef.current.onNext();
            lastStepTime = now;
          } else if (dpadLeft || axisX < -0.55) {
            handlersRef.current.onPrev();
            lastStepTime = now;
          }
        }

        break;
      }

      pollTimeoutId = window.setTimeout(checkGamepad, hasGamepad ? 50 : 250);
    };

    checkGamepad();

    return () => {
      clearTimeout(pollTimeoutId);
    };
  }, []);

  useNativeHitRegions([
    isOpen,
    isSettingsOpen,
    isOnboardingOpen,
    isPhoneOpen,
    settings.overlay.uiStyle
  ].join('|'));

  return (
    <main
      data-theme={settings.overlay.theme}
      className={`relative w-screen overflow-hidden bg-transparent text-white font-sans select-none ${
        isSettingsOpen || isOnboardingOpen || isPhoneOpen ? 'h-screen pointer-events-auto' : settings.overlay.uiStyle === 'gta_arc' ? 'h-screen pointer-events-none' : 'h-[340px] pointer-events-none'
      }`}
    >
      {/* Shared radio and On-Demand selector */}
      {!isTauri() && news.alert && <NewsToast item={news.alert} theme={settings.overlay.theme} language={settings.language} />}
      <RadioWheel
        isOpen={isSelectorVisible}
        uiStyle={settings.overlay.uiStyle}
        language={settings.language}
        mode={mode}
        onToggleMode={handleToggleMode}
        stations={stations}
        virtualRadioIndex={virtualRadioIndex}
        onSelectOffset={handleSelectRadioOffset}
        isPlaying={isPlaying}
        liveTrack={activeLiveTrack}
        trackProgress={trackProgress}
        isTuning={isTuning}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleToggleSettings}
        onDemandLevel={onDemandLevel}
        onDemandDirection={onDemandDirection}
        providers={currentProviders}
        virtualProviderIndex={virtualProviderIndex}
        virtualPlaylistIndex={virtualPlaylistIndex}
        virtualQueueIndex={virtualQueueIndex}
        currentPlaylists={currentPlaylists}
        currentQueue={currentQueue}
        onSelectProviderOffset={handleSelectProviderOffset}
        onSelectPlaylistOffset={handleSelectPlaylistOffset}
        onSelectQueueOffset={handleSelectQueueOffset}
        onNavigateBack={handleNavigateBack}
      />

      {isSelectorVisible && (
        <button className="phone-launcher" data-native-hit-region="rect" onClick={handleTogglePhone} aria-label={t.phone.open}>
          <Smartphone size={18} /><span>{t.phone.open}</span><kbd>F5</kbd>
        </button>
      )}
      {isPhoneOpen && !isSettingsOpen && !isOnboardingOpen && (
        <React.Suspense fallback={null}><PhoneOverlay
          theme={settings.overlay.theme}
          language={settings.language}
          stations={stations}
          activeStationId={activeStation.id}
          track={activeLiveTrack}
          progress={trackProgress}
          mode={mode}
          isMuted={isMuted}
          volume={settings.audio.masterVolume}
          onSelectStation={id => {
            const index = stations.findIndex(station => station.id === id);
            if (index < 0) return;
            modeRef.current = 'radio';
            setMode('radio');
            switchStation(index);
          }}
          onToggleMute={handleToggleMute}
          onVolumeChange={volume => handleUpdateSettings({
            ...settings, audio: { ...settings.audio, masterVolume: volume }
          })}
          onOpenOnDemand={() => {
            setIsPhoneOpen(false);
            setIsOpen(true);
            if (isRadio) handleToggleMode();
          }}
          onOpenSettings={handleToggleSettings}
          onClose={() => setIsPhoneOpen(false)}
        /></React.Suspense>
      )}

      {/* GTA 6 Settings Dialog Modal */}
      {(hasOpenedSettings || isSettingsOpen) && <React.Suspense fallback={null}><SettingsDialog
        newsPanel={<NewsPanel items={news.items} error={news.error} loading={news.loading}
          enabled={settings.news.enabled} soundEnabled={settings.news.soundEnabled} language={settings.language}
          onEnabledChange={enabled => handleUpdateSettings({ ...settings, news: { ...settings.news, enabled } })}
          onSoundChange={soundEnabled => handleUpdateSettings({ ...settings, news: { ...settings.news, soundEnabled } })}
          onRefresh={() => void news.refresh()} onPreview={news.preview} onOpenArticle={news.openArticle} />}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onReplayOnboarding={() => {
          setIsSettingsOpen(false);
          setIsOnboardingOpen(true);
        }}
      /></React.Suspense>}

      {/* First-Launch Onboarding Configuration Wizard */}
      {(hasOpenedOnboarding || isOnboardingOpen) && <React.Suspense fallback={null}><OnboardingDialog
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      /></React.Suspense>}
    </main>
  );
};
export default App;
