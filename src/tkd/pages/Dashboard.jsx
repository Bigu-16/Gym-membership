import { useState } from 'react';
import { CalendarCheck, CheckCircle2, Settings as SettingsIcon, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/appContext';
import { useAsync } from '../lib/useAsync';
import { useI18n } from '../i18n/context';
import { Button, Card, EmptyState, ErrorNote, Loading, Notice, PageHeader, StatusBadge } from '../ui/kit';
import { RenewDialog, SlotText } from '../ui/shared';
import { METHODS } from '../lib/constants';
import clsx from 'clsx';

export default function Dashboard() {
  const { t, formatDate, formatMoney, formatNumber } = useI18n();
  const { slotById, club, isAdmin } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.dashboard(), [club?.id]);
  const [paying, setPaying] = useState(null);

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorNote error={error} onRetry={reload} />;

  const { counts, money_month: money } = data;
  const last = data.last_class;

  return (
    <>
      <PageHeader
        title={formatDate(data.today, { withWeekday: true })}
      />

      {isAdmin && data.setup_needed.length ? (
        <div className="mb-6">
          <Notice tone="warn" icon={SettingsIcon}>
            <p className="font-semibold">{t('dashboard.setupTitle')}</p>
            <ul className="mt-1 list-disc pl-6">
              {data.setup_needed.map((item) => <li key={item}>{t(`dashboard.setup.${item}`)}</li>)}
            </ul>
            <a href="#/settings" className="mt-2 inline-block font-semibold underline">{t('dashboard.openSettings')}</a>
          </Notice>
        </div>
      ) : null}

      <section aria-label={t('dashboard.overview')} className="mb-8 grid gap-6 border-b border-line-soft pb-8 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line-soft">
        <Figure
          label={t('dashboard.attended')}
          value={last ? t('dashboard.ofTotal', { n: formatNumber(last.present), total: formatNumber(last.total) }) : '—'}
          hint={last
            ? (last.date === data.today ? t('dashboard.today') : formatDate(last.date, { withWeekday: true }))
            : t('dashboard.noRegister')}
          href={last ? `#/attendance?date=${last.date}` : '#/attendance'}
        />
        <Figure
          label={t('dashboard.expired')}
          value={formatNumber(counts.expired + counts.unpaid)}
          hint={t('dashboard.ofKids', { total: formatNumber(counts.active) })}
          href="#/students?status=expired,unpaid"
          alert={counts.expired + counts.unpaid > 0}
        />
        <Figure
          label={t('dashboard.paidMonth')}
          value={t('dashboard.ofTotal', { n: formatNumber(data.paid_month), total: formatNumber(counts.active) })}
          hint={formatMoney(money.fees, money.currency)}
          href="#/payments"
        />
      </section>

      {data.today_slots.length ? (
        <section aria-labelledby="today-heading" className="mb-8">
          <h2 id="today-heading" className="mb-2 text-base font-semibold text-ink">{t('dashboard.todaysClasses')}</h2>
          <ul>
            {data.today_slots.map((s) => (
              <li key={s.slot_id} className="border-b border-line-soft last:border-0">
                <a href={`#/attendance?slot=${s.slot_id}`} className="flex min-h-[56px] items-center gap-4 py-2 hover:text-brand">
                  <span className="flex-1"><SlotText slot={slotById[s.slot_id] || s} /></span>
                  <span className="tabular-nums text-muted">
                    {s.saved ? t('dashboard.presentOf', { present: s.present, total: s.expected }) : t('dashboard.kidsCount', { count: s.expected, n: s.expected })}
                  </span>
                  <span className={clsx('inline-flex w-44 items-center justify-end gap-2 font-semibold', s.saved ? 'text-muted' : 'text-brand')}>
                    {s.saved ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <CalendarCheck className="h-5 w-5" aria-hidden="true" />}
                    {s.saved ? t('dashboard.attendanceTaken') : t('dashboard.takeAttendance')}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card
          title={t('dashboard.needsAttention')}
          action={<a href="#/students?status=critical,expiring,expired,unpaid" className="font-semibold text-brand underline">{t('common.seeAll')}</a>}
        >
          {data.attention.length ? (
            <ul className="flex flex-col gap-2">
              {data.attention.map((kid) => (
                <li key={kid.id} className="flex flex-wrap items-center gap-3 border-b border-line-soft py-3 last:border-0">
                  <div className="min-w-0 flex-1">
                    <a href={`#/family/${kid.guardian_id}`} className="font-semibold text-ink underline-offset-2 hover:underline">{kid.name}</a>
                    <p className="text-[0.95rem] text-muted">{kid.guardian_name}</p>
                  </div>
                  <StatusBadge status={kid.status} daysLeft={kid.days_left} />
                  <Button size="sm" variant="secondary" icon={Wallet} onClick={() => setPaying(kid)}>{t('pay.pay')}</Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CheckCircle2} title={t('dashboard.allPaid')} />
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card title={t('dashboard.moneyThisMonth')} action={<a href="#/payments" className="font-semibold text-brand underline">{t('common.details')}</a>}>
            <p className="text-3xl font-bold tabular-nums text-ink">{formatMoney(money.total, money.currency)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <div><dt className="text-muted">{t('payments.fees')}</dt><dd className="font-semibold tabular-nums">{formatMoney(money.fees)}</dd></div>
              <div><dt className="text-muted">{t('payments.uniforms')}</dt><dd className="font-semibold tabular-nums">{formatMoney(money.uniforms)}</dd></div>
            </dl>
            <ul className="mt-3 flex flex-col gap-1 border-t border-line-soft pt-3">
              {METHODS.map((m) => {
                const row = money.by_method[m];
                const total = row ? Number(row.fees) + Number(row.uniforms) : 0;
                return (
                  <li key={m} className="flex justify-between"><span>{t(`methods.${m}`)}</span><span className="font-semibold tabular-nums">{formatMoney(total)}</span></li>
                );
              })}
            </ul>
          </Card>

          <Card title={t('dashboard.uniformStock')} action={<a href="#/uniforms" className="font-semibold text-brand underline">{t('common.details')}</a>}>
            {data.low_stock.length ? (
              <>
                <p className="mb-2 font-semibold text-ink">{t('dashboard.lowStock')}</p>
                <ul className="flex flex-wrap gap-2">
                  {data.low_stock.map((s) => (
                    <li key={s.size_id} className="rounded-lg bg-warn-soft px-2 py-1 font-semibold text-warn">
                      {t('dashboard.sizeLeft', { size: s.label, n: s.in_stock })}{s.pending ? ` · ${t('dashboard.onTheWay', { n: s.pending })}` : ''}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-muted">{t('dashboard.stockOk')}</p>
            )}
          </Card>
        </div>
      </div>

      <RenewDialog open={Boolean(paying)} students={paying ? [paying] : []} onClose={() => setPaying(null)} onDone={reload} />
    </>
  );
}

function Figure({ label, value, hint, href, alert = false }) {
  return (
    <a href={href} className="group flex flex-col gap-1 sm:px-6 sm:first:pl-0 sm:last:pr-0">
      <span className="text-[0.95rem] text-muted">{label}</span>
      <span className={clsx('text-4xl font-bold tabular-nums tracking-tight', alert ? 'text-crit-strong' : 'text-ink')}>{value}</span>
      <span className="text-[0.95rem] text-muted group-hover:text-brand group-hover:underline">{hint}</span>
    </a>
  );
}
