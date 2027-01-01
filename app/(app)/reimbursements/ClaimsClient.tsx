'use client';
import { useState } from 'react';
import { Chip, Modal, useAction } from '@/components/ui';
import { submitClaim, cancelClaim, decideClaim } from '@/app/actions/claims';
import { CLAIM_CATEGORIES, CLAIM_STATUS, RECEIPT_MAX, rupees } from '@/lib/claims';
import { addD, fmtShort } from '@/lib/time';

export type Claim = {
  id: number; personId: number; name: string; spentOn: string; amountPaise: number; category: string; note: string;
  status: string; hrNote: string | null; decidedAt: string | null; paidAt: string | null; createdAt: string;
};

/** Photos and screenshots are shrunk to a readable JPEG (long side 1600 px) before upload; PDFs go as they are. */
async function readReceipt(file: File): Promise<string> {
  if (file.type === 'application/pdf') {
    if (file.size > 2_000_000) throw new Error('That PDF is over 2 MB. Take a photo or screenshot of it instead.');
    return await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); });
  }
  if (!file.type.startsWith('image/')) throw new Error('Use a photo, a screenshot or a PDF.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const W = img.naturalWidth, H = img.naturalHeight;
    if (!W || !H) throw new Error('Couldn’t read that image. Try another photo.');
    let max = 1600, d = '';
    for (let k = 0; k < 4; k++) {
      const s = Math.min(1, max / Math.max(W, H)), cv = document.createElement('canvas');
      cv.width = Math.round(W * s); cv.height = Math.round(H * s);
      const cx = cv.getContext('2d')!;
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      d = cv.toDataURL('image/jpeg', 0.82);
      if (d.length < 1_200_000) break;
      max = Math.round(max * 0.75);
    }
    return d;
  } catch (e) {
    throw e instanceof Error && e.message.startsWith('Couldn') ? e : new Error('Couldn’t read that image. Try a JPG or PNG.');
  } finally { URL.revokeObjectURL(url); }
}

const St = ({ s }: { s: string }) => <Chip c={CLAIM_STATUS[s]?.c}>{CLAIM_STATUS[s]?.l || s}</Chip>;
const Receipt = ({ id }: { id: number }) => <a className="link" href={`/api/receipts/${id}`} target="_blank" rel="noopener">View bill ↗</a>;

function NewClaim({ today, onClose }: { today: string; onClose: () => void }) {
  const [spentOn, setSpentOn] = useState(today);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState('');
  const [fileErr, setFileErr] = useState('');
  const [reading, setReading] = useState(false);
  const { run, pending } = useAction();
  const pick = async (f: File | undefined) => {
    setFileErr(''); setReceipt('');
    if (!f) return;
    setReading(true);
    try {
      const d = await readReceipt(f);
      if (d.length > RECEIPT_MAX) throw new Error('That file is too big. Use a photo or a PDF under 2 MB.');
      setReceipt(d);
    } catch (e) { setFileErr(e instanceof Error ? e.message : 'Couldn’t read that file.'); }
    setReading(false);
  };
  return (
    <Modal title="Claim a reimbursement" onClose={onClose}>
      <div className="form">
        <label>Date on the bill<input type="date" name="c-date" min={addD(today, -180)} max={today} value={spentOn} onChange={(e) => setSpentOn(e.target.value)} /></label>
        <label>Amount (₹)<input type="text" name="c-amount" inputMode="decimal" placeholder="e.g. 450" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label className="wide">What for<select name="c-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Pick one…</option>{CLAIM_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="wide">Details<input type="text" name="c-note" maxLength={300} placeholder="e.g. Cab to the HDFC meeting and back" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <label className="wide">Bill or payment screenshot
          <input type="file" name="c-file" accept="image/*,application/pdf" onChange={(e) => pick(e.target.files?.[0])} />
          {reading && <small className="muted">Reading…</small>}
          {fileErr && <small className="bad-t">{fileErr}</small>}
          {receipt.startsWith('data:image') && <img className="rcpt-prev" src={receipt} alt="Bill preview" />}
          {receipt.startsWith('data:application/pdf') && <small className="muted">PDF attached.</small>}
        </label>
      </div>
      <p className="note">Only money spent for work, with HR’s go-ahead where needed. HR sees the bill; you’ll be told when it’s approved and when it’s paid.</p>
      <div className="row end gap">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" name="c-submit" disabled={pending || reading || !receipt || !amount || !category || !note.trim()}
          onClick={() => run(() => submitClaim({ spentOn, amount, category, note, receipt }), onClose)}>Send to HR</button>
      </div>
    </Modal>
  );
}

