import { useSyncExternalStore } from 'react';

const base = '/lucidverse/audio/';
// Keep the full-length PCM originals for browsers without AAC support.
const webAudio = typeof Audio !== 'undefined' && new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"');
const loopTheme = webAudio ? 'deep-purple-aura-loop.m4a' : 'deep-purple-aura-loop.wav';
const neonSample = webAudio ? 'neon-atmosphere.m4a' : 'neon-atmosphere.wav';
const accents = {
  teleport: [webAudio ? 'teleport.m4a' : 'teleport.wav', .44, 6.75],
  flight: [webAudio ? 'planet-flight.m4a' : 'planet-flight.wav', .34, 1.9],
  panel: ['hud-open.wav', .20, .65],
} as const;
type Accent = keyof typeof accents;
const defaults = { enabled: true, volume: 50, sfxVolume: 50 };
type Preferences = typeof defaults;
function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem('lucidverse-sound') ?? '{}');
    return { enabled: typeof saved?.enabled === 'boolean' ? saved.enabled : defaults.enabled, volume: Number.isFinite(saved?.volume)
      ? Math.max(0, Math.min(100, saved.volume)) : defaults.volume,
      sfxVolume: Number.isFinite(saved?.sfxVolume) ? Math.max(0, Math.min(100, saved.sfxVolume)) : defaults.sfxVolume };
  } catch { return defaults; }
}

let preferences = readPreferences();
let musicPlaying = false;
let introFilmPlaying = false;
const marketingTheme = 'dream-control-ascension.mp3';
const universeTheme = 'cosmic-supershift.mp3';
export function isMusicPlaying() { return musicPlaying; }
const listeners = new Set<() => void>();
export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useSoundPreferences() {
  return useSyncExternalStore(subscribeSound, () => preferences, () => defaults);
}

