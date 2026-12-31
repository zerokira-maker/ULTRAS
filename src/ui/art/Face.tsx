import { memo, useId } from 'react';
import { SURFACE, contrast, hash, mix, pick, share } from './color';

/*
 * The bust of a person: flat shapes on a 96 x 96 grid. The id gives the traits, which never change; the age only
 * greys the hair, moves the hairline back and adds a few lines, so that the person stays the same over the years.
 */

const SKINS = ['#f0cdb0', '#f0cdb0', '#e8bf9f', '#e8bf9f', '#e8bf9f', '#deb08c', '#deb08c', '#deb08c', '#d09c76', '#d09c76', '#b98560', '#80543b'] as const;
const HAIRS = ['#1d1a1a', '#2b211d', '#2b211d', '#3c2a20', '#3c2a20', '#54392a', '#6e4c33', '#a57a4a', '#8a4527'] as const;
/** West African footballers: their own range of skins, dark hair and eyes. Every other country shares the general one. */
const DEEP = new Set(['NG', 'SN', 'CI', 'GH', 'CM', 'ML']);
const DEEP_SKINS = ['#9a6643', '#80543b', '#80543b', '#6b4430', '#6b4430', '#573727'] as const;
const DEEP_CUTS = ['buzz', 'buzz', 'crop', 'crop', 'curly'] as const;
const EYES = ['#3a2a20', '#3a2a20', '#4c3826', '#4a5a48', '#4b6478'] as const;
const CLOTHES = ['#2c313d', '#39404e', '#23272f', '#474b3d', '#2c3a52', '#4b3b3b', '#5a606c'] as const;

const CUTS = {
  office: ['crop', 'crop', 'side', 'buzz'],
  m: ['crop', 'crop', 'buzz', 'side', 'side', 'quiff', 'curly', 'long'],
  f: ['straight', 'straight', 'bob', 'tail', 'curls', 'fringe', 'side'],
} as const;
type Cut = (typeof CUTS)['m' | 'f' | 'office'][number];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export interface FaceProps {
  id: string;
  age: number;
  gender: 'm' | 'f';
  colors: readonly [string, string];
  size: number;
  /** What he wears: the people of the curva, the president, the coach, a footballer. */
  wear?: 'fan' | 'suit' | 'track' | 'kit' | undefined;
  /** Country code, where the game knows it. */
  nationality?: string | undefined;
  label?: string;
}

/** Hair in front of the face; `hl` is the height of the hairline, l and r the sides of the head. */
function front(cut: Cut, l: number, r: number, hl: number, bald: number) {
  if (bald > 0.75) {
    // Only the sides are left.
    return `M${l - 1} 45C${l - 2.5} 37 ${l - 1} 31 ${l + 3} 28C${l + 2} 33 ${l + 2.5} 39 ${l + 1} 45ZM${r + 1} 45C${r + 2.5} 37 ${r + 1} 31 ${r - 3} 28C${r - 2} 33 ${r - 2.5} 39 ${r - 1} 45Z`;
  }
  const t = hl - bald * 5; // the middle
  const s = hl + 1 - bald * 9; // the temples
  const sides = (top: number, out: number) => `M${l - 1} 45C${l - out} ${top} ${r + out} ${top} ${r + 1} 45L${r - 1} 45C${r - 1} 39 ${r - 2} ${s + 4} ${r - 4} ${s}`;
  switch (cut) {
    case 'buzz':
      return `${sides(12.5, 2)}Q48 ${t - 2} ${l + 4} ${s}C${l + 2} ${s + 4} ${l + 1} 39 ${l + 1} 45Z`;
    case 'side':
    case 'fringe':
      if (cut === 'fringe') return `${sides(7, 5)}L${r - 3} 38Q48 34.5 ${l + 3} 38L${l + 1} 45Z`;
      return `M${l - 1} 45C${l - 4} 14 ${l + 4} 12 40 12C54 8 ${r + 5} 14 ${r + 1} 45L${r - 1} 45C${r - 1} 40 ${r - 1.5} ${s + 5} ${r - 3} ${s + 2}C54 ${t + 2} 44 ${t} 39 ${t - 5}C38 ${t - 1} ${l + 5} ${s} ${l + 3} ${s + 3}C${l + 1.5} ${s + 6} ${l + 1} 40 ${l + 1} 45Z`;
    case 'quiff':
      return `M${l - 1} 45C${l - 2} 34 ${l - 1} 26 ${l + 2} 23C${l + 1} 14 40 9 50 10C60 9 ${r + 3} 14 ${r - 1} 24C${r + 1} 28 ${r + 2} 35 ${r + 1} 45L${r - 1} 45C${r - 1} 38 ${r - 2} ${s + 3} ${r - 4} ${s}Q50 ${t - 5} ${l + 4} ${s}C${l + 2} ${s + 3} ${l + 1} 38 ${l + 1} 45Z`;
    case 'straight':
    case 'bob':
    case 'long':
      return `M${l - 2} 50C${l - 5} 12 40 13 47 13C56 13 ${r + 5} 12 ${r + 2} 50C${r + 1} 42 ${r - 1} ${s + 6} ${r - 4} ${s + 2}C56 ${t} 50 ${t - 4} 47 ${t - 7}C45 ${t - 3} 40 ${t} ${l + 4} ${s + 2}C${l + 1} ${s + 6} ${l - 1} 42 ${l - 2} 50Z`;
    default:
      return `${sides(10.5, 3)}Q${r - 8} ${t - 1} 48 ${t - 1.5}Q${l + 8} ${t - 1} ${l + 4} ${s}C${l + 2} ${s + 4} ${l + 1} 39 ${l + 1} 45Z`;
  }
}

