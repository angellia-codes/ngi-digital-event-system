'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { useI18n } from '@/lib/i18n';
import { awardNoticeKey, awardStatus, buttonLabelKey, isCurrentAward, noteFor, type AwardsData } from '@/lib/mc-awards';
import { AWARDS, awardButton, type AwardKey, type AwardStage } from '@/lib/stage-awards';

type Pending = { kind: 'show'; key: AwardKey } | { kind: 'clear' };

/** Awards run from the phone: SHOW title, REVEAL winner, NEXT. Polls every 2 s and keeps the last good state offline. */
export function AwardsTab({ intervalMs = 2_000 }: { intervalMs?: number }) {
  const { t } = useI18n();
  const [data, setData] = useState<AwardsData | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);

  const reload = useCallback(async () => {
    const r = await api<AwardsData>('/api/station/mc/awards');
    if (r.http === 401 || r.http === 403) {
      window.location.href = '/station';
      return;
    }
    if (r.ok && r.data) {
      setData(r.data);
      setOffline(false);
    } else setOffline(true);
  }, []);

  useEffect(() => {
    reload();
    const id = setInterval(reload, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, reload]);

  async function move(key: AwardStage['award'] | null, reveal: boolean) {
    if (busy || !data) return;
    setBusy(true);
    setNotice('');
    setPending(null);
    const r = await api<{ status: string; stage?: AwardStage | null }>('/api/station/mc/award', { key, reveal, from: data.stage });
    setBusy(false);
    const nk = awardNoticeKey(r.status);
    if (nk) setNotice(t(nk));
    if (r.ok && r.data && 'stage' in r.data) setData((d) => (d ? { ...d, stage: r.data?.stage ?? null } : d));
    await reload(); // always re-read: on ALREADY_MOVED this is what shows the real step
  }

  if (!data) return <div className="mc-tab">{offline ? <p className="mc-awards__offline" role="status">{t('mc.offline')}</p> : null}</div>;

  const stage = data.stage;
  const status = awardStatus(stage);
  const btn = awardButton(stage);
  const statusText =
    status.kind === 'off' ? t('mc.award_off')
    : status.kind === 'standby' ? t('mc.award_standby')
    : status.kind === 'closing' ? t('mc.award_status_closing')
    : t(status.kind === 'title' ? 'mc.award_status_title' : 'mc.award_status_winner', { award: status.label });
  const label = (a?: AwardKey) => (a ? AWARDS.find((x) => x.key === a)?.label ?? a : '');

  return (
    <div className="mc-tab">
      {offline && <p className="mc-awards__offline" role="status">{t('mc.offline')}</p>}
      <p className={`mc-awards__status mc-awards__status--${status.kind}`}>{statusText}</p>
      {notice && <p role="alert" className="error">{notice}</p>}

      <ol className="mc-list">
        {AWARDS.map((a, i) => {
          const n = noteFor(data.notes, a.key);
          const current = isCurrentAward(stage, a.key);
          return (
            <li key={a.key} className={`mc-seg${current ? ' mc-seg--current' : ''}${n.revealed_at ? ' mc-seg--done' : ''}`}>
              <button type="button" className="mc-seg__head mc-award__head" disabled={busy}
                onClick={() => setPending({ kind: 'show', key: a.key })}>
                <span className="mc-seg__time">{i + 1}</span>
                <span className="mc-seg__title">{a.label}{n.revealed_at && <span aria-label="done"> ✅</span>}</span>
              </button>
              {current && <div className="mc-seg__script">{n.mc_note || t('mc.award_no_note')}</div>}
              {pending?.kind === 'show' && pending.key === a.key && (
                <div className="mc-confirm">
                  <p>{t('mc.award_confirm_show')}</p>
                  {!current && <div className="mc-seg__script">{n.mc_note || t('mc.award_no_note')}</div>}
                  <div className="op__row">
                    <button type="button" className="btn--staff btn--staff-dark" disabled={busy} onClick={() => setPending(null)}>{t('mc.cancel')}</button>
                    <button type="button" className="btn--staff" disabled={busy} onClick={() => move(a.key, false)}>{t('mc.yes_next')}</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mc-next">
        {btn ? (
          <button type="button" disabled={busy} onClick={() => move(btn.key, btn.reveal)}
            className={`btn--staff mc-next__btn${btn.label === 'reveal' ? ' mc-award__reveal' : ''}`}>
            {t(buttonLabelKey(btn.label), { award: label(btn.award) })}
          </button>
        ) : (
          <p className="mc-next__hint">{t('mc.award_done')}</p>
        )}
        {pending?.kind === 'clear' ? (
          <div className="mc-confirm">
            <p>{t('mc.award_confirm_clear')}</p>
            <div className="op__row">
              <button type="button" className="btn--staff btn--staff-dark" disabled={busy} onClick={() => setPending(null)}>{t('mc.cancel')}</button>
              <button type="button" className="btn--staff" disabled={busy} onClick={() => move(null, false)}>{t('mc.yes_next')}</button>
            </div>
          </div>
        ) : (
          stage && <button type="button" className="btn--staff btn--staff-dark" disabled={busy} onClick={() => setPending({ kind: 'clear' })}>{t('mc.award_clear')}</button>
        )}
      </div>
    </div>
  );
}
