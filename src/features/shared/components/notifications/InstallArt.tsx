import type { ReactNode } from "react";
import { C, alpha } from "@/lib/theme";
import type { InstallArtName } from "@/lib/installGuide";

/**
 * Images du guide d'installation : écrans de téléphone redessinés, la zone à
 * toucher cerclée d'or. Dessinées en SVG : nettes sur tous les écrans,
 * disponibles hors ligne, sans capture d'un vrai compte.
 */

const W = 280;
const H = 250;
const GREY = alpha(C.tx, 0.14);
const LINE = alpha(C.tx, 0.09);
const SOFT = alpha(C.tx, 0.55);
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

function T({ x, y, children, size = 12, color = C.tx, anchor = "start", bold }: {
  x: number; y: number; children: ReactNode; size?: number; color?: string; anchor?: "start" | "middle" | "end"; bold?: boolean;
}) {
  return <text x={x} y={y} fontSize={size} fill={color} textAnchor={anchor} fontWeight={bold ? 600 : 400} fontFamily={FONT}>{children}</text>;
}

/** Zone à toucher. */
function Target({ x, y, w, h, r = 12 }: { x: number; y: number; w: number; h: number; r?: number }) {
  return (
    <g>
      <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx={r + 4} fill="none" stroke={C.ac} strokeOpacity={0.35} strokeWidth={5} className="motion-safe:animate-pulse" />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={alpha(C.ac, 0.14)} stroke={C.ac} strokeWidth={2} />
    </g>
  );
}