function createMixer() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const musicBus = ctx.createGain();
  const effectsBus = ctx.createGain();
  musicBus.gain.value = effectsBus.gain.value = 0;
  // The intro envelope sits after both channels and their reverb tails.
  const introGate=ctx.createGain();
  introGate.gain.value = introFilmPlaying ? 0 : 1;
  musicBus.connect(introGate);
  effectsBus.connect(introGate);
  introGate.connect(master);
  // A short, damped stereo tail for transitions. Keep frequent hover cues dry.
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * .48), ctx.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel);
    let filtered = 0;
    for (let i = 0; i < samples.length; i++) {
      filtered = .82 * filtered + .18 * (Math.random() * 2 - 1);
      samples[i] = filtered * Math.exp(-7 * i / samples.length);
    }
  }
  room.buffer = impulse;
  const roomLevel = ctx.createGain();
  roomLevel.gain.value = .12;
  room.connect(roomLevel).connect(effectsBus);

  // Keep the digital texture running independently of the music and cursor events.
  const neonTone = ctx.createBiquadFilter(), neonLevel = ctx.createGain();
  let neonFade: GainNode | undefined;
  neonTone.type = 'lowpass';
  neonTone.Q.value = .45;
  neonLevel.connect(effectsBus);
  neonTone.connect(neonLevel);
  let neonSource: AudioBufferSourceNode | undefined;
  const hoverBuffers = new Map<string, Promise<AudioBuffer>>();
  let playingHover = '';
  function hoverSample(file:string) {
    let buffer=hoverBuffers.get(file);
    if(!buffer){
      buffer=load(file);
      hoverBuffers.set(file,buffer);
      void buffer.catch(()=>hoverBuffers.delete(file));
    }
    return buffer;
  }
  function syncNeon() {
    const at = ctx.currentTime;
    const file = !preferences.enabled || !preferences.sfxVolume || document.hidden ? ''
      : hoveringGold ? 'gold.m4a' : hoveringMagma ? 'magma.wav' : hoveringNeonSun ? neonSample : '';
    if (playingHover !== file || !file) {
      playingHover = file;
      const old = neonSource;
      if (old) {
        const fade = neonFade;
        neonFade = undefined;
        fade?.gain.setTargetAtTime(0,at,.035);
        if(old.buffer) old.stop(at+.5);
        old.onended = () => { old.disconnect(); fade?.disconnect(); };
        neonSource = undefined;
      }
    }
    if (!file || neonSource) return;
    const neonBuffer=hoverSample(file);
    const source = neonSource = ctx.createBufferSource();
    void neonBuffer.then(buffer=>{
      if (neonSource!==source) return;
      const start = ctx.currentTime;
      source.buffer=buffer;
      // C major harp: F major over Cosmic Supershift (D minor), D-flat for marketing.
      if (hoveringGold) source.detune.value = marketingEntry ? 100 : 500;
      source.loop=true;
      neonFade = ctx.createGain();
      source.connect(neonFade).connect(neonTone);
      neonTone.frequency.setValueAtTime(hoveringGold ? 900 : 1650,start);
      neonLevel.gain.setValueAtTime(hoveringGold ? .16 : file === 'magma.wav' ? .19 : .032,start);
      neonFade.gain.setValueAtTime(0,start);
      neonFade.gain.setTargetAtTime(1,start,.075);
      source.start(0, hoveringGold ? .65 : 0);
    }).catch(()=>{if(neonSource===source)neonSource=undefined;});
  }
  // A continuous stroke controls one voice. Leave its short tail in the SFX mix.
  const waveTone=ctx.createBiquadFilter(), waveLevel=ctx.createGain();
  waveTone.type='lowpass';
  waveTone.Q.value=.55;
  waveLevel.gain.value=0;
  waveTone.connect(waveLevel).connect(effectsBus);
  let waveBuffer:Promise<AudioBuffer>|undefined;
  let waveSource:AudioBufferSourceNode|undefined;
  let waveTimer=0;
  function fadeWave(){
    window.clearTimeout(waveTimer);
    waveLevel.gain.setTargetAtTime(0,ctx.currentTime,.065);
    waveTone.frequency.setTargetAtTime(280,ctx.currentTime,.08);
    waveTimer=window.setTimeout(()=>{
      if(waveSource?.buffer)waveSource.stop();
      waveSource?.disconnect();
      waveSource=undefined;
    },450);
  }
  function outfitWave(speed:number){
    if(speed<=0 || !preferences.enabled || !preferences.sfxVolume || document.hidden || ctx.state!=='running'){
      if(waveSource)fadeWave();
      return;
    }
    if(!waveSource){
      waveBuffer ??= load('cosmic-waves.m4a');
      const source=waveSource=ctx.createBufferSource();
      source.connect(waveTone);
      void waveBuffer.then(buffer=>{
        if(source!==waveSource)return;
        source.buffer=buffer;
        source.loop=true;
        source.start();
      }).catch(()=>{source.disconnect();waveBuffer=undefined;if(waveSource===source)waveSource=undefined;});
    }
    const now=ctx.currentTime;
    waveTone.frequency.setTargetAtTime(280*Math.pow(12,speed),now,.048);
    waveLevel.gain.setTargetAtTime(.055+.105*speed,now,.038);
    window.clearTimeout(waveTimer);
    waveTimer=window.setTimeout(fadeWave,100);
  }
  let lastClick = -Infinity;
  let alternateClick = false;
  function clickCue() {
    if (!preferences.enabled || !preferences.sfxVolume || document.hidden || ctx.state !== 'running') return;
    const at = ctx.currentTime;
    if (at - lastClick < .09) return;
    lastClick = at;
    alternateClick = !alternateClick;
    const note = ctx.createOscillator(), envelope = ctx.createGain();
    const length = alternateClick ? .105 : .085;
    note.frequency.setValueAtTime(alternateClick ? 525 : 690, at);
    note.frequency.exponentialRampToValueAtTime(alternateClick ? 205 : 245, at + length);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(.038, at + (alternateClick ? .009 : .004));
    envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
    note.connect(envelope).connect(effectsBus);
    envelope.connect(room);
    note.onended = () => { note.disconnect(); envelope.disconnect(); };
    note.start(at); note.stop(at + length);
  }
  const musicTone = ctx.createBiquadFilter(), waterTone = ctx.createBiquadFilter();
  musicTone.type = waterTone.type = 'lowpass';
  musicTone.Q.value = waterTone.Q.value = .55;
  const bed = ctx.createGain();
  const cursorTone = ctx.createBiquadFilter();
  const idleCutoff = 470;
  cursorTone.type = 'lowpass';
  cursorTone.Q.value = .78;
  cursorTone.frequency.value = idleCutoff;
  const tremolo = ctx.createGain();
  const pulse = ctx.createOscillator(), pulseDepth = ctx.createGain();
  pulseDepth.gain.value = 0;
  pulse.frequency.value = 3;
  pulse.connect(pulseDepth).connect(tremolo.gain);
  pulse.start();
  musicTone.connect(cursorTone).connect(tremolo).connect(bed).connect(musicBus);

  // A parallel, gently modulated tap adds comb filtering only while moving.
  const delay = ctx.createDelay(.02), shimmer = ctx.createGain();
  const lfo = ctx.createOscillator(), sweep = ctx.createGain();
  delay.delayTime.value = .0032;
  sweep.gain.value = .0011;
  lfo.frequency.value = .32;
  shimmer.gain.value = 0;
  lfo.connect(sweep).connect(delay.delayTime);
  cursorTone.connect(delay).connect(shimmer).connect(tremolo);
  lfo.start();

  const rumble = ctx.createOscillator(), rumbleLevel = ctx.createGain();
  // A low fundamental with just enough second harmonic for smaller speakers.
  rumble.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(3), new Float32Array([0, 1, .21])));
  rumble.frequency.value = 48;
  rumbleLevel.gain.value = 0;
  const rumblePan = ctx.createStereoPanner();
  rumble.connect(rumbleLevel).connect(rumblePan).connect(effectsBus);
  rumblePan.connect(room);
  rumble.start();
  const glimmer = ctx.createOscillator(), glimmerLevel = ctx.createGain();
  glimmer.frequency.value = 415.3;
  glimmerLevel.gain.value = 0;
  glimmer.connect(glimmerLevel).connect(rumblePan);
  glimmer.start();

  function setCursorSound(speed: number, particles = false, pan?: number) {
    const at = ctx.currentTime;
    const active = preferences.enabled && ctx.state === 'running' && !document.hidden;
    const energy = active ? speed : 0;
    const smooth = energy ? .075 : .34;
    if (neonSource) {
      const motion = Math.sqrt(energy);
      neonTone.frequency.setTargetAtTime(hoveringGold ? 800 + 9000 * motion : 1650 + 4200 * motion, at, smooth);
      neonLevel.gain.setTargetAtTime(hoveringGold ? .14 + .14 * motion : hoveringMagma ? .19 + .12 * motion : .032 + .036 * motion, at, smooth);
    }
    const rest = idleCutoff;
    cursorTone.frequency.setTargetAtTime(rest * Math.pow(15800 / rest, Math.pow(energy,.41)), at, smooth);
    const depth = .085 * Math.min(1, energy);
    tremolo.gain.setTargetAtTime(1 - depth, at, smooth);
    pulseDepth.gain.setTargetAtTime(depth, at, smooth);
    pulse.frequency.setTargetAtTime(3 + 2 * Math.min(1, energy), at, .15);
    shimmer.gain.setTargetAtTime(.14 * energy, at, smooth);
    if (particles && pan !== undefined) rumblePan.pan.setTargetAtTime(pan * .84, at, .11);
    rumble.frequency.setTargetAtTime(48 + 8 * energy, at, .11);
    const gliding = document.documentElement.hasAttribute('data-logo-cursor') && !audioSpotlight && !narrating && pan !== undefined;
    glimmerLevel.gain.setTargetAtTime(gliding ? .006 * energy : 0, at, gliding ? .12 : .22);
    rumbleLevel.gain.setTargetAtTime(particles && !audioSpotlight && !narrating ? .025 * energy * energy : 0, at, energy ? .09 : .21);
  }
  function createDeck(theme: string) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = base + theme;
    audio.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(audio).connect(gain).connect(musicTone);
    return { audio, gain };
  }
  const decks = new Map<string, ReturnType<typeof createDeck>>();
  let requested: string | undefined;
  let generation = 0;
  let cleanup: number | undefined;
  const shoreLevel = ctx.createGain();
  shoreLevel.gain.value = 0;
  shoreLevel.connect(waterTone).connect(effectsBus);

  let shore: AudioBufferSourceNode | undefined;
  let shoreBuffer: AudioBuffer | undefined, splashBuffer: AudioBuffer | undefined;
  let loading: Promise<void> | undefined;
  async function load(name: string) {
    const res = await fetch(base + name);
    if (!res.ok) throw new Error('Unable to load lagoon audio');
    return ctx.decodeAudioData(await res.arrayBuffer());
  }
  const samples = new Map<Accent, Promise<AudioBuffer>>();
  function sample(kind: Accent) {
    let entry = samples.get(kind);
    if (!entry) {
      entry = load(accents[kind][0]);
      samples.set(kind, entry);
      void entry.catch(() => samples.delete(kind));
    }
    return entry;
  }
  async function accent(kind: Accent, closing = false, signal?: AbortSignal, strength = 1, portal?: 'in'|'out') {
    if (!preferences.enabled || !preferences.sfxVolume || document.hidden) return;
    const requested = performance.now();
    try {
      // A HUD click may be the first gesture that unlocks audio on a deep link.
      const [buffer] = await Promise.all([sample(kind), portal && ctx.state==='suspended' ? ctx.resume() : undefined]);
      if (signal?.aborted || performance.now() - requested > 350 || ctx.state !== 'running' || document.hidden || !preferences.enabled || !preferences.sfxVolume) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const [, baseLevel, limit] = accents[kind];
      const level = baseLevel * strength;
      // Land the 1.45s transient on the quick dissolve or the first visible frame.
      const offset = portal==='out' ? 1.05 : portal==='in' ? 1.36 : 0;
      const at = ctx.currentTime, duration = Math.min(buffer.duration-offset, portal==='out' ? .74 : portal==='in' ? 1.12 : closing ? .32 : limit);
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + .018);
      gain.gain.setValueAtTime(level, at + duration * (portal ? .3 : .73));
      gain.gain.linearRampToValueAtTime(0, at + duration);
      const filter=closing ? ctx.createBiquadFilter() : null;
      if(filter){
        filter.type='lowpass';filter.Q.value=.7;
        filter.frequency.setValueAtTime(4200,at);
        filter.frequency.exponentialRampToValueAtTime(210,at+duration);
        source.connect(filter).connect(gain);
      } else source.connect(gain);
      gain.connect(effectsBus);
      gain.connect(room);
      const cancel = () => source.stop();
      signal?.addEventListener('abort',cancel,{once:true});
      source.onended = () => { signal?.removeEventListener('abort',cancel); source.disconnect(); filter?.disconnect(); gain.disconnect(); };
      source.start(at, offset, duration);
      const output = ctx.getOutputTimestamp?.();
      return output && output.performanceTime > 0
        ? output.performanceTime + (at-output.contextTime)*1000
        : performance.now() + (ctx.outputLatency || 0)*1000;
    } catch { /* The visual gesture can complete without audio. */ }
  }
  if(document.querySelector('#studio-intro')){
    void Promise.allSettled([sample('teleport'),hoverSample('magma.wav'),hoverSample('gold.m4a'),hoverSample(neonSample)])
      .then(()=>document.documentElement.setAttribute('data-orbit-audio-ready',''));
  }else if(location.pathname.startsWith('/production'))void hoverSample('magma.wav').catch(()=>{});
  for (const kind of Object.keys(accents) as Accent[]) void sample(kind).catch(() => {});
  let unfold: AudioBuffer | undefined;
  let loadingUnfold = false;
  function warmOrbitSounds() {
    if (unfold || loadingUnfold) return;
    loadingUnfold = true;
    void load('card-unfold.wav').then(buffer => { unfold = buffer; })
      .catch(() => {}).finally(() => { loadingUnfold = false; });
  }
  let lastPop = -Infinity, lastWhoosh = -Infinity;
  let alternatePop = false;
  function orbitCue(kind: 'pop' | 'unfold' | 'fold') {
    if (!preferences.enabled || !preferences.sfxVolume || document.hidden || ctx.state !== 'running') return;
    const at = ctx.currentTime;
    if (kind === 'unfold') {
      if (!unfold || at - lastWhoosh < .36) return;
      lastWhoosh = at;
      const sweep = ctx.createBufferSource(), gain = ctx.createGain();
      sweep.buffer = unfold;
      gain.gain.value = .30;
      sweep.connect(gain).connect(effectsBus);
      gain.connect(room);
      sweep.onended = () => { sweep.disconnect(); gain.disconnect(); };
      sweep.start();
      return;
    }
    if (at - lastPop < .14) return;
    lastPop = at;
    if (kind === 'pop') alternatePop = !alternatePop;
    const roundPop = kind === 'pop' && alternatePop;
    const note = ctx.createOscillator(), gain = ctx.createGain();
    note.frequency.setValueAtTime(kind === 'fold' ? 205 : roundPop ? 330 : 420, at);
    note.frequency.exponentialRampToValueAtTime(kind === 'fold' ? 95 : roundPop ? 145 : 175, at + (roundPop ? .075 : .095));
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(kind === 'fold' ? .065 : .125, at + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, at + .135);
    note.connect(gain).connect(effectsBus);
    note.onended = () => { note.disconnect(); gain.disconnect(); };
    note.start(at); note.stop(at + .14);
  }
  function mix() {
    syncNeon();
    const at = ctx.currentTime;
    bed.gain.setTargetAtTime(audioSpotlight ? 0 : narrating ? .085 : .32, at, audioSpotlight ? .18 : .65);
    master.gain.setTargetAtTime(preferences.enabled ? 1 : 0, at, .07);
    musicBus.gain.setTargetAtTime(journeyLevel(preferences.volume), at, marketingEntry ? .65 : .07);
    effectsBus.gain.setTargetAtTime(journeyLevel(preferences.sfxVolume), at, marketingEntry ? .65 : .07);
    musicTone.frequency.setTargetAtTime(17500 * Math.pow(.16, underwater), at, .18);
    waterTone.frequency.setTargetAtTime(14500 * Math.pow(.042, underwater), at, .11);
    shoreLevel.gain.setTargetAtTime(waterLevel * (.73 - .22 * underwater), at, .16);
    if (!onLagoon) {
      shore?.stop(); shore?.disconnect(); shore = undefined;
    } else if (preferences.enabled && shoreBuffer && !shore) {
      shore = ctx.createBufferSource();
      shore.buffer = shoreBuffer; shore.loop = true;
      shore.connect(shoreLevel); shore.start();
    } else if (preferences.enabled && !shoreBuffer && !loading) {
      loading = Promise.all([load('lagoon-shore.m4a'), load('stone-splash.m4a')])
        .then(([bed, hit]) => { shoreBuffer = bed; splashBuffer = hit; mix(); })
        .catch(() => {}).finally(() => { loading = undefined; });
    }
  }
  // Unlock the same media element on the Enter gesture that will play at the
  // reveal. Safari grants media playback to individual elements.
  let priming: HTMLAudioElement | undefined;
  function primeUniverse() {
    if (!preferences.enabled || document.hidden) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    let incoming = decks.get(universeTheme);
    if (!incoming) {
      incoming = createDeck(universeTheme);
      decks.set(universeTheme, incoming);
    }
    const audio = incoming.audio;
    if (priming === audio) return;
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) audio.currentTime = 0;
    priming = audio;
    audio.muted = true;
    void audio.play().then(() => {
      if (introFilmPlaying) {
        audio.pause();
        audio.currentTime = 0;
      }
    }).catch(() => { if (priming === audio) priming = undefined; });
  }
  // Stop every theme, including both sides of a crossfade, without suspending
  // the Web Audio context used by the preview. Keep each deck's playhead.
  function pauseMusic() {
    ++generation;
    requested = undefined;
    window.clearTimeout(cleanup);
    const at = ctx.currentTime;
    for (const deck of decks.values()) {
      deck.audio.pause();
      deck.gain.gain.cancelScheduledValues(at);
      deck.gain.gain.setValueAtTime(0, at);
    }
    musicPlaying = false;
    window.dispatchEvent(new Event('lucid-music-state'));
  }
  let filmFadeTimer: number | undefined;
  function quietForFilm() {
    // Keep video.play() in the original gesture. Fade only the site mix.
    const at = ctx.currentTime;
    const end = at + .55;
    const cutoff = musicTone.frequency;
    for (const param of [introGate.gain, cutoff]) {
      const current = param.value;
      param.cancelScheduledValues(at);
      param.setValueAtTime(current, at);
    }
    cutoff.exponentialRampToValueAtTime(260, at + .45);
    introGate.gain.linearRampToValueAtTime(0, end);
    priming = undefined;
    window.clearTimeout(filmFadeTimer);
    filmFadeTimer = window.setTimeout(pauseMusic, 600);
  }
  function openAfterFilm() {
    window.clearTimeout(filmFadeTimer);
    introGate.gain.cancelScheduledValues(ctx.currentTime);
    musicTone.frequency.cancelScheduledValues(ctx.currentTime);
    for (const deck of decks.values()) deck.audio.muted = false;
    priming = undefined;
    introGate.gain.setTargetAtTime(1, ctx.currentTime, .035);
  }
  function play() {
    if (document.hidden || !preferences.enabled) return;
    if (introFilmPlaying) { primeUniverse(); return; }
    mix();
    // Gestures, tab changes and volume changes all call play(), even when
    // a player owns the sound. Only unlock the context in that case.
    if (audioSpotlight) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      return;
    }
    if (requested === desiredTheme && ctx.state === 'running' && !decks.get(desiredTheme)?.audio.paused) return;
    const theme = desiredTheme;
    requested = theme;
    const ticket = ++generation;
    window.clearTimeout(cleanup);
    let incoming = decks.get(theme);
    if (!incoming) {
      incoming = createDeck(theme);
      decks.set(theme, incoming);
    }
    const resume = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    void Promise.all([resume, incoming.audio.play()]).then(() => {
      if (ticket !== generation) return;
      musicPlaying = true;
      window.dispatchEvent(new Event('lucid-music-state'));
      const at = ctx.currentTime;
      for (const [name, deck] of decks) {
        deck.gain.gain.setTargetAtTime(name === theme ? 1 : 0, at, name === theme ? (name === loopTheme ? 1.3 : .75) : 1.05);
      }
      cleanup = window.setTimeout(() => {
        if (ticket !== generation) return;
        for (const [name, deck] of decks) {
          if (name !== theme) deck.audio.pause();
        }
      }, 5000);
    }).catch(() => {
      if (ticket === generation) requested = undefined;
    });
  }
  function switchTheme() {
    play();
  }
  function pause() {
    syncNeon();
    setCursorSound(0);
    pauseMusic();
    if (ctx.state !== 'closed') void ctx.suspend().catch(() => {});
  }
  function splash() {
    if (!splashBuffer || !preferences.enabled || ctx.state !== 'running' || document.hidden) return;
    const source = ctx.createBufferSource();
    source.buffer = splashBuffer; source.connect(waterTone); source.connect(room); source.start();
    source.onended = () => source.disconnect();
  }
  function preview(file: string, finished?: (failed?:boolean) => void, onMeter?: (meter:AnalyserNode, endsAt:number)=>void) {
    const controller = new AbortController();
    const gain = ctx.createGain();
    let source: AudioBufferSourceNode | undefined;
    gain.gain.value = 0;
    const meter = onMeter ? ctx.createAnalyser() : undefined;
    if (meter) {
      meter.fftSize = 2048;
      meter.smoothingTimeConstant = .68;
      meter.minDecibels = -90;
      meter.maxDecibels = -16;
      gain.connect(meter).connect(musicBus);
    } else gain.connect(musicBus);
    void fetch(base + file, {signal: controller.signal}).then(async res => {
      if (!res.ok) throw Error('Audio preview unavailable');
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      if (controller.signal.aborted) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + .5);
      source.onended = () => { if (!controller.signal.aborted) finished?.(); };
      source.start();
      if (meter) onMeter?.(meter, ctx.currentTime + buffer.duration);
    }).catch(() => { if (!controller.signal.aborted) finished?.(true); });
    return () => {
      controller.abort();
      if (!source) { gain.disconnect(); meter?.disconnect(); return; }
      const at = ctx.currentTime;
      if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(at);
      else {
        const level = gain.gain.value;
        gain.gain.cancelScheduledValues(at);
        gain.gain.setValueAtTime(level, at);
      }
      gain.gain.linearRampToValueAtTime(0, at + .18);
      source.stop(at + .2);
      window.setTimeout(() => { source?.disconnect(); gain.disconnect(); meter?.disconnect(); }, 230);
    };
  }
  return { outfitWave, syncNeon, quietForFilm, openAfterFilm, play, pause, pauseMusic, mix, splash, preview, switchTheme, warmOrbitSounds, orbitCue, clickCue, accent, setCursorSound };
}

