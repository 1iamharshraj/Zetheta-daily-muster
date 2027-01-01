import Link from 'next/link';
import { shortName } from '@/lib/names';
import { SubNav } from '@/components/SubNav';

export function RecordHead({ p }: { p: { id: number; fullName: string; empNo: string; email: string | null } }) {
  return (
    <>
      <div className="toolbar"><div>
        <Link className="link back" href="/hr/records">← Back to employee records</Link>
        <h2 className="nmh">{shortName(p.fullName)}<span className="eno-tag">{p.empNo}</span></h2>
        {p.email && <span className="role">{p.email}</span>}
      </div><Link className="btn sm" href={`/team/${p.id}`}>Attendance &amp; tasks</Link></div>
      <SubNav label="Record sections" items={[
        { h: `/hr/records/${p.id}`, l: 'Employment & personal' },
        { h: `/hr/records/${p.id}/bank`, l: 'Bank & IDs' },
      ]} />
    </>
  );
}
