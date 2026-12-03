'use client';
import { useState } from 'react';
import { stageLinkText } from '@/lib/admin-draw-text';
import { api } from '@/lib/client';
import { heartbeatState } from '@/lib/draw-ui';
import { SOUND_CUES, SOUND_GROUPS, soundCue, type SoundCueKey } from '@/lib/sound-board';
import { useLoad } from '@/lib/use-load';

type Status = {
  heartbeat_age: number | null;
  sound_on: boolean;
  last: { seq: number; action: string | null; cue: string | null; age_ms: number | null };
};

const ERRORS: Record<string, string> = {
  INVALID_CUE: 'Unknown sound.',
  INVALID_ACTION: 'Unknown action.',
  NO_EVENT: 'The event is not set up.',
};

const seconds = (s: number) => (s < 10 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`);

function lastText(last: Status['last'] | undefined): string {
  if (!last || !last.seq || !last.action) return 'Nothing sent yet';
  const ago = last.age_ms === null ? '' : ` · ${Math.round(last.age_ms / 1000)} s ago`;
  if (last.action === 'stop_all') return `Stop all${ago}`;
  const label = soundCue(last.cue)?.label ?? last.cue;
  return `${last.action === 'stop' ? 'Stop' : 'Play'}: ${label}${ago}`;
}

export function SoundBoard() {
  const { data, reload } = useLoad<Status>('/api/admin/stage/sound', 2_000);
  const [bed, setBed] = useState<SoundCueKey | null>(null); // the loop last started from this screen
  const [flash, setFlash] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(body: { action: 'play' | 'stop'; cue: SoundCueKey } | { action: 'stop_all' }) {
    const id = body.action === 'stop_all' ? 'stop_all' : `${body.action}:${body.cue}`;
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 900);
    const r = await api<{ status: string }>('/api/admin/stage/sound', body);
    if (r.status === 'OK') {
      setMsg(null);
      if (body.action === 'stop_all') setBed(null);
      else if (soundCue(body.cue)?.loop) setBed(body.action === 'play' ? body.cue : (b) => (b === body.cue ? null : b));
    } else {
      setMsg(ERRORS[r.status] ?? 'Not sent. Check the connection and tap again.');
    }
    reload();
  }

  const link = heartbeatState(data?.heartbeat_age);
  const ready = link === 'ok' && !!data?.sound_on;
  const warning = !data
    ? null
    : link !== 'ok'
      ? 'The stage display is not connected. Nothing will play until it is open on the stage laptop.'
      : !data.sound_on
        ? 'Stage sound is OFF. On the stage laptop, press S (or click "Aktifkan suara") once.'
        : null;

  return (
    <>
      <div className="adm-card">
        <p>
          <span className={`adm-dot ${link === 'ok' ? 'adm-dot--ok' : link === 'down' ? 'adm-dot--down' : ''}`} />
          {data ? stageLinkText(data.heartbeat_age) : 'Loading…'}
          {data && link === 'ok' && <> · Sound <b className={data.sound_on ? 'adm-sound__on' : 'adm-sound__off'}>{data.sound_on ? 'ON' : 'OFF'}</b></>}
        </p>
        {warning && <p className="adm-msg adm-msg--error" role="alert">{warning}</p>}
        {msg && <p className="adm-msg adm-msg--error" role="alert">{msg}</p>}
        <p className="adm-video-now">Last sent: <b>{lastText(data?.last)}</b></p>
        <div className="adm-row">
          <button className={`btn btn--danger adm-video-stop${flash === 'stop_all' ? ' adm-sound--sent' : ''}`} onClick={() => send({ action: 'stop_all' })}>
            ■ Stop all sounds
          </button>
        </div>
        <p className="adm-muted">
          Stop fades out over 1 second. Starting one background fades the other out. The door prize and award sounds
          play by themselves and are not on this board.
        </p>
      </div>

      {SOUND_GROUPS.map((g) => (
        <section key={g.key} className="adm-sound-group">
          <h2 className="adm-sound-group__title">{g.label}</h2>
          <div className="adm-video-grid">
            {SOUND_CUES.filter((c) => c.group === g.key).map((c) => {
              const live = c.loop && bed === c.key;
              return (
                <div key={c.key} className={`adm-card adm-video${live ? ' adm-video--live' : ''}`}>
                  <p className="adm-video__name">{c.label}</p>
                  <p className="adm-muted adm-video__file">{c.loop ? `Loop · repeats until Stop (${seconds(c.seconds)})` : seconds(c.seconds)}</p>
                  <div className="adm-sound__btns">
                    <button
                      className={`btn btn--gold${flash === `play:${c.key}` ? ' adm-sound--sent' : ''}`}
                      disabled={!data}
                      title={ready ? undefined : 'Stage sound is not ready'}
                      onClick={() => send({ action: 'play', cue: c.key })}
                    >
                      {live ? '↻ Restart' : '▶ Play'}
                    </button>
                    <button
                      className={`btn btn--danger${flash === `stop:${c.key}` ? ' adm-sound--sent' : ''}`}
                      disabled={!data}
                      aria-label={`Stop ${c.label}`}
                      onClick={() => send({ action: 'stop', cue: c.key })}
                    >
                      ■
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