/** Curls: rounds along the top of the head. */
function curls(l: number, r: number, full: boolean) {
  const w = (r - l) / 2 + 1;
  const from = full ? -40 : 8;
  const n = full ? 13 : 9;
  return Array.from({ length: n }, (_, i) => {
    const a = ((from + ((180 - from * 2) * i) / (n - 1)) * Math.PI) / 180;
    return <circle key={i} cx={48 - Math.cos(a) * w} cy={35 - Math.sin(a) * (full ? 19 : 17)} r={full ? 7.5 : 5.6} />;
  });
}

export const Face = memo(function Face({ id, age, gender, colors, size, wear = 'fan', nationality, label }: FaceProps) {
  const clip = useId();
  const small = size < 48;
  // Small, a footballer is framed lower: the shirt has to show.
  const [bx, by, bs] = wear === 'kit' ? [11, 13, 74] : [15, 9, 66];
  const [c1, c2] = colors;
  const man = gender === 'm';

  // Traits: fixed for life.
  const deepSkin = nationality !== undefined && DEEP.has(nationality);
  const skin = pick(id, 'skin', deepSkin ? DEEP_SKINS : SKINS);
  const natural = deepSkin ? HAIRS[0] : pick(id, 'hair', HAIRS);
  const cut: Cut = deepSkin && man ? pick(id, 'cut', DEEP_CUTS) : pick(id, 'cut', CUTS[man && (wear === 'suit' || wear === 'track') ? 'office' : gender]);
  const w = (man ? 16.5 : 15.5) + share(id, 'wide') * 2.2;
  const jaw = (man ? 10.5 : 8) + share(id, 'jaw') * 3.5;
  const chin = (man ? 63.5 : 62) + share(id, 'chin') * 3;
  const eyeGap = 7 + share(id, 'eyes') * 1.2;
  const brow = share(id, 'brow');
  const nose = share(id, 'nose') * 1.8;
  const greysAt = 38 + share(id, 'grey') * 16;
  const balding = man && share(id, 'bald') < 0.42 ? 0.6 + share(id, 'baldness') * 0.5 : 0.15;
  const beardStyle = man ? pick(id, 'beard', ['none', 'none', 'stubble', 'stubble', 'full', 'full', 'moustache', 'goatee'] as const) : 'none';
  const glasses = wear !== 'kit' && share(id, 'glasses') < (age > 50 ? 0.42 : 0.2);

  // Age.
  const grey = clamp((age - greysAt) / 20);
  const hair = mix(natural, '#c9cbce', grey * 0.88);
  const bald = man ? clamp((age - 26) / 34) * balding : 0;
  const lines = clamp((age - 36) / 34);
  const beard = age < 19 ? 'none' : beardStyle;
  const hl = 31.5 - share(id, 'line') * 2.5;

  const shade = mix(skin, '#6b3a2a', 0.3);
  const deep = mix(skin, '#4a2218', 0.55);
  const l = 48 - w;
  const r = 48 + w;
  const head = `M${l} 38C${l} 15.5 ${r} 15.5 ${r} 38C${r} 50 ${48 + jaw + 1} ${chin - 4} ${48 + jaw * 0.5} ${chin}Q48 ${chin + 2} ${48 - jaw * 0.5} ${chin}C${48 - jaw - 1} ${chin - 4} ${l} 50 ${l} 38Z`;
  const jawline = `C${r} 50 ${48 + jaw + 1} ${chin - 4} ${48 + jaw * 0.5} ${chin}Q48 ${chin + 2} ${48 - jaw * 0.5} ${chin}C${48 - jaw - 1} ${chin - 4} ${l} 50 ${l} 42`;
  const back = mix(hair, '#000000', 0.28);

  // Clothes. The scarf and the hood carry the colours of the club.
  const outfit = wear === 'fan' ? pick(id, 'outfit', ['hood', 'hood', 'jacket', 'jacket', 'tee'] as const) : wear;
  const scarf = wear === 'fan' && hash(`scarf:${id}`) % 5 < 3;
  const beanie = wear === 'fan' && !small && man && hash(`beanie:${id}`) % 9 === 0;
  const clubCloth = contrast(c1, SURFACE) < 1.25 ? mix(c1, '#ffffff', 0.16) : c1;
  const cloth = wear === 'track' || wear === 'kit' || (outfit === 'hood' && share(id, 'clubhood') < 0.4) ? clubCloth : wear === 'suit' ? pick(id, 'suit', ['#252a35', '#2b3448', '#3b3e46'] as const) : pick(id, 'cloth', CLOTHES);
  const seam = mix(cloth, contrast(cloth, '#ffffff') < 3 ? '#000000' : '#ffffff', 0.25);

  return (
    <svg width={size} height={size} viewBox={small ? `${bx} ${by} ${bs} ${bs}` : '0 0 96 96'} style={{ flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <clipPath id={clip}>{small ? <rect x={bx} y={by} width={bs} height={bs} rx="10" /> : <rect width="96" height="96" rx="10" />}</clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0 0h96v96H0Z" fill={mix(mix(SURFACE, c1, 0.4), '#8c96aa', 0.18)} />
        <path d="M48 0h48v96H48Z" fill="#000" opacity=".12" />

        {/* behind the head */}
        <g fill={back}>
          {(cut === 'straight' || cut === 'long') && <path d={`M${l - 4} 38C${l - 6} 9 ${r + 6} 9 ${r + 4} 38L${r + 5} ${cut === 'long' ? 70 : 82}H${l - 5}Z`} />}
          {(cut === 'bob' || cut === 'fringe') && <path d={`M${l - 4} 38C${l - 6} 9 ${r + 6} 9 ${r + 4} 38L${r + 5} 62Q48 70 ${l - 5} 62Z`} />}
          {cut === 'curls' && curls(l, r, true)}
          {cut === 'tail' && <path d={`M${r - 6} 20C${r + 14} 20 ${r + 13} 50 ${r + 5} 74C${r + 1} 66 ${r + 5} 40 ${r - 4} 32Z`} />}
        </g>
        {outfit === 'hood' && <path d="M22 80C22 62 34 58 48 58s26 4 26 22Z" fill={mix(cloth, '#000000', 0.4)} />}

        {/* neck and shoulders */}
        <path d={`M${man ? 38.5 : 40.5} 54h${man ? 19 : 15}v18l6 6-15.5 10L32.5 78l6-6Z`} fill={shade} />
        <path d="M6 98C7 83 17 78 35 73C38 82 58 82 61 73C79 78 89 83 90 98Z" fill={cloth} />
        <path d="M48 79.500C54 79.5 59.5 77.5 61 73C79 78 89 83 90 98H48Z" fill="#000" opacity=".14" />
        {outfit === 'hood' && <path d="M32 73.500C36 84 60 84 64 73.500M42 82v9M54 82v9" fill="none" stroke={seam} strokeWidth="2" strokeLinecap="round" />}
        {outfit === 'jacket' && <path d="M35 73l5 9 8 1 8-1 5-9M48 83v14" fill="none" stroke={seam} strokeWidth="2" strokeLinejoin="round" />}
        {outfit === 'track' && <><path d="M35 73l4 9 9 3 9-3 4-9M48 85v12" fill="none" stroke={c2} strokeWidth="2.5" strokeLinejoin="round" /><path d="M19 79l-6 19M77 79l6 19" stroke={c2} strokeWidth="2.5" /></>}
        {outfit === 'kit' && (
          <>
            <path d="M34 73C38 84 58 84 62 73" fill="none" stroke={contrast(clubCloth, c2) < 1.3 ? seam : c2} strokeWidth="4" />
            <path d="M19 78 11 98M77 78l8 20" stroke={contrast(clubCloth, c2) < 1.3 ? seam : c2} strokeWidth="4" />
          </>
        )}
        {outfit === 'suit' && (
          <>
            <path d="M37 73.5 48 98 59 73.5 56 72 48 79 40 72Z" fill="#e8eaee" />
            <path d="M46 80h4l1.5 4L50 98h-4l-1.5-14Z" fill={contrast(c1, '#e8eaee') < 1.8 ? c2 : c1} />
            <path d="M36.5 73 30 81l7 2-3 4 12 11M59.5 73 66 81l-7 2 3 4-12 11" fill="none" stroke={seam} strokeWidth="1.8" strokeLinejoin="round" />
          </>
        )}

        {/* head */}
        <path d={`M${l + 1} 41c-4.5-2-5 9 .8 9.500ZM${r - 1} 41c4.5-2 5 9-.8 9.500Z`} fill={shade} />
        <path d={head} fill={skin} />
        <path d={`M${r} 38C${r} 50 ${48 + jaw + 1} ${chin - 4} ${48 + jaw * 0.5} ${chin}Q50 ${chin + 1.2} 48 ${chin + 1}C${48 + jaw * 0.7} ${chin - 5} ${r - 5} 50 ${r - 5} 34Z`} fill={shade} opacity=".45" />

        {/* beard, under the mouth */}
        {(beard === 'full' || beard === 'stubble') && (
          <path d={`M${r} 42${jawline}L${l + 2} 46C${l + 3.5} 53 ${l + 7} 54.5 41 53.500Q48 51.5 55 53.500C${r - 7} 54.5 ${r - 3.5} 53 ${r - 2} 46Z`} fill={hair} opacity={beard === 'full' ? 0.95 : 0.26} />
        )}
        {beard === 'goatee' && <path d={`M41 54Q48 51.5 55 54L54.5 60C54 ${chin + 1} 51 ${chin + 2} 48 ${chin + 2}S42 ${chin + 1} 41.5 60Z`} fill={hair} opacity=".95" />}
        {beard === 'moustache' && <path d="M40 56.500C42 52.8 46 52.6 48 53.8 50 52.6 54 52.8 56 56.5 53 56 50 56 48 55.6 46 56 43 56 40 56.500Z" fill={hair} />}

        {/* lines of the years */}
        {lines > 0.05 && !small && (
          <g fill="none" stroke={deep} strokeWidth="1" strokeLinecap="round" opacity={0.2 + lines * 0.45}>
            <path d={`M${l + 5} 49.500q3 1.5 5.5.5M${r - 5} 49.500q-3 1.5-5.5.5`} />
            {lines > 0.3 && <path d="M42 52.500q-2.5 2.5-2.8 5M54 52.500q2.5 2.5 2.8 5" />}
            {lines > 0.5 && bald < 0.95 && <path d="M41 35q7-1.2 14 0M43 32.300q5-1 10 0" />}
          </g>
        )}

        {/* eyes, brows, nose, mouth */}
        {[-1, 1].map((side) => {
          const x = 48 + side * eyeGap;
          return (
            <g key={side}>
              {!small && <path d={`M${x - 3.6} 44.200Q${x} 40.8 ${x + 3.6} 44.200Q${x} 46.6 ${x - 3.6} 44.200Z`} fill="#f3efe9" />}
              <circle cx={x} cy="43.8" r={small ? 2.1 : 1.7} fill={small ? '#2a1f1a' : deepSkin ? EYES[0] : pick(id, 'eye', EYES)} />
              {!small && <path d={`M${x - 3.8} 44Q${x} 40.6 ${x + 3.8} 44`} fill="none" stroke={man ? deep : '#2a1f1a'} strokeWidth={man ? 1.1 : 1.5} strokeLinecap="round" />}
              <path d={`M${x - side * 3.6} ${39.6 - brow * 0.6}Q${x + side * 1} ${37.6 - brow} ${x + side * 4.6} ${39.8}`} fill="none" stroke={mix(hair, '#000000', 0.2)} strokeWidth={(man ? 1.9 : 1.3) + brow * 0.7} strokeLinecap="round" />
            </g>
          );
        })}
        <path d={`M49.5 44.500l${1.6 + nose * 0.5} 6.500q-1.5 1.5-${4.2 + nose * 0.4} .6`} fill="none" stroke={deep} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity=".6" />
        {man
          ? <path d="M43.8 57.600Q48 58.7 52.2 57.4" fill="none" stroke={beard === 'full' || beard === 'goatee' ? mix(skin, '#7a3a30', 0.35) : mix(deep, '#5a2420', 0.3)} strokeWidth="1.7" strokeLinecap="round" />
          : <path d="M43.6 57.300Q46 55.7 48 56.4 50 55.7 52.4 57.3 48 60.5 43.6 57.300Z" fill={mix(skin, '#a03c40', 0.55)} />}

        {/* hair, or a cap */}
        {beanie ? (
          <>
            <path d={`M${l - 2} 34C${l - 3} 8 ${r + 3} 8 ${r + 2} 34Z`} fill={clubCloth} />
            <path d={`M${l - 3} 28.500h${w * 2 + 6}a1.5 1.5 0 0 1 1.5 1.500v4a1.5 1.5 0 0 1-1.5 1.500H${l - 3}A1.5 1.5 0 0 1 ${l - 4.5} 34v-4a1.5 1.5 0 0 1 1.5-1.500Z`} fill={contrast(clubCloth, c2) < 1.3 ? seam : c2} />
          </>
        ) : (
          <g fill={hair}>
            <path d={front(cut, l, r, hl, bald)} opacity={cut === 'buzz' ? 0.62 : 1} />
            {cut === 'curly' && bald < 0.6 && curls(l, r, false)}
            {cut === 'curls' && curls(l, r, false)}
          </g>
        )}
        {glasses && (
          <g fill="none" stroke="#14171d" strokeWidth={small ? 2.2 : 1.6}>
            <rect x={48 - eyeGap - 5.3} y="40" width="10.3" height="8" rx="2.8" /><rect x={48 + eyeGap - 5} y="40" width="10.3" height="8" rx="2.8" />
            <path d={`M${48 - eyeGap + 5} 43q${eyeGap - 5}-1.5 ${eyeGap * 2 - 10} 0M${48 - eyeGap - 5.3} 43 ${l} 42M${48 + eyeGap + 5.3} 43 ${r} 42`} />
          </g>
        )}

        {/* scarf */}
        {scarf && (
          <>
            <path d="M31 69.500C35 76 61 76 65 69.500L67.5 77C61 87 35 87 28.5 77Z" fill={clubCloth} />
            <path d="M37 73.300l-2 8.6 5 1.7 1.5-9.100ZM46.3 74.700h3.400l.6 9.600h-4.600ZM54.5 74.500l4.5-1.2 2 8.6-5 1.700Z" fill={c2} />
            <path d="M55 82.500l9-3.5 4 19H57Z" fill={clubCloth} /><path d="M56 87.500l9.8-2.5.9 4.2-10.4 2.300Z" fill={c2} />
            <path d="M28.5 77C35 87 61 87 67.5 77" fill="none" stroke="#000" strokeWidth="1.4" opacity=".28" />
          </>
        )}
      </g>
    </svg>
  );
});
