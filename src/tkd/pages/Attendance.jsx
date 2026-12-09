import { useMemo, useState } from 'react';
import { Check, CheckCheck, ChevronLeft, ChevronRight, Eraser, Save, Users } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { useApp } from '../lib/appContext';
import { useAsync } from '../lib/useAsync';
import { addDays, slotRunsOn, todayKey } from '../lib/dates';
import { useI18n } from '../i18n/context';
import { useToast } from '../ui/toastContext';
import { Button, EmptyState, ErrorNote, Field, IconButton, Input, Loading, Notice, PageHeader, StatusBadge } from '../ui/kit';

export default function Attendance({ params }) {
  const { t, formatDate, formatSlot, slotHint } = useI18n();
  const { activeSlots, club } = useApp();
  const toast = useToast();
  const [day, setDay] = useState(params.date || todayKey());
  const runningSlots = useMemo(() => activeSlots.filter((s) => slotRunsOn(club, s, day)), [activeSlots, day, club]);
  const [pickedSlot, setSlotId] = useState(params.slot ? Number(params.slot) : null);
  const slotId = activeSlots.some((s) => s.id === pickedSlot) ? pickedSlot : (runningSlots[0] || activeSlots[0])?.id ?? null;
  const [present, setPresent] = useState(new Set());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const register = useAsync(() => (slotId ? api.register(day, slotId) : Promise.resolve(null)), [day, slotId, club?.id]);

  // When a register loads (or is saved), start from what it says.
  const [loadedFor, setLoadedFor] = useState(null);
  if (register.data && register.data !== loadedFor) {
    setLoadedFor(register.data);
    setPresent(new Set(register.data.rows.filter((r) => r.status === 'present').map((r) => r.student_id)));
    setDirty(false);
  }

  const toggle = (id) => {
    setPresent((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      const saved = await api.saveRegister({ date: day, slot_id: slotId, present_ids: [...present] });
      register.setData(saved);
      toast.success(t('attendance.savedToast', { present: present.size, total: saved.rows.length }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = register.data?.rows || [];
  const isFuture = day > todayKey();

  const allIn = rows.length > 0 && present.size === rows.length;
  const pct = rows.length ? Math.round((present.size / rows.length) * 100) : 0;

  return (
    <>
      <PageHeader title={t('attendance.title')} subtitle={formatDate(day, { withWeekday: true })} />

      {/* Day: back, the date, forward, today, all on one line */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <IconButton label={t('attendance.prevDay')} icon={ChevronLeft} className="h-12 w-12 border border-line" onClick={() => setDay(addDays(day, -1))} />
        <Field label={t('attendance.date')} hideLabel className="w-48">
          <Input type="date" value={day} max={todayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </Field>
        <IconButton label={t('attendance.nextDay')} icon={ChevronRight} className="h-12 w-12 border border-line disabled:opacity-40"
          disabled={day >= todayKey()} onClick={() => setDay(addDays(day, 1))} />
        {day !== todayKey() ? <Button variant="ghost" onClick={() => setDay(todayKey())}>{t('attendance.today')}</Button> : null}
      </div>

      {/* Class: equal-size choices in a grid */}
      <fieldset className="mb-6">
        <legend className="mb-2 font-semibold text-ink">{t('attendance.chooseClass')}</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {activeSlots.map((s) => {
            const runs = runningSlots.some((r) => r.id === s.id);
            const selected = s.id === slotId;
            return (
              <button key={s.id} type="button" aria-pressed={selected} onClick={() => setSlotId(s.id)}
                className={clsx('flex min-h-[64px] flex-col justify-center rounded-xl border px-4 py-2 text-left transition-colors',
                  selected ? 'border-brand bg-tint text-brand outline outline-1 outline-brand' : 'border-line-soft bg-white text-ink hover:border-brand')}>
                <span className="font-semibold">{formatSlot(s)}</span>
                <span className="text-[0.9rem] text-muted">{runs ? slotHint(s) : t('attendance.notThisDay')}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mb-6 flex flex-col gap-4 empty:hidden">
        {register.data && !register.data.is_class_day ? <Notice tone="warn">{t('attendance.notClassDay')}</Notice> : null}
        {isFuture ? <Notice tone="warn">{t('attendance.future')}</Notice> : null}
        <ErrorNote error={register.error} onRetry={register.reload} />
        {register.loading && !register.data ? <Loading /> : null}
        {register.data && !rows.length ? (
          <EmptyState icon={Users} title={t('attendance.noKids')} text={t('attendance.noKidsHint')} />
        ) : null}
      </div>

      {rows.length ? (
        <section aria-labelledby="register-heading" className="rounded-2xl border border-line-soft bg-white">
          {/* Summary bar */}
          <div className="flex flex-wrap items-center gap-4 border-b border-line-soft px-4 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <h2 id="register-heading" className="font-semibold text-ink" aria-live="polite">
                {t('attendance.counter', { present: present.size, total: rows.length })}
              </h2>
              <div className="mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
                <div className="h-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <Button size="sm" variant="secondary" icon={allIn ? Eraser : CheckCheck}
              onClick={() => { setPresent(allIn ? new Set() : new Set(rows.map((r) => r.student_id))); setDirty(true); }}>
              {allIn ? t('attendance.clear') : t('attendance.allPresent')}
            </Button>
          </div>

          {/* One row per kid: check, name, status, all on the same grid */}
          <ul>
            {rows.map((row) => {
              const on = present.has(row.student_id);
              return (
                <li key={row.student_id} className="border-b border-line-soft last:border-0">
                  <button type="button" aria-pressed={on} onClick={() => toggle(row.student_id)}
                    className={clsx('grid min-h-[64px] w-full grid-cols-[auto_1fr_auto] items-center gap-4 px-4 py-2 text-left transition-colors sm:px-6',
                      on ? 'bg-tint' : 'hover:bg-page')}>
                    <span className={clsx('flex h-8 w-8 items-center justify-center rounded-full border',
                      on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-transparent')} aria-hidden="true">
                      <Check className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{row.name}</span>
                      <span className="block text-[0.9rem] text-muted">
                        {on ? t('attendance.present') : register.data.saved ? t('attendance.absent') : t('attendance.tapToMark')}
                      </span>
                    </span>
                    {row.expiry_status !== 'active' ? <StatusBadge status={row.expiry_status} daysLeft={row.days_left} /> : <span />}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Save bar stays in view while scrolling a long class */}
          <div className="sticky bottom-16 z-20 flex flex-wrap items-center gap-4 rounded-b-2xl border-t border-line-soft bg-white px-4 py-4 sm:px-6 lg:bottom-0">
            <p className={clsx('flex-1 font-semibold', dirty ? 'text-warn' : 'text-muted')}>
              {dirty ? t('attendance.unsaved') : register.data.saved ? t('attendance.saved') : t('attendance.notSaved')}
            </p>
            <Button icon={Save} loading={busy} disabled={isFuture} onClick={save}>{t('attendance.save')}</Button>
          </div>
        </section>
      ) : null}
    </>
  );
}
