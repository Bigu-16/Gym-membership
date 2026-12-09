import { useEffect, useState } from 'react';
import { ArrowLeft, Merge, Search } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { useI18n } from '../i18n/context';
import { useToast } from './toastContext';
import { displayPhone, hasRealPhone } from '../lib/phone';
import { Button, Dialog, ErrorNote, Field, Input, Notice } from './kit';

/**
 * Fold another family into this one: find it, check what will move, confirm.
 * Kids, payments and uniform purchases move here; the other parent record is removed.
 */
export default function MergeFamilyDialog(props) {
  return props.open ? <MergeBody {...props} /> : null;
}

function MergeBody({ guardian, onClose, onDone }) {
  const { t } = useI18n();
  const toast = useToast();
  const [text, setText] = useState('');
  const [found, setFound] = useState(null);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const query = text.trim();
  useEffect(() => {
    if (query.length < 2) return undefined;
    let live = true;
    const id = setTimeout(() => {
      api.guardians(query)
        .then((list) => { if (live) setFound(list.filter((g) => g.id !== guardian.id).slice(0, 8)); })
        .catch((err) => { if (live) setError(err); });
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [query, guardian.id]);

  const names = (g) => g.students.map((s) => s.name).join(', ') || '—';

  const merge = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.mergeGuardian(guardian.id, picked.id);
      toast.success(t('family.merged', { name: guardian.name }));
      onDone?.();
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      wide
      title={t('family.mergeTitle', { name: guardian.name })}
      onClose={onClose}
      footer={picked ? (
        <>
          <Button variant="ghost" icon={ArrowLeft} onClick={() => setPicked(null)}>{t('family.mergeBack')}</Button>
          <Button variant="secondary" data-autofocus onClick={onClose}>{t('common.cancel')}</Button>
          <Button icon={Merge} loading={busy} onClick={merge}>{t('family.mergeConfirm')}</Button>
        </>
      ) : <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>}
    >
      {picked ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FamilyBox label={t('family.mergeFrom')} g={picked} names={names(picked)} />
            <FamilyBox label={t('family.mergeInto')} g={guardian} names={names(guardian)} strong />
          </div>
          <p>{t('family.mergeText', { count: picked.students.length, n: picked.students.length, other: picked.name, name: guardian.name })}</p>
          <p className="text-muted">{t('family.mergeKeep', { name: guardian.name })}</p>
          <Notice tone="warn">{t('family.mergeFinal')}</Notice>
          <ErrorNote error={error} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label={t('family.mergeSearch')} hint={t('family.mergeSearchHint')}>
            <Input type="search" autoFocus value={text} onChange={(e) => { setText(e.target.value); if (e.target.value.trim().length < 2) setFound(null); }} />
          </Field>
          <ErrorNote error={error} />
          {found && query.length >= 2 ? (
            found.length ? (
              <ul className="flex flex-col gap-2" aria-label={t('search.results')}>
                {found.map((g) => (
                  <li key={g.id}>
                    <button type="button" onClick={() => setPicked(g)}
                      className="flex min-h-[64px] w-full items-center gap-4 rounded-xl border border-line-soft px-4 py-2 text-left transition-colors hover:border-brand hover:bg-tint">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{g.name}</span>
                        <span className="block truncate text-[0.9rem] text-muted">{names(g)}</span>
                      </span>
                      <span className="shrink-0 text-[0.9rem] text-muted">{displayPhone(g.phone)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted">{t('family.mergeNoMatch')}</p>
          ) : (
            <p className="flex items-center gap-2 text-muted"><Search className="h-4 w-4" aria-hidden="true" />{t('family.mergeStart')}</p>
          )}
        </div>
      )}
    </Dialog>
  );
}

function FamilyBox({ label, g, names, strong = false }) {
  return (
    <div className={clsx('rounded-2xl border p-4', strong ? 'border-brand bg-tint' : 'border-line-soft')}>
      <p className="text-[0.9rem] font-semibold text-muted">{label}</p>
      <p className="font-semibold text-ink">{g.name}</p>
      {hasRealPhone(g.phone) ? <p className="text-[0.9rem] text-muted">{displayPhone(g.phone)}</p> : null}
      <p className="mt-2">{names}</p>
    </div>
  );
}
