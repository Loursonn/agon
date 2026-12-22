/** Courbe vitesse / durée du profil VC : modèle VC, loi de puissance, efforts mesurés. */
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { C } from "@/lib/theme";
import { formatPace } from "@/lib/activityDisplay";
import { fmtTime } from "@/lib/hyrox/tests/util";
import { csCurve } from "@shared/domain/csLocomotor";
import type { CsProfile } from "@shared/domain/csProfile";

const fr = (v: number) => v.toFixed(1).replace(".", ",");
const TICKS = [180, 360, 720, 1200, 1800, 3600];

export function CsSpeedCurve({ profile, efforts }: { profile: CsProfile; efforts: ReadonlyArray<{ durationS: number; distanceM: number; used: boolean }> }) {
  const used = efforts.filter((e) => e.used);
  const from = Math.min(120, ...used.map((e) => e.durationS));
  const curve = csCurve(profile, from, Math.max(3600, ...used.map((e) => e.durationS)));
  const points = used.map((e) => ({ t: e.durationS, effort: (e.distanceM / e.durationS) * 3.6 }));
  const data = [...curve, ...points].sort((a, b) => a.t - b.t);
  const speeds = [...curve.flatMap((p) => [p.csModel, p.powerLaw]), ...points.map((p) => p.effort)];
  const legend = [
    { color: C.ac, label: "Modèle vitesse critique" },
    { color: C.b, label: "Loi de puissance" },
    { color: C.tx, label: "Efforts mesurés", dot: true },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ height: 230 }} role="img" aria-label={`Courbe de la vitesse selon la durée, vitesse critique ${fr(profile.csKmh)} km/h`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
            <CartesianGrid stroke={C.brd} vertical={false} />
            <XAxis dataKey="t" type="number" scale="log" domain={["dataMin", "dataMax"]} ticks={TICKS} allowDataOverflow
              tickFormatter={(t: number) => `${Math.round(t / 60)} min`} tick={{ fill: C.tx3, fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis domain={[Math.floor(Math.min(...speeds)) - 1, Math.ceil(Math.max(...speeds)) + 1]} allowDecimals={false}
              tick={{ fill: C.tx3, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
            <Tooltip
              contentStyle={{ background: C.s2, border: `1px solid ${C.brdL}`, borderRadius: 8, fontSize: 12 }}
              labelFormatter={(t) => fmtTime(Number(t))}
              formatter={(v, name) => [`${fr(Number(v))} km/h · ${formatPace(3600 / Number(v))}`, String(name)]}
            />
            <ReferenceLine y={profile.csKmh} stroke={C.tx3} strokeDasharray="4 4" label={{ value: `VC ${fr(profile.csKmh)} km/h`, position: "insideBottomLeft", fill: C.tx2, fontSize: 11 }} />
            <Line dataKey="csModel" name="Modèle vitesse critique" stroke={C.ac} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            <Line dataKey="powerLaw" name="Loi de puissance" stroke={C.b} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            <Scatter dataKey="effort" name="Effort mesuré" fill={C.tx} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11.5, color: C.tx3 }}>
        {legend.map((l) => (
          <span key={l.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span aria-hidden style={l.dot ? { width: 8, height: 8, borderRadius: 4, background: l.color } : { width: 12, height: 2, background: l.color }} />{l.label}
          </span>
        ))}
        <span>km/h</span>
      </div>
      <div style={{ fontSize: 11.5, color: C.tx3, lineHeight: 1.5 }}>
        Au-delà de 20 min, la loi de puissance est la plus réaliste : le modèle VC suppose qu'on tient la VC sans limite de temps.
      </div>
    </div>
  );
}
