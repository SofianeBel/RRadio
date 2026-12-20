import radioManifest from '../data/radioManifest.json';
import { GTA4_MANIFEST } from '../data/gta4Stations';
import { youtubePlayer } from './youtubePlayer';

export interface RadioTrack {
  filename: string;
  title: string;
  artist: string;
  duration: number;
  url: string;
}

export type TrackChangeCallback = (stationId: string, track: RadioTrack, progressSeconds: number) => void;
export type TrackEndedCallback = () => void;

// Recorded station-switch sound; it loops until the new station is audible
const TUNING_STATIC_URL = '/sfx/radio-switch.mp3';
const MIN_TUNING_STATIC_MS = 250;
const MAX_TUNING_STATIC_MS = 10000;

class RadioPlayer {
  private audio: HTMLAudioElement | null = null;
  // Idle second element that buffers the next radio track to avoid a gap
  private nextAudio: HTMLAudioElement | null = null;
  private preloadedUrl: string | null = null;
  private radioErrorStreak = 0;
  // Bumped on every new src so stale loadedmetadata seeks are ignored
  private loadToken = 0;
  private currentMode: 'radio' | 'ondemand' = 'radio';
  private currentStationId: string | null = null;
  private onDemandTrack: RadioTrack | null = null;
  private currentRadioTrack: RadioTrack | null = null;
  private isYouTube = false;
  private volume: number = 0.8;
  private isMuted: boolean = false;
  private isPlaying: boolean = true;
  private baseEpoch: number = Date.now();
  private hasFiredEnded: boolean = false;
  private onTrackChangeCallbacks: TrackChangeCallback[] = [];
  private onTrackEndedCallbacks: TrackEndedCallback[] = [];
  private progressInterval: number | null = null;
  private tuningStatic: HTMLAudioElement | null = null;
  private tuningStartedAt = 0;
  private tuningStopTimer: number | null = null;

  constructor() {
    // Generate an epoch offset so stations start mid-broadcast realistically
    this.baseEpoch = Date.now() - 3600 * 1000 * 4;
  }

  public init() {
    if (this.audio) return;
    try {
      this.audio = this.createAudio();
      this.nextAudio = this.createAudio();
      this.tuningStatic = new Audio(TUNING_STATIC_URL);
      this.tuningStatic.preload = 'auto';
      this.tuningStatic.loop = true;

      // Wire events now; load the iframe only when a YouTube track is selected.
      youtubePlayer.subscribeEnded(() => {
        if (this.currentMode === 'ondemand' && this.isYouTube) {
          for (const cb of this.onTrackEndedCallbacks) {
            cb();
          }
        }
      });
      youtubePlayer.subscribeError((code) => {
        if (this.currentMode !== 'ondemand' || !this.isYouTube) return;
        console.warn('On-Demand YouTube error, skipping track (code ' + code + ')');
        if (this.hasFiredEnded) return;
        this.hasFiredEnded = true;
        for (const cb of this.onTrackEndedCallbacks) {
          try { cb(); } catch {}
        }
      });

      youtubePlayer.subscribeTimeUpdate((secs) => {
        if (this.currentMode === 'ondemand' && this.isYouTube && this.onDemandTrack) {
          this.notifyTrackChange('ondemand', this.onDemandTrack, secs);
        }
      });

      // Periodic progress ticker (updates every 500ms)
      this.progressInterval = window.setInterval(() => {
        this.tickProgress();
      }, 500);
    } catch (e) {
      console.error('RadioPlayer initialization error:', e);
    }
  }

