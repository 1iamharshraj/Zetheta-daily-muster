/**
 * Festival look for the whole app. HR picks Auto (each festival shows during its window), Off, or one festival.
 * Add a festival here and give it CSS under [data-fest="<id>"] in app/extra.css.
 */
export type FestivalId = 'christmas';
export type FestivalSetting = 'auto' | 'off' | FestivalId;
export type Festival = { id: FestivalId; name: string; greet: string; from: string; to: string };

/** from/to are 'MM-DD'; a window may wrap past New Year. */
export const FESTIVALS: Festival[] = [
  { id: 'christmas', name: 'Christmas', greet: 'Merry Christmas', from: '12-15', to: '01-01' },
];

export const FESTIVAL_OPTS: [FestivalSetting, string][] = [
  ['auto', 'Automatic (by date)'], ['off', 'Off'], ...FESTIVALS.map((f) => [f.id, `${f.name} (always on)`] as [FestivalSetting, string]),
];

export const asFestivalSetting = (v: unknown): FestivalSetting =>
  v === 'off' || FESTIVALS.some((f) => f.id === v) ? (v as FestivalSetting) : 'auto';

const inWindow = (md: string, f: Festival) => (f.from <= f.to ? md >= f.from && md <= f.to : md >= f.from || md <= f.to);

/** The festival to show on a date ('YYYY-MM-DD'), or null. */
export function activeFestival(setting: FestivalSetting | undefined, today: string): Festival | null {
  const st = asFestivalSetting(setting);
  if (st === 'off') return null;
  if (st !== 'auto') return FESTIVALS.find((f) => f.id === st) || null;
  const md = today.slice(5, 10);
  return FESTIVALS.find((f) => inWindow(md, f)) || null;
}