function ReviewRow({ c, mine }: { c: Claim; mine: boolean }) {
  const [rejecting, setRejecting] = useState(false);
  const [why, setWhy] = useState('');
  const { run, pending } = useAction();
  return (
    <li className="rq" data-claim={c.id}>
      <div className="rq-main">
        <b>{rupees(c.amountPaise)} · {c.name}</b>
        <small className="muted">{c.category} · bill dated {fmtShort(c.spentOn)} · claimed {fmtShort(c.createdAt.slice(0, 10))}</small>
        <div className="quote">{c.note}</div>
        {c.hrNote && <small className="muted">HR: {c.hrNote}</small>}
        <Receipt id={c.id} />
      </div>
      <div className="rq-act">
        {c.status === 'pending' && !mine && (rejecting ? (
          <div className="row gap wrap">
            <input type="text" name="c-why" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why? e.g. Personal expense" aria-label="Reason" autoFocus />
            <button className="btn sm" disabled={pending} onClick={() => run(() => decideClaim(c.id, 'reject', why))}>Send</button>
            <button className="link" onClick={() => setRejecting(false)}>Back</button>
          </div>
        ) : (
          <div className="row gap">
            <button className="btn primary sm" name="c-approve" disabled={pending} onClick={() => run(() => decideClaim(c.id, 'approve'))}>Approve</button>
            <button className="btn sm" name="c-reject" disabled={pending} onClick={() => setRejecting(true)}>Reject</button>
          </div>
        ))}
        {c.status === 'pending' && mine && <><St s={c.status} /><small className="muted">Another HR person decides your own claim.</small></>}
        {c.status === 'approved' && <div className="row gap"><St s={c.status} /><button className="btn sm" name="c-paid" disabled={pending} onClick={() => run(() => decideClaim(c.id, 'paid'))}>Mark paid</button></div>}
        {(c.status === 'paid' || c.status === 'rejected') && <St s={c.status} />}
      </div>
    </li>
  );
}

export function ClaimsClient({ mine, today }: { mine: Claim[]; today: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const owed = mine.filter((c) => c.status === 'approved').reduce((n, c) => n + c.amountPaise, 0);
  const waiting = mine.filter((c) => c.status === 'pending').reduce((n, c) => n + c.amountPaise, 0);
  return (
    <>
      <div className="toolbar">
        <div><h2>Reimbursements</h2><p className="muted">Spent your own money on work? Claim it back with a photo of the bill or a screenshot of the payment.</p></div>
        <button className="btn primary" name="c-new" onClick={() => setOpen(true)}>+ New claim</button>
      </div>
      <div className="strip">
        <div className={waiting ? 'warn' : ''}><b>{rupees(waiting)}</b><span>Waiting for HR</span></div>
        <div className={owed ? 'ok' : ''}><b>{rupees(owed)}</b><span>Approved, to be paid</span></div>
        <div><b>{rupees(mine.filter((c) => c.status === 'paid').reduce((n, c) => n + c.amountPaise, 0))}</b><span>Paid to you</span></div>
      </div>
      <section className="card" id="mine">
        <div className="sec-h"><h3>Your claims</h3><span className="count">{mine.length}</span></div>
        {mine.length ? (
          <ul className="reqs">{mine.map((c) => (
            <li key={c.id} className="rq" data-claim={c.id}>
              <div className="rq-main">
                <b>{rupees(c.amountPaise)} · {c.category}</b>
                <small className="muted">Bill dated {fmtShort(c.spentOn)} · {c.note}</small>
                {c.hrNote && <small className="muted">HR: {c.hrNote}</small>}
                <Receipt id={c.id} />
              </div>
              <div className="rq-act row gap">
                <St s={c.status} />
                {c.status === 'pending' && <button className="link" disabled={pending} onClick={() => run(() => cancelClaim(c.id))}>Withdraw</button>}
              </div>
            </li>
          ))}</ul>
        ) : <p className="hint">No claims yet. Tap “New claim” and add a photo of the bill.</p>}
      </section>
      <p className="note">There’s no overtime or other extra pay. Approved reimbursements are the only payments on top of your salary.</p>
      {open && <NewClaim today={today} onClose={() => setOpen(false)} />}
    </>
  );
}

/** HR: claims waiting for a decision or payment, plus the last 90 days. */
export function ClaimsReview({ review, meId }: { review: Claim[]; meId: number }) {
  const toDecide = review.filter((c) => c.status === 'pending');
  const toPay = review.filter((c) => c.status === 'approved');
  const done = review.filter((c) => c.status === 'paid' || c.status === 'rejected');
  const sum = (cs: Claim[]) => rupees(cs.reduce((n, c) => n + c.amountPaise, 0));
  return (
    <>
      <div className="strip">
        <div className={toDecide.length ? 'warn' : ''}><b>{toDecide.length}</b><span>To decide · {sum(toDecide)}</span></div>
        <div className={toPay.length ? 'warn' : ''}><b>{toPay.length}</b><span>Approved, not paid · {sum(toPay)}</span></div>
        <div><b>{sum(done.filter((c) => c.status === 'paid'))}</b><span>Paid, last 90 days</span></div>
      </div>
      <section className="card" id="review">
        <div className="sec-h"><h3>Claims to review</h3>{toDecide.length ? <Chip c="warn">{toDecide.length} waiting</Chip> : <span className="count">none waiting</span>}</div>
        {toDecide.length + toPay.length ? <ul className="reqs">{[...toDecide, ...toPay].map((c) => <ReviewRow key={c.id} c={c} mine={c.personId === meId} />)}</ul>
          : <p className="hint">Nothing to decide. New claims show up here and in HR notifications.</p>}
        {done.length > 0 && (
          <details className="rq-done"><summary>Decided in the last 90 days ({done.length})</summary>
            <ul className="reqs">{done.map((c) => <ReviewRow key={c.id} c={c} mine={false} />)}</ul>
          </details>
        )}
      </section>
    </>
  );
}