const stroke = (color: string) => ({ fill: "none", stroke: color, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

/** Carré avec une flèche vers le haut (Partager). */
const ShareIcon = ({ x, y, color = C.tx }: { x: number; y: number; color?: string }) => (
  <g transform={`translate(${x - 10} ${y - 11})`} {...stroke(color)}>
    <path d="M6 9H3.5V21H16.5V9H14" /><path d="M10 14V1.5M6 5L10 1.5L14 5" />
  </g>
);
/** Carré avec un plus (Sur l'écran d'accueil). */
const PlusSquare = ({ x, y, color = C.tx }: { x: number; y: number; color?: string }) => (
  <g transform={`translate(${x - 8} ${y - 8})`} {...stroke(color)}><rect width="16" height="16" rx="4" /><path d="M8 4.5V11.5M4.5 8H11.5" /></g>
);
const Dots = ({ x, y, vertical, color = C.tx }: { x: number; y: number; vertical?: boolean; color?: string }) => (
  <g fill={color}>{[-5.5, 0, 5.5].map((d) => <circle key={d} cx={vertical ? x : x + d} cy={vertical ? y + d : y} r={1.9} />)}</g>
);
const AgonIcon = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <image href="/brand/agon-app-icon-180.png" x={x} y={y} width={size} height={size} style={{ clipPath: "inset(0 round 22%)" }} />
);
/** Lignes grises : le contenu de la page derrière. */
const PageLines = ({ y, n = 4 }: { y: number; n?: number }) => (
  <g fill={LINE}>{Array.from({ length: n }, (_, i) => <rect key={i} x={36} y={y + i * 24} width={i % 2 ? 150 : 208} height={12} rx={6} />)}</g>
);

/** Morceau de téléphone : le bas ou le haut de l'écran. */
function Phone({ part, children }: { part: "top" | "bottom" | "middle"; children: ReactNode }) {
  const y = part === "top" ? 8 : -40;
  const h = part === "bottom" ? H + 32 : H + 80;
  const frame = { x: 18, y, width: W - 36, height: h, rx: 30 };
  return (
    <>
      <clipPath id={`agon-phone-${part}`}><rect {...frame} /></clipPath>
      <rect {...frame} fill={C.bg} />
      <g clipPath={`url(#agon-phone-${part})`}>{children}</g>
      <rect {...frame} fill="none" stroke={alpha(C.tx, 0.28)} strokeWidth={2.5} />
    </>
  );
}

const MenuRow = ({ x, y, w, label, icon, on }: { x: number; y: number; w: number; label: string; icon?: ReactNode; on?: boolean }) => (
  <g>
    {on && <Target x={x + 4} y={y - 17} w={w - 8} h={28} r={9} />}
    <T x={x + 34} y={y + 2} bold={on}>{label}</T>
    {icon}
  </g>
);

const ART: Record<InstallArtName | "allow", { label: string; draw: () => ReactNode }> = {
  "safari-menu": {
    label: "Bas de Safari : les trois points, puis Partager dans le menu",
    draw: () => (
      <Phone part="bottom">
        <PageLines y={24} n={2} />
        <rect x={102} y={76} width={146} height={104} rx={18} fill={C.s2} stroke={LINE} />
        <MenuRow x={106} y={102} w={138} label="Partager" on icon={<ShareIcon x={122} y={98} color={C.ac} />} />
        <g fill={GREY}><rect x={140} y={130} width={88} height={9} rx={4.5} /><rect x={140} y={154} width={70} height={9} rx={4.5} /></g>
        <circle cx={50} cy={211} r={17} fill={C.s2} />
        <path d="M53 204L46 211L53 218" {...stroke(SOFT)} />
        <rect x={76} y={194} width={128} height={34} rx={17} fill={C.s2} />
        <T x={140} y={215} anchor="middle" color={SOFT}>Agon</T>
        <Target x={213} y={194} w={34} h={34} r={17} />
        <Dots x={230} y={211} color={C.ac} />
      </Phone>
    ),
  },
  "safari-share": {
    label: "Bas de Safari : le bouton Partager, au milieu",
    draw: () => (
      <Phone part="bottom">
        <PageLines y={24} n={4} />
        <rect x={20} y={130} width={W - 40} height={108} fill={C.s1} />
        <rect x={34} y={142} width={W - 68} height={32} rx={10} fill={C.s2} />
        <T x={W / 2} y={162} anchor="middle" color={SOFT}>Agon</T>
        <path d="M52 194L45 201L52 208" {...stroke(SOFT)} />
        <path d="M88 194L95 201L88 208" {...stroke(alpha(C.tx, 0.25))} />
        <Target x={122} y={183} w={36} h={36} />
        <ShareIcon x={W / 2} y={201} color={C.ac} />
        <path d="M181 194C185 192 188 193 190 195V209C188 207 185 206 181 208ZM199 194C195 192 192 193 190 195V209C192 207 195 206 199 208Z" {...stroke(SOFT)} />
        <g {...stroke(SOFT)}><rect x={222} y={197} width={11} height={11} rx={2} /><path d="M226 197V193H237V204H233" /></g>
      </Phone>
    ),
  },
  "browser-share": {
    label: "Haut du navigateur : le bouton Partager, à côté de l'adresse",
    draw: () => (
      <Phone part="top">
        <T x={44} y={34} size={11} bold>9:41</T>
        <rect x={34} y={52} width={170} height={34} rx={12} fill={C.s2} />
        <T x={119} y={73} anchor="middle" color={SOFT}>Agon</T>
        <Target x={212} y={51} w={36} h={36} />
        <ShareIcon x={230} y={69} color={C.ac} />
        <PageLines y={112} n={5} />
      </Phone>
    ),
  },
  "share-sheet": {
    label: "Menu Partager : la ligne « Sur l'écran d'accueil »",
    draw: () => (
      <Phone part="bottom">
        <rect x={20} y={14} width={W - 40} height={224} rx={20} fill={C.s1} />
        <AgonIcon x={36} y={28} size={32} />
        <T x={78} y={42} bold>Agon</T>
        <rect x={78} y={50} width={92} height={7} rx={3.5} fill={GREY} />
        <rect x={34} y={74} width={W - 68} height={152} rx={14} fill={C.s2} />
        {["Copier", "Ajouter aux favoris", "Rechercher dans la page"].map((l, i) => (
          <g key={l}>
            <T x={48} y={96 + i * 32} color={SOFT}>{l}</T>
            <rect x={212} y={85 + i * 32} width={15} height={15} rx={4} fill={GREY} />
            <rect x={48} y={108 + i * 32} width={184} height={1} fill={LINE} />
          </g>
        ))}
        <Target x={38} y={177} w={W - 76} h={36} />
        <T x={50} y={199} bold>Sur l'écran d'accueil</T>
        <PlusSquare x={221} y={195} color={C.ac} />
      </Phone>
    ),
  },
  "add-confirm": {
    label: "Écran d'ajout : le bouton Ajouter, en haut à droite",
    draw: () => (
      <Phone part="top">
        <rect x={20} y={28} width={W - 40} height={H} rx={20} fill={C.s1} />
        <T x={36} y={57} size={11} color={SOFT}>Annuler</T>
        <T x={132} y={57} size={11} anchor="middle" bold>Écran d'accueil</T>
        <Target x={186} y={39} w={64} h={28} r={14} />
        <T x={218} y={57} anchor="middle" color={C.ac} bold>Ajouter</T>
        <rect x={34} y={86} width={W - 68} height={64} rx={14} fill={C.s2} />
        <AgonIcon x={46} y={98} size={40} />
        <T x={98} y={116} size={14} bold>Agon</T>
        <rect x={98} y={126} width={110} height={7} rx={3.5} fill={GREY} />
        <rect x={34} y={166} width={W - 68} height={42} rx={14} fill={C.s2} />
        <T x={48} y={191}>Ouvrir comme app web</T>
        <rect x={198} y={177} width={36} height={20} rx={10} fill={C.g} />
        <circle cx={224} cy={187} r={8} fill={C.tx} />
      </Phone>
    ),
  },
  "home-screen": {
    label: "Écran d'accueil du téléphone : l'icône Agon",
    draw: () => (
      <Phone part="top">
        <T x={44} y={34} size={11} bold>9:41</T>
        {Array.from({ length: 12 }, (_, i) => {
          const x = 36 + (i % 4) * 54;
          const y = 54 + Math.floor(i / 4) * 66;
          return i === 6 ? null : (
            <g key={i} fill={GREY}><rect x={x} y={y} width={42} height={42} rx={10} /><rect x={x + 8} y={y + 48} width={26} height={5} rx={2.5} /></g>
          );
        })}
        <Target x={138} y={114} w={54} h={66} r={14} />
        <AgonIcon x={144} y={119} size={42} />
        <T x={165} y={174} size={10} anchor="middle" bold>Agon</T>
      </Phone>
    ),
  },
  "in-app": {
    label: "Fenêtre d'une autre app : menu en haut à droite, puis Ouvrir dans le navigateur",
    draw: () => (
      <Phone part="top">
        <path d="M40 60L52 72M52 60L40 72" {...stroke(SOFT)} />
        <T x={132} y={70} anchor="middle" color={SOFT}>Agon</T>
        <Target x={212} y={49} w={34} h={34} r={17} />
        <Dots x={229} y={66} color={C.ac} />
        <PageLines y={106} n={5} />
        <rect x={44} y={96} width={204} height={92} rx={16} fill={C.s2} stroke={LINE} />
        <rect x={62} y={112} width={104} height={9} rx={4.5} fill={GREY} />
        <Target x={50} y={134} w={192} h={34} />
        <T x={62} y={155} bold size={11.5}>Ouvrir dans le navigateur</T>
      </Phone>
    ),
  },
  "android-menu": {
    label: "Haut de Chrome : les trois points, puis Ajouter à l'écran d'accueil",
    draw: () => (
      <Phone part="top">
        <rect x={34} y={44} width={168} height={32} rx={16} fill={C.s2} />
        <T x={52} y={64} color={SOFT}>Agon</T>
        <Target x={212} y={43} w={34} h={34} r={17} />
        <Dots x={229} y={60} vertical color={C.ac} />
        <rect x={52} y={90} width={196} height={146} rx={12} fill={C.s2} stroke={LINE} />
        <g fill={GREY}><rect x={70} y={106} width={90} height={9} rx={4.5} /><rect x={70} y={132} width={112} height={9} rx={4.5} /><rect x={70} y={210} width={80} height={9} rx={4.5} /></g>
        <Target x={58} y={156} w={184} h={34} />
        <T x={70} y={177} bold size={11.5}>Ajouter à l'écran d'accueil</T>
      </Phone>
    ),
  },
  "android-confirm": {
    label: "Fenêtre d'installation : le bouton Installer",
    draw: () => (
      <Phone part="middle">
        <PageLines y={16} n={9} />
        <rect x={34} y={50} width={W - 68} height={144} rx={22} fill={C.s2} stroke={LINE} />
        <T x={52} y={80} size={14} bold>Installer l'application</T>
        <AgonIcon x={52} y={96} size={38} />
        <T x={102} y={113} bold>Agon</T>
        <rect x={102} y={122} width={88} height={7} rx={3.5} fill={GREY} />
        <T x={120} y={173} anchor="middle" color={SOFT}>Annuler</T>
        <Target x={158} y={153} w={76} h={32} r={16} />
        <T x={196} y={173} anchor="middle" color={C.ac} bold>Installer</T>
      </Phone>
    ),
  },
  allow: {
    label: "Demande du téléphone : le bouton Autoriser",
    draw: () => (
      <Phone part="middle">
        <PageLines y={16} n={9} />
        <rect x={40} y={42} width={W - 80} height={160} rx={24} fill={C.s2} stroke={LINE} />
        <T x={W / 2} y={74} anchor="middle" size={13} bold>« Agon » souhaite</T>
        <T x={W / 2} y={91} anchor="middle" size={13} bold>t'envoyer des notifications</T>
        <g fill={GREY}><rect x={66} y={106} width={148} height={7} rx={3.5} /><rect x={86} y={120} width={108} height={7} rx={3.5} /></g>
        <T x={92} y={174} anchor="middle" color={SOFT}>Refuser</T>
        <Target x={144} y={152} w={84} h={34} r={17} />
        <T x={186} y={173} anchor="middle" color={C.ac} bold>Autoriser</T>
      </Phone>
    ),
  },
};

export function InstallArt({ name }: { name: InstallArtName | "allow" }) {
  const art = ART[name];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={art.label} className="mx-auto block max-h-[36dvh] w-full max-w-[340px]">
      {art.draw()}
    </svg>
  );
}
