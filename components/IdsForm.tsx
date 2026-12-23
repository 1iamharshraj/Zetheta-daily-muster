'use client';
import { useState } from 'react';
import { Icon } from './Icon';
import { useAction } from './ui';
import { revealIds, saveIds } from '@/app/actions/profile';
import { ACCT_TYPES, ID_KEYS, ID_LABEL, SECRET_KEYS, checkId, emptyIds, normId, type IdKey, type Ids } from '@/lib/ids';

const HINT: Partial<Record<IdKey, string>> = { pan: 'ABCDE1234F', aadhaar: '12 digits', bankAcct: '9 to 18 digits', ifsc: 'HDFC0001234' };
const isSecret = (k: IdKey) => SECRET_KEYS.includes(k);

/** Bank details, PAN and Aadhaar. Saved numbers arrive masked; "Show full numbers" fetches them (audited). */
export function IdsForm({ personId, masked: initial, ready, hr }: { personId?: number; masked: Ids | null; ready: boolean; hr: boolean }) {
  const [masked, setMasked] = useState<Ids>(initial || emptyIds());
  const blank = (m: Ids): Ids => ({ ...m, pan: '', aadhaar: '', bankAcct: '' });
  const [v, setV] = useState<Ids>(() => blank(initial || emptyIds()));
  const [shown, setShown] = useState(false);
  const [full, setFull] = useState<Ids | null>(null);
  const [confirm, setConfirm] = useState('');
  const { run, pending, toast } = useAction();
  const who = hr ? 'the employee' : 'you';

  if (!ready) {
    return (
      <section className="card" id="bank-ids"><div className="sec-h"><h3>Bank and ID details</h3></div>
        <p className="note">Secure storage for bank, PAN and Aadhaar numbers isn’t switched on yet. The admin needs to add the DATA_KEY setting.</p>
      </section>
    );
  }

  const set = (k: IdKey, x: string) => setV((o) => ({ ...o, [k]: x }));
  // A new account number was typed (not just the saved one shown): ask for it twice.
  const acctNew = normId('bankAcct', v.bankAcct);
  const acctTyped = acctNew && acctNew !== full?.bankAcct ? acctNew : '';

  const reveal = () => run(async () => {
    const r = await revealIds(personId);
    if (r.ids) { setFull(r.ids); setV(r.ids); setShown(true); setConfirm(''); }
    return { error: r.error };
  });
  const hide = () => { setShown(false); setFull(null); setConfirm(''); setV((o) => blank(o)); };

  const save = () => {
    const out: Partial<Record<IdKey, string | null>> = {};
    for (const k of ID_KEYS) {
      const x = normId(k, v[k]);
      if (isSecret(k) && !shown && !x) { out[k] = null; continue; } // untouched: keep
      const err = checkId(k, x);
      if (err) { toast(err); return; }
      out[k] = x;
    }
    if (acctTyped && normId('bankAcct', confirm) !== acctTyped) { toast('The two account numbers don’t match.'); return; }
    run(async () => {
      const r = await saveIds(personId, out);
      if (r.masked) { setMasked(r.masked); setV(blank(r.masked)); setShown(false); setFull(null); setConfirm(''); }
      return r;
    });
  };

  const input = (k: IdKey, cls: string) => {
    const sec = isSecret(k);
    const ph = sec && !shown && masked[k] ? `Saved: ${masked[k]}` : HINT[k];
    if (k === 'acctType') {
      return (
        <label className={'fl ' + cls} key={k}><span>{ID_LABEL[k]}</span>
          <select value={v[k]} onChange={(e) => set(k, e.target.value)}><option value="">Select…</option>{ACCT_TYPES.map((o) => <option key={o}>{o}</option>)}</select>
        </label>
      );
    }
    return (
      <label className={'fl ' + cls} key={k}>
        <span>{ID_LABEL[k]}{k === 'aadhaar' && <> <small className="muted">(voluntary)</small></>}</span>
        <input type="text" name={'id-' + k} value={v[k]} placeholder={ph} autoComplete="off" spellCheck={false}
          inputMode={k === 'aadhaar' || k === 'bankAcct' ? 'numeric' : undefined}
          maxLength={k === 'aadhaar' ? 14 : k === 'bankAcct' ? 20 : k === 'pan' ? 10 : k === 'ifsc' ? 11 : 80}
          className={sec ? 'mono' : undefined}
          onChange={(e) => set(k, k === 'pan' || k === 'ifsc' ? e.target.value.toUpperCase() : e.target.value)} />
      </label>
    );
  };

  const any = ID_KEYS.some((k) => masked[k]);
  return (
    <section className="card" id="bank-ids">
      <div className="sec-h"><h3>Bank and ID details</h3>
        <span className="count"><Icon n="lock" /> Encrypted. Only {who} and HR can see these</span></div>
      <h4 className="adh">Identity</h4>
      <div className="form form6">{input('pan', '')}{input('aadhaar', '')}</div>
      <h4 className="adh">Bank account for salary</h4>
      <div className="form form6">
        {input('bankHolder', '')}{input('acctType', '')}
        {input('bankAcct', '')}
        {acctTyped ? (
          <label className="fl"><span>Type the account number again</span>
            <input type="text" name="id-bankAcct2" className="mono" value={confirm} inputMode="numeric" maxLength={20} autoComplete="off"
              onChange={(e) => setConfirm(e.target.value)} onPaste={(e) => e.preventDefault()} />
          </label>
        ) : input('ifsc', '')}
        {acctTyped ? input('ifsc', 't2') : null}
        {input('bankName', acctTyped ? 't2' : '')}{input('bankBranch', acctTyped ? 't2' : '')}
      </div>
      <p className="note">Saved numbers show only their last 4 characters. To change one, type the new number over it; leave it empty to keep it.
        Aadhaar is voluntary: {hr ? 'the employee doesn’t' : 'you don’t'} have to give it. Every time someone views the full numbers, it’s recorded.</p>
      <div className="row end gap">
        {any && (shown
          ? <button type="button" className="btn" onClick={hide}><Icon n="lock" /> Hide numbers</button>
          : <button type="button" className="btn" disabled={pending} onClick={reveal}>Show full numbers</button>)}
        <button type="button" className="btn primary" disabled={pending} onClick={save}>{pending ? 'Saving…' : 'Save bank and ID details'}</button>
      </div>
    </section>
  );
}