  private createAudio(): HTMLAudioElement {
    const el = new Audio();
    el.preload = 'auto';
    el.volume = this.isMuted ? 0 : this.volume;

    // Handle track end
    el.addEventListener('ended', () => {
      if (el !== this.audio) return;
      if (this.currentMode === 'radio' && this.currentStationId) {
        this.advanceStationTrack(this.currentStationId);
      } else if (this.currentMode === 'ondemand' && !this.isYouTube) {
        if (!this.hasFiredEnded) {
          this.hasFiredEnded = true;
          for (const cb of this.onTrackEndedCallbacks) {
            cb();
          }
        }
      }
    });

    // HTML5 timeupdate event for immediate low-latency UI progress
    el.addEventListener('timeupdate', () => {
      if (el !== this.audio) return;
      if (this.currentMode === 'radio' && el.duration - el.currentTime < 30) {
        this.preloadNextStationTrack();
      }
      if (this.currentMode === 'ondemand' && !this.isYouTube && this.onDemandTrack && this.audio) {
        const progress = Math.floor(this.audio.currentTime);
        this.notifyTrackChange('ondemand', this.onDemandTrack, progress);

        if (
          this.audio.duration > 0 &&
          this.audio.currentTime >= this.audio.duration - 0.4 &&
          !this.hasFiredEnded
        ) {
          this.hasFiredEnded = true;
          for (const cb of this.onTrackEndedCallbacks) {
            cb();
          }
        }
      }
    });

    el.addEventListener('playing', () => {
      if (el !== this.audio) return;
      this.radioErrorStreak = 0;
      this.stopTuningStatic();
    });

    el.addEventListener('error', (e) => {
      if (el !== this.audio) return;
      console.warn('Audio stream playback error:', e);
      if (this.currentMode === 'radio' && this.currentStationId) {
        // Skip the broken track, but stop after one full failed cycle (offline)
        if (++this.radioErrorStreak < this.getStationTracks(this.currentStationId).length) {
          this.advanceStationTrack(this.currentStationId);
        } else {
          console.warn('Every track on this station failed to load; retune to retry.');
          this.stopTuningStatic(true);
        }
        return;
      }
      if (this.currentMode === 'ondemand' && !this.isYouTube && !this.hasFiredEnded) {
        this.hasFiredEnded = true;
        for (const cb of this.onTrackEndedCallbacks) {
          try { cb(); } catch {}
        }
      }
    });

    return el;
  }

  public subscribeTrackChange(callback: TrackChangeCallback): () => void {
    this.onTrackChangeCallbacks.push(callback);
    return () => {
      this.onTrackChangeCallbacks = this.onTrackChangeCallbacks.filter(c => c !== callback);
    };
  }

