import type { Muscle } from '../db/types';

/**
 * Mapa muscular estilizado (frente e costas). O músculo principal fica a dourado,
 * os secundários a dourado translúcido. Geometria desenhada para o lado esquerdo e espelhada.
 */
type Region = { m: Muscle; d: string };

const FRONT: Region[] = [
  { m: 'Ombros', d: 'M33 33 Q24 35 23.5 46 Q28 43 34 41 Z' },
  { m: 'Peito', d: 'M36 35.5 Q47 33.5 49.3 35.5 L49.3 50 Q42 53.5 35.5 49.5 Q33.5 42 36 35.5 Z' },
  { m: 'Bíceps', d: 'M23 49 Q21 56 22 64 Q25 66 28 63 Q29 55 27.5 48 Q25 47 23 49 Z' },
  { m: 'Antebraço', d: 'M21 72 Q18 84 19 98 L22.5 98.5 Q26.5 85 27 73 Q24 71 21 72 Z' },
  { m: 'Abdominais', d: 'M43.5 55 L49.3 55 L49.3 92 Q46 94 43.5 92 Q42.5 74 43.5 55 Z' },
  { m: 'Quadríceps', d: 'M36.5 110 Q33.5 130 37.5 149 L46.5 149 Q49 130 48.5 113 Q42 108 36.5 110 Z' },
  { m: 'Gémeos', d: 'M38 156 Q36.5 170 39.5 186 L43 186 Q44 170 43 156 Z' },
  { m: 'Trapézio', d: 'M44 28.5 Q40 31 36.5 32.5 L45 32.5 Z' }
];

const BACK: Region[] = [
  { m: 'Trapézio', d: 'M49.3 27 L38 33.5 Q44 38 49.3 48 Z' },
  { m: 'Ombros', d: 'M33 33 Q24 35 23.5 46 Q28 43 34 41 Z' },
  { m: 'Costas', d: 'M36 40 Q33.5 60 41 80 L49.3 86 L49.3 50 Q43 41 36 40 Z' },
  { m: 'Tríceps', d: 'M23 49 Q21 56 22 64 Q25 66 28 63 Q29 55 27.5 48 Q25 47 23 49 Z' },
  { m: 'Antebraço', d: 'M21 72 Q18 84 19 98 L22.5 98.5 Q26.5 85 27 73 Q24 71 21 72 Z' },
  { m: 'Glúteos', d: 'M36 96 Q34 108 38 113 Q45 116 49.3 111 L49.3 97 Q43 93 36 96 Z' },
  { m: 'Isquiotibiais', d: 'M37 117 Q34.5 133 38 149 L46.5 149 Q48.5 133 48 118 Q42 116 37 117 Z' },
  { m: 'Gémeos', d: 'M37.5 154 Q35 167 39 182 L44.5 182 Q47 167 45.5 154 Q41 152 37.5 154 Z' }
];

const BODY = 'M50 4 a9.5 11 0 1 1 -0.01 0 Z M45 24 L55 24 L55 29 L45 29 Z ' +
  'M33 31 Q50 26 67 31 Q76 33 77 46 Q80 60 79 72 Q82 86 81 99 L77.5 100 Q74 86 73 73 L70 52 Q69 74 66 92 L64.5 104 ' +
  'Q65 130 62 150 Q64 170 60.5 190 L54.5 190 Q53 170 53.5 150 Q51.5 130 50 112 Q48.5 130 46.5 150 Q47 170 45.5 190 L39.5 190 ' +
  'Q36 170 38 150 Q35 130 35.5 104 L34 92 Q31 74 30 52 L27 73 Q26 86 22.5 100 L19 99 Q18 86 21 72 Q20 60 23 46 Q24 33 33 31 Z';

function Figure({ regions, primary, secondary, label }: { regions: Region[]; primary: Muscle; secondary: Muscle[]; label: string }) {
  const fill = (m: Muscle) => (m === primary ? 'var(--accent)' : secondary.includes(m) ? 'rgba(201,169,110,0.42)' : 'var(--surface-3)');
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
      <svg viewBox="0 0 100 196" width="100%" style={{ maxWidth: 140 }} aria-hidden="true">
        <path d={BODY} fill="var(--surface-2)" stroke="var(--line)" strokeWidth="0.6" />
        {regions.map((r, i) => (
          <g key={i} fill={fill(r.m)}>
            <path d={r.d} />
            <path d={r.d} transform="translate(100 0) scale(-1 1)" />
          </g>
        ))}
      </svg>
      <figcaption className="label">{label}</figcaption>
    </figure>
  );
}

export function MuscleMap({ primary, secondary = [] }: { primary: Muscle; secondary?: Muscle[] }) {
  const desc = `Músculo principal: ${primary}${secondary.length ? `; secundários: ${secondary.join(', ')}` : ''}`;
  return (
    <div role="img" aria-label={desc} style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
      <Figure regions={FRONT} primary={primary} secondary={secondary} label="Frente" />
      <Figure regions={BACK} primary={primary} secondary={secondary} label="Costas" />
    </div>
  );
}