let mixer: ReturnType<typeof createMixer> | undefined;
function homeTheme() {
  const intro = document.querySelector('#studio-intro');
  return intro && !intro.hasAttribute('data-ink-released') ? loopTheme : universeTheme;
}
let desiredTheme = homeTheme();
let hoveringNeonSun = false;
let hoveringMagma = false;
let hoveringGold = false;
export function setOverviewHover(world?: string) {
  const magma = world === 'production', neon = world === 'websites';
  const gold = world === 'marketing';
  if (hoveringGold === gold && hoveringMagma === magma && hoveringNeonSun === neon) return;
  hoveringGold = gold;
  hoveringMagma = magma;
  hoveringNeonSun = neon;
  mixer?.syncNeon();
}
export function setNeonSunHover(active: boolean) {
  if (hoveringNeonSun === active) return;
  hoveringNeonSun = active;
  mixer?.syncNeon();
}
let onGalleryPlanet = false;
function trackCursorSound() {
  let previous: PointerEvent | undefined;
  let release: number | undefined;
  function move(event: PointerEvent) {
    if (!event.isPrimary) return;
    const last = previous;
    previous = event;
    if (!last || !mixer || document.hidden) return;
    const elapsed = event.timeStamp - last.timeStamp;
    if (elapsed < 1 || elapsed > 180) return;
    const pixelsPerMs = Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) / elapsed;
    const intro = event.target instanceof Element && !!event.target.closest('#studio-intro:not(.playing)');
    const particles = intro || (event.target instanceof Element && !!event.target.closest('.lv-stage:not([data-still]), .web-tour:not([data-quiet])'));
    mixer.setCursorSound(Math.min(1, pixelsPerMs / (intro ? .95 : 1.8)), particles, Math.max(-1, Math.min(1, event.clientX / window.innerWidth * 2 - 1)));
    window.clearTimeout(release);
    release = window.setTimeout(reset, 95);
  }
  let lastWheel = -Infinity;
  function wheel(event:WheelEvent) {
    if (!mixer || document.hidden) return;
    const dt=Math.max(12,Math.min(50,event.timeStamp-lastWheel));
    lastWheel=event.timeStamp;
    const unit=event.deltaMode===1 ? 16 : event.deltaMode===2 ? innerHeight : 1;
    const speed=Math.hypot(event.deltaX,event.deltaY)*unit/dt;
    if(!speed)return;
    mixer.setCursorSound(Math.min(1,speed/2.5));
    window.clearTimeout(release);
    release=window.setTimeout(reset,145);
  }
  window.addEventListener('wheel',wheel,{passive:true,capture:true});
  function reset() { window.clearTimeout(release); previous = undefined; mixer?.setCursorSound(0); }
  window.addEventListener('pointermove', move, {passive:true});
  document.documentElement.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('pointerup', reset);
  window.addEventListener('pointercancel', reset);
  return () => {
    window.removeEventListener('wheel',wheel,true);
    window.removeEventListener('pointermove', move);
    document.documentElement.removeEventListener('pointerleave', reset);
    window.removeEventListener('blur', reset);
    window.removeEventListener('pointerup', reset);
    window.removeEventListener('pointercancel', reset);
    reset();
  };
}
export function selectSiteTheme(path: string) {
  if (path.replace(/\/$/, '') === '/portfolio/marketing') beginMarketingSound();
  else if (marketingEntry) { marketingEntry = false; waterRise = 0; mixer?.mix(); }
  onGalleryPlanet = /^\/portfolio\/(photography|film|audio)\/?$/.test(path);
  if (onGalleryPlanet && preferences.enabled) mixer?.warmOrbitSounds();
  const route = path.replace(/\/$/, '');
  if (route !== '/websites') setNeonSunHover(false);
  const next = marketingEntry ? marketingTheme : route === '/portfolio/audio' ? 'ultimate-control.mp3' : route === '/portfolio/photography'
    ? 'dream-incubation-waves.mp3' : route === '' ? homeTheme() : 'cosmic-supershift.mp3';
  if (desiredTheme !== next) {
    desiredTheme = next;
    mixer?.switchTheme();
  }

}
let audioSpotlight = 0;
let onLagoon = false, waterLevel = 0, underwater = 0;
let marketingEntry = false, waterRise = 0;
export function journeyLevel(percent: number) {
  return Math.min(1, percent / 100 * (marketingEntry ? 1 + waterRise : 1));
}
export function beginMarketingSound() {
  if (marketingEntry) return;
  marketingEntry = true;
  waterRise = 0;
  if (desiredTheme !== marketingTheme) {
    desiredTheme = marketingTheme;
    mixer?.switchTheme();
  }
  wake();
}
function wake() {
  if (!preferences.enabled || document.hidden || !window.AudioContext) return;
  mixer ??= createMixer();
  mixer.play();
  if (onGalleryPlanet) mixer.warmOrbitSounds();
}
let beforeCall:number|undefined;
export function callMusic(active:boolean) {
  if(active){
    if(beforeCall!==undefined)return;
    beforeCall=preferences.volume;
    setSoundPreferences({volume:0});
  }else if(beforeCall!==undefined){
    const volume=beforeCall;
    beforeCall=undefined;
    setSoundPreferences({volume});
  }
}
export function setSoundPreferences(change: Partial<Preferences>) {
  preferences = { ...preferences, ...change };
  try { localStorage.setItem('lucidverse-sound', JSON.stringify({...preferences,volume:beforeCall??preferences.volume})); } catch {}
  if (preferences.enabled) wake();
  else { mixer?.mix(); mixer?.pause(); }
  listeners.forEach(listener => listener());
}
export function connectSiteSound() {
  const disconnectCursor = trackCursorSound();
  const visibility = () => { if (document.hidden) mixer?.pause(); else if (mixer) wake(); };
  const click = (event: MouseEvent) => {
    const control = event.target instanceof Element
      ? event.target.closest('button, a[href], [role="button"], input[type="submit"]') : null;
    if (!control && event.detail > 0 && !introFilmPlaying && document.documentElement.hasAttribute('data-logo-cursor')) mixer?.clickCue();
    if (introFilmPlaying || !control || control.matches('.enter-lucidverse, :disabled, [aria-disabled="true"]')) return;
    if (control.matches('a[href="/portfolio/marketing"]') && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) beginMarketingSound();
    if (!control.matches('[data-flight-link], .lv-destination')) mixer?.clickCue();
  };
  document.addEventListener('click', click, true);
  const portal = (event:Event) => {
    const direction=(event as CustomEvent).detail;
    if (!introFilmPlaying && (direction==='in'||direction==='out'))
      void mixer?.accent('teleport',false,undefined,.78,direction);
  };
  window.addEventListener('lucid-portal',portal);
  let lastActionHover = -Infinity;
  const hoverEnter = (event: PointerEvent | FocusEvent) => {
    const button = event.target instanceof Element && event.target.closest('.enter-lucidverse, .lucid-action');
    if (!button || introFilmPlaying || button.matches(':disabled, [aria-disabled="true"], [inert]')) return;
    if (event.relatedTarget instanceof Node && button.contains(event.relatedTarget)) return;
    if (button.matches('.enter-lucidverse')) {
      mixer?.accent('panel');
      return;
    }
    // A tap or focus caused by a mouse click already gets the click cue.
    if (event instanceof PointerEvent ? event.pointerType === 'touch' : !button.matches(':focus-visible')) return;
    const now = performance.now();
    if (now - lastActionHover < 240) return;
    lastActionHover = now;
    mixer?.accent('panel', false, undefined, .6);
  };
  document.addEventListener('pointerover', hoverEnter);
  document.addEventListener('focusin', hoverEnter);

  let unbindFilm = () => {};
  const enter = (event: Event) => {
    const video = (event as CustomEvent<{video?: HTMLVideoElement}>).detail?.video;
    if (!video) return;
    unbindFilm();
    const updateFilmLevel = () => {
      video.muted = !preferences.enabled || preferences.volume === 0;
      video.volume = preferences.volume / 100;
    };
    updateFilmLevel();
    const unsubscribe = subscribeSound(updateFilmLevel);
    const finished = () => unbindFilm();
    unbindFilm = () => {
      unsubscribe();
      video.removeEventListener('ended', finished);
      video.removeEventListener('error', finished);
      video.removeEventListener('emptied', finished);
      unbindFilm = () => {};
    };
    video.addEventListener('ended', finished);
    video.addEventListener('error', finished);
    video.addEventListener('emptied', finished);
    introFilmPlaying = true;
    mixer?.quietForFilm();
    wake();
  };
  const reveal = () => {
    if (!introFilmPlaying) return;
    introFilmPlaying = false;
    mixer?.openAfterFilm();
    selectSiteTheme(location.pathname);
    wake();
  };
  window.addEventListener('lucid-enter', enter);
  window.addEventListener('lucid-universe-revealed', reveal);
  // Navigation or an aborted intro can close the film without revealing the overview.
  window.addEventListener('lucid-intro-end', reveal);
  wake();
  window.addEventListener('pointerdown', wake);
  window.addEventListener('pointerup', wake);
  window.addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    disconnectCursor();
    window.removeEventListener('lucid-portal',portal);
    document.removeEventListener('pointerover', hoverEnter);
    document.removeEventListener('focusin', hoverEnter);
    document.removeEventListener('click', click, true);
    unbindFilm();
    introFilmPlaying = false;
    mixer?.openAfterFilm();
    window.removeEventListener('lucid-enter', enter);
    window.removeEventListener('lucid-universe-revealed', reveal);
    window.removeEventListener('lucid-intro-end', reveal);
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('pointerup', wake);
    window.removeEventListener('keydown', wake);
    document.removeEventListener('visibilitychange', visibility);
    mixer?.pause();
  };
}