  public subscribeTrackEnded(callback: TrackEndedCallback): () => void {
    this.onTrackEndedCallbacks.push(callback);
    return () => {
      this.onTrackEndedCallbacks = this.onTrackEndedCallbacks.filter(c => c !== callback);
    };
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.audio && !this.isMuted) {
      this.audio.volume = this.volume;
    }
    if (this.tuningStatic) {
      this.tuningStatic.volume = this.volume;
    }
    youtubePlayer.setVolume(this.volume * 100);
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    if (this.audio) {
      this.audio.volume = muted ? 0 : this.volume;
    }
    if (muted) this.stopTuningStatic(true);
    youtubePlayer.setMute(muted);
    if (this.currentMode === 'ondemand') {
      if (muted) {
        this.isPlaying = false;
        if (this.isYouTube) {
          youtubePlayer.pause();
        } else if (this.audio) {
          this.audio.pause();
        }
      } else if (this.onDemandTrack) {
        this.isPlaying = true;
        if (this.isYouTube) {
          youtubePlayer.play();
        } else if (this.audio && this.audio.src) {
          this.audio.play().catch(() => {});
        }
      }
    }
  }

  public play() {
    this.isPlaying = true;
    if (this.isYouTube) {
      youtubePlayer.play();
    } else if (this.audio && this.audio.src && !this.isMuted) {
      this.audio.play().catch(() => {});
    }
  }

  public pause() {
    this.isPlaying = false;
    this.stopTuningStatic(true);
    if (this.isYouTube) {
      youtubePlayer.pause();
    } else if (this.audio) {
      this.audio.pause();
    }
  }

  public seek(seconds: number) {
    if (this.isYouTube) {
      youtubePlayer.seek(seconds);
    } else if (this.audio && Number.isFinite(seconds)) {
      this.audio.currentTime = Math.max(0, seconds);
    }
  }

  public getCurrentProgress(): number {
    if (this.currentMode === 'ondemand') {
      if (this.isYouTube) {
        return Math.floor(youtubePlayer.getCurrentTime());
      }
      return Math.floor(this.audio?.currentTime || 0);
    }
    if (this.audio && Number.isFinite(this.audio.currentTime)) {
      return Math.floor(this.audio.currentTime);
    }
    if (this.currentStationId) {
      const liveState = this.calculateLiveStationPosition(this.currentStationId);
      return liveState ? Math.floor(liveState.offsetSeconds) : 0;
    }
    return 0;
  }

  /**
   * Switch to a specific Radio Station (Simulated Live FM Broadcast)
   */
  public tuneToStation(stationId: string, playStaticSFX: boolean = true) {
    this.init();
    if (!this.audio) return;

    if (playStaticSFX) {
      this.playTuningStatic();
    }

    this.currentMode = 'radio';
    this.currentStationId = stationId;
    // Tuning is a play request; muting On-Demand used to leave this false and silence every station
    this.isPlaying = true;
    this.onDemandTrack = null;
    this.isYouTube = false;
    this.radioErrorStreak = 0;
    this.clearPreload();
    youtubePlayer.pause();

    // The audio element is the single source of truth for what is on air
    const currentLiveState = this.calculateLiveStationPosition(stationId);
    if (!currentLiveState) return;

    const { track, offsetSeconds } = currentLiveState;
    this.currentRadioTrack = track;

    try {
      this.audio.src = track.url;
      const token = ++this.loadToken;

      // Seeking before metadata is loaded silently resets to 0; seek once metadata arrives
      this.audio.addEventListener('loadedmetadata', () => {
        if (token !== this.loadToken) return;
        if (Number.isFinite(offsetSeconds) && offsetSeconds > 0) {
          try {
            this.audio!.currentTime = offsetSeconds;
          } catch {
            // Stream not seekable yet; play from the start rather than desync
          }
        }
        if (this.isPlaying && !this.isMuted) {
          this.audio!.play().catch(e => {
            console.warn('Playback gesture required or stream loading:', e);
          });
        }
      }, { once: true });

      this.notifyTrackChange(stationId, track, offsetSeconds);
    } catch (e) {
      console.warn('Error loading station track stream:', e);
    }
  }

  /**
   * Play specific On-Demand track (supports both direct MP3 and YouTube Music)
   */
  public playTrack(trackUrl: string, trackMeta: RadioTrack) {
    this.init();

    this.currentMode = 'ondemand';
    this.currentStationId = 'ondemand';
    this.onDemandTrack = trackMeta;
    this.hasFiredEnded = false;
    // Picking a track is a play request; mute alone keeps it silent
    this.isPlaying = !this.isMuted;
    this.clearPreload();
    this.stopTuningStatic(true);
    this.loadToken++;

    const targetUrl = trackUrl || trackMeta.url;

    if (targetUrl && targetUrl.startsWith('youtube:')) {
      // 1. Play through YouTube Background Player
      this.isYouTube = true;
      if (this.audio) {
        this.audio.pause();
      }

      const videoId = targetUrl.replace('youtube:', '');
      youtubePlayer.init();
      youtubePlayer.loadAndPlay(videoId);
      youtubePlayer.setVolume(this.volume * 100);
      youtubePlayer.setMute(this.isMuted);
      if (this.isMuted) {
        youtubePlayer.pause();
        this.isPlaying = false;
      } else {
        this.isPlaying = true;
      }

      this.notifyTrackChange('ondemand', trackMeta, 0);
    } else if (this.audio) {
      // 2. Play through HTML5 Audio Player (MP3 Stream)
      this.isYouTube = false;
      youtubePlayer.pause();

      try {
        if (targetUrl) {
          this.audio.src = targetUrl;
          this.audio.currentTime = 0;

          if (this.isPlaying && !this.isMuted) {
            this.audio.play().catch(e => {
              console.warn('OnDemand playback error:', e);
            });
          }
        }

        this.notifyTrackChange('ondemand', trackMeta, 0);
      } catch (e) {
        console.warn('Error playing ondemand track:', e);
      }
    }
  }

  /**
   * Advances to next track on the station in live radio mode
   */
  private advanceStationTrack(stationId: string) {
    const nextTrack = this.getNextStationTrack(stationId);
    if (!nextTrack || !this.audio) return;

    this.currentRadioTrack = nextTrack;
    this.loadToken++;
    try {
      if (this.nextAudio && this.preloadedUrl === nextTrack.url && !this.nextAudio.error) {
        // Swap in the element that already buffered this track
        [this.audio, this.nextAudio] = [this.nextAudio, this.audio];
        this.audio.volume = this.isMuted ? 0 : this.volume;
        this.clearPreload();
      } else {
        this.clearPreload();
        this.audio.src = nextTrack.url;
      }
      if (this.isPlaying && !this.isMuted) {
        this.audio.play().catch(e => {
          console.warn('Radio track advance playback error:', e);
        });
      }
      this.notifyTrackChange(stationId, nextTrack, 0);
    } catch (e) {
      console.warn('Error advancing station track stream:', e);
    }
  }

  private getStationTracks(stationId: string): RadioTrack[] {
    const manifestObj = radioManifest as Record<string, RadioTrack[]>;
    const gta4Obj = GTA4_MANIFEST as Record<string, RadioTrack[]>;
    return manifestObj[stationId] ?? gta4Obj[stationId] ?? [];
  }

  /** Track after the one actually playing, wrapping at the end of the station */
  private getNextStationTrack(stationId: string): RadioTrack | null {
    const tracks = this.getStationTracks(stationId);
    if (tracks.length === 0) return null;
    const currentIndex = this.currentRadioTrack
      ? tracks.findIndex(t => t.filename === this.currentRadioTrack!.filename)
      : -1;
    return tracks[(currentIndex + 1 + tracks.length) % tracks.length];
  }

  /** Buffer the next radio track in the idle element during the last seconds of the current one */
  private preloadNextStationTrack() {
    if (!this.nextAudio || !this.currentStationId) return;
    const nextTrack = this.getNextStationTrack(this.currentStationId);
    if (!nextTrack || this.preloadedUrl === nextTrack.url) return;
    this.preloadedUrl = nextTrack.url;
    this.nextAudio.src = nextTrack.url;
  }

  private clearPreload() {
    if (!this.nextAudio || this.preloadedUrl === null) return;
    this.preloadedUrl = null;
    this.nextAudio.removeAttribute('src');
    this.nextAudio.load();
  }

  /**
   * Computes the live radio position based on elapsed time
   * so stations progress continuously in real-time
   */
  public calculateLiveStationPosition(stationId: string): { track: RadioTrack; offsetSeconds: number; trackIndex: number } | null {
    const tracks = this.getStationTracks(stationId);

    const totalCycleSeconds = tracks.reduce((acc, t) => acc + (t.duration || 240), 0);
    if (totalCycleSeconds === 0) return null;

    const elapsedTotalSeconds = Math.floor((Date.now() - this.baseEpoch) / 1000);
    const cyclePositionSeconds = elapsedTotalSeconds % totalCycleSeconds;

    let accumulated = 0;
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      const dur = t.duration || 240;
      if (accumulated + dur > cyclePositionSeconds) {
        const offsetSeconds = Math.max(0, cyclePositionSeconds - accumulated);
        return {
          track: t,
          offsetSeconds,
          trackIndex: i
        };
      }
      accumulated += dur;
    }

    return {
      track: tracks[0],
      offsetSeconds: 0,
      trackIndex: 0
    };
  }

  private tickProgress() {
    // 1. In ON DEMAND Mode:
    if (this.currentMode === 'ondemand') {
      if (this.isYouTube) {
        const curSecs = youtubePlayer.getCurrentTime();
        if (this.onDemandTrack) {
          this.notifyTrackChange('ondemand', this.onDemandTrack, curSecs);
        }
      } else if (this.audio && this.onDemandTrack) {
        const currentSecs = Math.floor(this.audio.currentTime || 0);
        this.notifyTrackChange('ondemand', this.onDemandTrack, currentSecs);
      }
      return;
    }

    // 2. In RADIO Mode: report the track the audio element is actually playing
    if (!this.audio || !this.currentStationId) return;
    if (this.currentRadioTrack) {
      this.notifyTrackChange(this.currentStationId, this.currentRadioTrack, Math.floor(this.audio.currentTime || 0));
    } else {
      const liveState = this.calculateLiveStationPosition(this.currentStationId);
      if (liveState) {
        this.notifyTrackChange(this.currentStationId, liveState.track, Math.floor(liveState.offsetSeconds));
      }
    }
  }

  private notifyTrackChange(stationId: string, track: RadioTrack, progress: number) {
    for (const cb of this.onTrackChangeCallbacks) {
      cb(stationId, track, progress);
    }
  }

  /**
   * Station-switch static: starts at a random point of the recording and
   * keeps looping while the new station loads, like the in-game radio
   */
  public playTuningStatic() {
    const sfx = this.tuningStatic;
    if (!sfx || this.isMuted || !this.isPlaying) return;
    this.cancelTuningStop();
    // Safety cap in case the station never starts (offline, autoplay block)
    this.tuningStopTimer = window.setTimeout(() => this.stopTuningStatic(true), MAX_TUNING_STATIC_MS);
    if (!sfx.paused) return;
    if (sfx.duration > 0) sfx.currentTime = Math.random() * sfx.duration;
    sfx.volume = this.volume;
    this.tuningStartedAt = performance.now();
    sfx.play().catch(() => {});
  }

  private stopTuningStatic(immediate = false) {
    const sfx = this.tuningStatic;
    if (!sfx || sfx.paused) return;
    this.cancelTuningStop();
    const wait = immediate ? 0 : Math.max(0, MIN_TUNING_STATIC_MS - (performance.now() - this.tuningStartedAt));
    this.tuningStopTimer = window.setTimeout(() => {
      this.tuningStopTimer = null;
      sfx.pause();
    }, wait);
  }

  private cancelTuningStop() {
    if (this.tuningStopTimer !== null) {
      window.clearTimeout(this.tuningStopTimer);
      this.tuningStopTimer = null;
    }
  }
}

export const radioPlayer = new RadioPlayer();
