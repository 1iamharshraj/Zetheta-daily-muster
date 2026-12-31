'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal, useAction } from '@/components/ui';
import { savePolicy, archivePolicy, ackPolicy } from '@/app/actions/policies';

export type PolicyDraft = { id?: number; title: string; kind: string; summary: string; body: string; mustAck: boolean; hasPdf?: boolean };

const readPdf = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); });

function Editor({ d, onClose }: { d: PolicyDraft; onClose: () => void }) {
  const [v, setV] = useState(d);
  const [pdf, setPdf] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const { run, pending } = useAction();
  const router = useRouter();
  const set = (k: keyof PolicyDraft, x: string | boolean) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Modal title={d.id ? 'Edit document' : 'Add a policy, procedure or manual'} onClose={onClose} wide>
      <div className="form">
        <label className="wide">Title<input type="text" name="p-title" maxLength={120} value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Employee Handbook" /></label>
        <label>Type<select name="p-kind" value={v.kind} onChange={(e) => set('kind', e.target.value)}>
          <option value="policy">Policy</option><option value="procedure">Procedure</option><option value="manual">Employee manual</option></select></label>
        <label className="chk"><input type="checkbox" name="p-ack" checked={v.mustAck} onChange={(e) => set('mustAck', e.target.checked)} /> Everyone must read and acknowledge it</label>
        <label className="wide">One-line summary<input type="text" name="p-summary" maxLength={300} value={v.summary} onChange={(e) => set('summary', e.target.value)} /></label>
        <label className="wide">Text <span className="muted">(“## ” for a heading, “- ” for a list, **bold**)</span>
          <textarea name="p-body" rows={16} value={v.body} onChange={(e) => set('body', e.target.value)} /></label>
        <label className="wide">PDF <span className="muted">(optional, under 5 MB{d.hasPdf ? '; one is attached already' : ''})</span>
          <input type="file" name="p-pdf" accept="application/pdf" onChange={async (e) => {
            setErr(''); const f = e.target.files?.[0]; if (!f) return;
            if (f.type !== 'application/pdf' || f.size > 5_000_000) { setErr('Use a PDF under 5 MB.'); return; }
            setPdf(await readPdf(f));
          }} />
          {err && <small className="bad-t">{err}</small>}
          {d.hasPdf && pdf === undefined && <button type="button" className="link" onClick={() => setPdf(null)}>Remove the attached PDF</button>}
          {pdf === null && <small className="muted">The PDF will be removed when you save.</small>}
        </label>
      </div>
      {v.mustAck && d.id && <p className="note">Changing the text or the PDF asks everyone to acknowledge it again.</p>}
      <div className="row end gap">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" name="p-save" disabled={pending} onClick={() => run(() => savePolicy({ ...v, pdf }), (r) => { onClose(); const slug = (r as { slug?: string } | undefined)?.slug; if (!d.id && slug) router.push("/policies/" + slug); })}>Save</button>
      </div>
    </Modal>
  );
}

export function AddPolicyButton() {
  const [open, setOpen] = useState(false);
  return (<>
    <button className="btn primary" name="p-new" onClick={() => setOpen(true)}>+ Add document</button>
    {open && <Editor d={{ title: '', kind: 'policy', summary: '', body: '', mustAck: false }} onClose={() => setOpen(false)} />}
  </>);
}

export function PolicyHrBar({ d }: { d: PolicyDraft }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  return (<div className="row gap">
    <button className="btn sm" name="p-edit" onClick={() => setOpen(true)}>Edit</button>
    <button className="btn sm" disabled={pending} onClick={() => { if (confirm(`Remove “${d.title}” from Policies? Acknowledgements are kept.`)) run(() => archivePolicy(d.id!), () => router.push('/policies')); }}>Remove</button>
    {open && <Editor d={d} onClose={() => setOpen(false)} />}
  </div>);
}

export function AckButton({ id }: { id: number }) {
  const [sure, setSure] = useState(false);
  const { run, pending } = useAction();
  return (
    <div className="ackbox">
      <label className="chk"><input type="checkbox" name="p-sure" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I have read and understood this document.</label>
      <button className="btn primary" name="p-ackbtn" disabled={!sure || pending} onClick={() => run(() => ackPolicy(id))}>Acknowledge</button>
    </div>
  );
}