export function setLagoonSound(level: number, immersion: number, rise: number) {
  if (onLagoon && level === waterLevel && immersion === underwater && rise === waterRise) return;
  waterRise = rise; onLagoon = true; waterLevel = level; underwater = immersion;
  mixer?.mix();
}
export function leaveLagoon() {
  onLagoon = false; waterRise = waterLevel = underwater = 0;
  mixer?.mix();
}
export function playStoneSplash() { mixer?.splash(); }

export function focusAudioPreview(file?: string, finished?: (failed?:boolean) => void, onMeter?: (meter:AnalyserNode, endsAt:number)=>void) {
  audioSpotlight++;
  if (audioSpotlight === 1) mixer?.pauseMusic();
  wake();
  const stop = file && mixer?.preview(file, finished, onMeter);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try { if (stop) stop(); }
    finally {
      audioSpotlight--;
      if (!audioSpotlight) wake();
    }
  };
}

export function playOrbitCue(kind: 'pop' | 'unfold' | 'fold') { mixer?.orbitCue(kind); }

export function playCardHover() {
  if (!introFilmPlaying) mixer?.accent('panel', false, undefined, .28);
}
export function playPanelClose() { mixer?.accent('panel',true); }
export function setOutfitWave(speed:number) { mixer?.outfitWave(speed); }
export function playAccent(kind: Accent) { mixer?.accent(kind); }

export function soundEnabled() { return preferences.enabled; }

let narrating = false;
export function setNarrating(value: boolean) { narrating = value; mixer?.mix(); }

export function startTeleportSound(signal: AbortSignal) { return mixer?.accent('teleport',false,signal); }
