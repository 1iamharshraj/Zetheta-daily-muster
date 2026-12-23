import { safeLink, slotLabel, untilLabel, type TaskExtra } from '@/lib/tasks';

/** Time slot, meeting badge, link and note under a task. Renders nothing when there are none. */
export function TaskExtras({ x, compact }: { x: TaskExtra; compact?: boolean }) {
  const link = x.link ? safeLink(x.link) : '';
  if (!x.from && !x.meeting && !link && !x.note && !x.until) return null;
  const host = link ? new URL(link).hostname.replace(/^www\./, '') : '';
  const isMeet = /meet\.google|zoom\.us|teams\.microsoft|teams\.live|webex|whereby/.test(host);
  return (
    <span className={'textra' + (compact ? ' compact' : '')}>
      {!compact && (x.meeting || x.from) && <span className={'tslot' + (x.meeting ? ' meet' : '')}>{x.meeting ? 'Meeting' : 'Time'}{x.from ? ' · ' + slotLabel(x) : ''}</span>}
      {x.until && !compact && <span className="tslot">{untilLabel(x)}</span>}
      {link && <a className="tlink" href={link} target="_blank" rel="noopener noreferrer">{isMeet ? 'Join' : 'Open link'} ↗<small>{host}</small></a>}
      {x.note && !compact && <span className="tnote">{x.note}</span>}
    </span>
  );
}
