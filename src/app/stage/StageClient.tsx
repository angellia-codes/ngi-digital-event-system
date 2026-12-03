'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StageAward } from '@/components/stage/StageAward';
import { StageVideo } from '@/components/stage/StageVideo';
import { StageView } from '@/components/stage/StageView';
import { translate } from '@/lib/i18n/strings';
import { slotViews } from '@/lib/stage';
import { awardLayerSrc } from '@/lib/stage-award-layer';
import { stageVideo } from '@/lib/stage-videos';
import { fitScale } from '@/lib/stage-fit';
import { cueSnap, cuesFor, type CueSnap } from '@/lib/stage-cues';
import { createSound } from '@/lib/stage-sound';
import { useSoundBoard } from '@/lib/use-sound-board';
import { useStage, type StageConfig } from '@/lib/use-stage';
import { useStageAwards } from '@/lib/use-stage-awards';
import { useStageVideos } from '@/lib/use-stage-videos';

function useFit(): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(fitScale(window.innerWidth, window.innerHeight));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return scale;
}

export function StageClient(cfg: StageConfig) {
  const [soundOn, setSoundOn] = useState(false);
  const { row, delays, starts, now, signedOut } = useStage(cfg, soundOn);
  const scale = useFit();
  const videos = useStageVideos(cfg.url);
  const playing = row?.phase === 'video' ? stageVideo(row.payload.video)?.key : undefined;
  const awards = useStageAwards();
  const awardSrc = awardLayerSrc(cfg.url, row); // only the image the stage row names; null outside the award phase
  const sound = useMemo(() => createSound(), []);
  const [boardReady, setBoardReady] = useState(0);
  const [active, setActive] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const lang = row?.options.language ?? 'en';
  const safe = !!row?.options.safe_mode;
  const reduce = !!row?.options.reduce_effects;
  const views = row ? slotViews(row, starts, now) : [];

  // Sound cues (never before the first tap). They also play in the projector-safe look: that look is about the picture.
  const snap = row ? cueSnap(row, views) : null;
  const snapKey = snap ? JSON.stringify(snap) : '';
  const prev = useRef<CueSnap | null>(null);
  useEffect(() => {
    if (!snap) return;
    const p = prev.current;
    prev.current = snap;
    if (!soundOn) return; // the first state after a load is not an event (cuesFor returns nothing for p = null)
    for (const action of cuesFor(p, snap)) {
      if (action === 'stop-roll') sound.stopRoll();
      else sound.play(action);
    }
    // snapKey stands in for snap: the effect runs only when what the cues depend on has changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapKey, soundOn, sound]);

  // Admin sound board: cues tapped in Admin → Sound play here, through the PA. Nothing plays before the first tap.
  const soundOnRef = useRef(false);
  soundOnRef.current = soundOn;
  useSoundBoard(cfg, (cmd) => {
    if (!soundOnRef.current) return;
    if (cmd.action === 'stop_all') sound.stopAllBoard();
    else if (cmd.cue && cmd.action === 'stop') sound.stopBoard(cmd.cue);
    else if (cmd.cue) void sound.playBoard(cmd.cue);
  });

  const enableSound = useCallback(async () => {
    if (!(await sound.enable())) return;
    setSoundOn(true);
    const tick = setInterval(() => setBoardReady(sound.boardReady()), 500);
    await sound.preloadBoard();
    clearInterval(tick);
    setBoardReady(sound.boardReady());
  }, [sound]);
  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  // The controls and the cursor appear when the pointer moves and fade after 3 seconds. F = full screen, S = sound.
  const poke = useCallback(() => {
    setActive(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setActive(false), 3_000);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') fullscreen();
      if (e.key === 's' || e.key === 'S') enableSound();
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(hideTimer.current); };
  }, [fullscreen, enableSound]);

  const classes = ['stage', active ? 'stage--active' : '', safe ? 'stage--safe' : '', reduce ? 'stage--reduce' : ''].filter(Boolean).join(' ');
  return (
    <div className={classes} onMouseMove={poke} onPointerDown={poke}>
      <div className="stage__fit" style={{ transform: `scale(${scale})` }}>
        {row ? <StageView row={row} views={views} delays={delays} /> : <div className="stage__boot" />}
      </div>
      {playing && <StageVideo videoKey={playing} source={videos.source} />}
      <StageAward src={awardSrc} reduce={reduce || safe} source={awards.source} rev={row?.rev ?? 0} />
      <div className="stage__controls">
        <button type="button" className="stage__btn" onClick={enableSound} disabled={soundOn}>
          {translate(lang, soundOn ? 'stage.sound_on' : 'stage.sound')}
          {soundOn && boardReady < sound.boardTotal ? ` · ${boardReady}/${sound.boardTotal}` : ''}
        </button>
        <button type="button" className="stage__btn" onClick={fullscreen}>{translate(lang, 'stage.fullscreen')}</button>
        <button type="button" className="stage__btn" onClick={videos.refresh} title={translate(lang, 'stage.videos_reload')}>
          {translate(lang, 'stage.videos', { ready: videos.ready, total: videos.total })}
        </button>
        <button type="button" className="stage__btn" onClick={awards.refresh} title={translate(lang, 'stage.awards_reload')}>
          {translate(lang, 'stage.awards', { ready: awards.ready, total: awards.total })}
        </button>
      </div>
      {signedOut && <div className="stage__notice" role="alert">{translate(lang, 'stage.signed_out')}</div>}
    </div>
  );
}
