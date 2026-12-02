'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { describeNoteSave, describeStageMove, describeUpload, imageLabel } from '@/lib/admin-awards-text';
import { awardLabel, awardStatus, isCurrentAward, noteFor, type AwardNote } from '@/lib/mc-awards';
import { AWARDS, awardButton, type AwardKey, type AwardStage, type ImageKey } from '@/lib/stage-awards';
import { useLoad } from '@/lib/use-load';
import { formatTimeWita } from '@/lib/time';

type AwardsState = {
  images: { key: string; url: string; updated_at: string }[];
  notes: AwardNote[];
  stage: AwardStage | null;
};
type Msg = { ok: boolean; text: string } | null;

const BUTTON_TEXT = { start: 'START AWARDS', show: 'SHOW', reveal: 'REVEAL', next: 'NEXT', closing: 'CLOSING' } as const;

function ImageSlot({ slot, image, show, onDone }: { slot: ImageKey; image?: { url: string; updated_at: string }; show: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function upload(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const form = new FormData();
      form.append('key', slot);
      form.append('file', file);
      const res = await fetch('/api/admin/awards/image', { method: 'POST', body: form, credentials: 'same-origin', cache: 'no-store' });
      // A platform 413 comes back as plain text, not JSON.
      const json = (await res.json().catch(() => null)) as { status?: string } | null;
      if (res.ok && json?.status === 'OK') {
        setMsg({ ok: true, text: 'Uploaded.' });
        onDone();
      } else setMsg({ ok: false, text: describeUpload(json?.status ?? '', res.status) });
    } catch {
      setMsg({ ok: false, text: describeUpload('') });
    }
    setBusy(false);
  }

  return (
    <div className="adm-award-slot">
      <p className="adm-muted">{imageLabel(slot)}</p>
      {image ? (
        show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="adm-award-thumb" src={image.url} alt={imageLabel(slot)} width={190} height={80} />
        ) : (
          <p className="adm-muted">Image hidden</p>
        )
      ) : (
        <p className="adm-award-missing" style={{ color: 'var(--nf-red, #d33)' }}><b>missing</b></p>
      )}
      {image && <p className="adm-muted">Uploaded {formatTimeWita(image.updated_at)}</p>}
      <label className="btn">
        {busy ? 'Uploading…' : image ? 'Replace' : 'Upload'}
        <input type="file" accept="image/png,image/jpeg" hidden disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
      </label>
      {msg && <p role="alert" className={`adm-msg ${msg.ok ? 'adm-msg--ok' : 'adm-msg--error'}`}>{msg.text}</p>}
    </div>
  );
}

function NoteEditor({ award, saved, onDone }: { award: AwardKey; saved: string; onDone: () => void }) {
  const [text, setText] = useState(saved);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => { if (!dirty) setText(saved); }, [saved, dirty]);

  async function save() {
    setBusy(true);
    const r = await api<{ status: string }>('/api/admin/awards', { award, note: text });
    setBusy(false);
    if (r.status === 'OK') { setDirty(false); setMsg({ ok: true, text: 'Saved.' }); onDone(); }
    else setMsg({ ok: false, text: describeNoteSave(r.status) });
  }

  return (
    <div className="adm-card">
      <p><b>{awardLabel(award)}</b></p>
      <textarea className="adm-input" rows={3} maxLength={2000} style={{ width: '100%' }} value={text}
        onChange={(e) => { setText(e.target.value); setDirty(true); }} />
      <div className="adm-row">
        <button className="btn btn--gold" disabled={busy || !dirty} onClick={save}>Save</button>
        {msg && <span role="alert" className={`adm-msg ${msg.ok ? 'adm-msg--ok' : 'adm-msg--error'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

export function AwardsAdmin() {
  const { data, reload } = useLoad<AwardsState>('/api/admin/awards', 2_000);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [showImages, setShowImages] = useState(false);

  if (!data) return <p className="adm-muted">Loading…</p>;
  const imageOf = (k: ImageKey) => data.images.find((i) => i.key === k);
  const stage = data.stage;
  const status = awardStatus(stage);
  const btn = awardButton(stage);
  const statusText =
    status.kind === 'off' ? 'The screen is not on Awards'
    : status.kind === 'standby' ? 'Standby'
    : status.kind === 'closing' ? 'Closing'
    : `${status.label} — ${status.kind === 'title' ? 'title showing' : 'winner showing'}`;

  async function move(key: AwardStage['award'] | null, reveal: boolean) {
    if (busy) return;
    setBusy(true);
    const r = await api<{ status: string }>('/api/admin/awards/stage', { key, reveal, from: stage });
    setBusy(false);
    setMsg(r.status === 'OK' ? null : { ok: false, text: describeStageMove(r.status) });
    reload();
  }

  return (
    <>
      <h2 className="adm-title">Stage</h2>
      <div className="adm-card">
        <p>On screen now: <b>{statusText}</b></p>
        <div className="adm-row">
          {btn ? (
            <button className="btn btn--gold" disabled={busy} onClick={() => move(btn.key, btn.reveal)}>
              {BUTTON_TEXT[btn.label]}{btn.award && btn.label !== 'reveal' ? `: ${awardLabel(btn.award)}` : ''}
            </button>
          ) : (
            <span className="adm-muted">Done</span>
          )}
          <button className="btn btn--danger" disabled={busy || !stage} onClick={() => move(null, false)}>CLEAR</button>
        </div>
        <div className="adm-row">
          {AWARDS.map((a) => (
            <button key={a.key} className="btn" disabled={busy} aria-current={isCurrentAward(stage, a.key) ? 'true' : undefined}
              onClick={() => move(a.key, false)}>
              {a.label}{noteFor(data.notes, a.key).revealed_at ? ' ✓' : ''}
            </button>
          ))}
        </div>
        {msg && <p role="alert" className={`adm-msg ${msg.ok ? 'adm-msg--ok' : 'adm-msg--error'}`}>{msg.text}</p>}
      </div>

      <h2 className="adm-title">Images</h2>
      <p className="adm-muted"><b>Never open this page on the stage laptop or on any screen that feeds the LED or a projector — it can show all winner images.</b></p>
      <label className="adm-row">
        <input type="checkbox" checked={showImages} onChange={(e) => setShowImages(e.target.checked)} /> Show winner images
      </label>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Award</th><th>Title</th><th>Winner</th></tr></thead>
          <tbody>
            <tr>
              <td><b>Awards title</b></td>
              <td><ImageSlot slot="awards-title" show image={imageOf('awards-title')} onDone={reload} /></td>
              <td />
            </tr>
            {AWARDS.map((a) => (
              <tr key={a.key}>
                <td><b>{a.label}</b></td>
                <td><ImageSlot slot={`${a.key}-title`} show image={imageOf(`${a.key}-title`)} onDone={reload} /></td>
                <td><ImageSlot slot={`${a.key}-winner`} show={showImages} image={imageOf(`${a.key}-winner`)} onDone={reload} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="adm-title">MC notes</h2>
      {AWARDS.map((a) => (
        <NoteEditor key={a.key} award={a.key} saved={noteFor(data.notes, a.key).mc_note ?? ''} onDone={reload} />
      ))}
    </>
  );
}
