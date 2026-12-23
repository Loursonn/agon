import { useState } from 'react';
import { FlaskConical, Plus, Pencil, Trash2, ChevronDown, ChevronRight, TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionsMenu } from '@/features/coach/components/ActionsMenu';
import { useAuth } from '@/hooks/useAuth';
import { C, H } from "@/lib/theme";
import { EmptyState } from '@/features/shared/components/EmptyState';
import { ListSkeleton } from '@/features/shared/components/skeletons';
import {
  useTestDefinitions,
  useCreateTestDefinition,
  useUpdateTestDefinition,
  useDeleteTestDefinition,
} from '@/features/shared/hooks/tests/useTestDefinitions';
import type {
  TestDefinitionWithVariables,
  CreateVariableInput,
  ValueType,
  BetterWhen,
  TestCategory,
  TestFillMode,
} from '@/features/shared/types/tests';
import { TEST_CATEGORY_LABEL, TEST_CATEGORY_ORDER, ARTICULATIONS, PHYSIO_METRICS, isPickableTest } from '@/features/shared/types/tests';
import type { ExtrapOp } from '@/features/shared/types/tests';
import { BIOMETRY_TEST_KEY } from '@/api/tests';
import { useCoachTestFiches } from '@/features/shared/hooks/tests/useTestFiches';
import { TestFicheSelect } from '@/features/coach/components/tests/TestFicheSelect';

// ── Helpers ───────────────────────────────────────────────────────────────────

function slugify(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

const VALUE_TYPE_OPTIONS: { value: ValueType; label: string }[] = [
  { value: 'number',   label: 'Nombre' },
  { value: 'pace',     label: 'Allure' },
  { value: 'duration', label: 'Durée' },
  { value: 'scale5',   label: 'Échelle /5' },
];

const BETTER_WHEN_OPTIONS: { value: BetterWhen; label: string }[] = [
  { value: 'higher', label: 'Plus haut = meilleur' },
  { value: 'lower',  label: 'Plus bas = meilleur' },
];

const EMPTY_VAR: CreateVariableInput = {
  key: '', label: '', unit: '', value_type: 'number', better_when: 'higher',
  extrap_metric: null, extrap_op: null, extrap_factor: null,
};

// ── Formulaire de création / édition ─────────────────────────────────────────

interface TestForm {
  name: string;
  category: TestCategory | null;
  articulation: string;
  media_url: string;
  fill_mode: TestFillMode;
  description: string;
  protocol: string;
  /** Effort de vitesse critique : durée en minutes ('' = non). */
  cs_minutes: string;
  /** Effort à distance fixe (m) ; '' = effort au temps ou pas d'effort de VC. */
  cs_meters: string;
  variables: CreateVariableInput[];
}

const EMPTY_FORM: TestForm = {
  name: '', category: null, articulation: '', media_url: '', fill_mode: 'self', description: '', protocol: '', cs_minutes: '', cs_meters: '', variables: [{ ...EMPTY_VAR }],
};

/** Variable lue par le profil de vitesse critique (clé distance_m ou distance, en mètres). */
const isCsDistance = (v: CreateVariableInput) => v.unit.trim() === 'm' && (v.key === 'distance_m' || v.key === 'distance');

/** Durée de l'effort en secondes (1 à 60 min), null si la case n'est pas cochée ou la durée invalide. */
function csEffortSeconds(minutes: string): number | null {
  const n = Number(minutes.replace(',', '.'));
  return minutes.trim() && Number.isFinite(n) && n >= 1 && n <= 60 ? Math.round(n * 60) : null;
}

const isCsTime = (v: CreateVariableInput) => v.unit.trim() === 's' && (v.key === 'time_s' || v.key === 'time');

/** Distance de l'effort en mètres (400 à 10 000), null si vide ou invalide. */
function csEffortMeters(meters: string): number | null {
  const n = Number(meters);
  return meters.trim() && Number.isInteger(n) && n >= 400 && n <= 10000 ? n : null;
}

function VariableRow({
  variable, index, total, onChange, onRemove,
}: {
  variable: CreateVariableInput;
  index: number;
  total: number;
  onChange: (i: number, v: CreateVariableInput) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{
        display: 'grid', gridTemplateColumns: '1fr 80px 1fr 1fr auto',
        gap: 8, alignItems: 'start',
      }}>
        {/* Label */}
        <input
          value={variable.label}
          onChange={e => {
            const label = e.target.value;
            onChange(index, { ...variable, label, key: slugify(label) });
          }}
          placeholder="Ex: VMA"
          style={inputStyle}
        />
        {/* Unit */}
        <input
          value={variable.unit}
          onChange={e => onChange(index, { ...variable, unit: e.target.value })}
          placeholder="km/h"
          style={inputStyle}
        />
        {/* value_type */}
        <select
          value={variable.value_type}
          onChange={e => onChange(index, { ...variable, value_type: e.target.value as ValueType })}
          style={selectStyle}
        >
          {VALUE_TYPE_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {/* better_when */}
        <select
          value={variable.better_when}
          onChange={e => onChange(index, { ...variable, better_when: e.target.value as BetterWhen })}
          style={selectStyle}
        >
          {BETTER_WHEN_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {/* Supprimer */}
        <button
          onClick={() => onRemove(index)}
          disabled={total <= 1}
          style={{
            width: 30, height: 30, borderRadius: 6, border: 'none',
            background: total <= 1 ? 'transparent' : 'rgba(239,75,75,0.12)',
            color: total <= 1 ? C.tx3 : C.r,
            cursor: total <= 1 ? 'default' : 'pointer', fontSize: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          ×
        </button>
      </div>

      {/* Extrapolation → valeur physiologique */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
        <span style={{ fontSize: 10, color: C.tx3 }}>→ extrapolation</span>
        <select
          value={variable.extrap_metric ?? ''}
          onChange={e => {
            const m = e.target.value || null;
            onChange(index, { ...variable, extrap_metric: m, extrap_op: m ? (variable.extrap_op ?? 'div') : null, extrap_factor: m ? (variable.extrap_factor ?? 100) : null });
          }}
          style={{ ...selectStyle, width: 'auto', flex: '0 0 auto' }}
        >
          <option value="">Aucune</option>
          {PHYSIO_METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
        {variable.extrap_metric && (
          <>
            <select
              value={variable.extrap_op ?? 'div'}
              onChange={e => onChange(index, { ...variable, extrap_op: e.target.value as ExtrapOp })}
              style={{ ...selectStyle, width: 56, flex: '0 0 auto' }}
            >
              <option value="div">÷</option>
              <option value="mul">×</option>
            </select>
            <input
              type="number"
              value={variable.extrap_factor ?? ''}
              onChange={e => onChange(index, { ...variable, extrap_factor: e.target.value ? parseFloat(e.target.value) : null })}
              placeholder="100"
              style={{ ...inputStyle, width: 80, flex: '0 0 auto' }}
            />
            <span style={{ fontSize: 10, color: C.tx3 }}>
              = {PHYSIO_METRICS.find(m => m.key === variable.extrap_metric)?.unit}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ── Ligne de test (liste dense) ──────────────────────────────────────────────

const ROW_GRID = 'grid grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_110px_64px_32px] items-center gap-3';

function TestRow({
  test, canManage, onEdit, onDelete,
}: {
  test: TestDefinitionWithVariables;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { profile } = useAuth();
  const { data: testFiches = {} } = useCoachTestFiches(profile?.id);
  const hasFiche = !!testFiches[test.id];
  const vars = test.test_variables;

  return (
    <div className="border-b border-agon-brd last:border-b-0">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpanded(e => !e)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(v => !v); } }}
        className={cn(ROW_GRID, 'cursor-pointer px-3.5 py-2 text-[13px] hover:bg-agon-s1', expanded && 'bg-agon-s1')}
      >
        <div className="flex min-w-0 items-center gap-2">
          {expanded ? <ChevronDown size={14} className="flex-none text-agon-tx3" /> : <ChevronRight size={14} className="flex-none text-agon-tx3" />}
          <span className="truncate text-agon-tx" title={test.name}>{test.name}</span>
        </div>
        <span className="truncate text-agon-tx2" title={vars.map(v => v.label).join(', ')}>
          {vars.length === 0 ? '—' : vars.map(v => v.unit ? `${v.label} (${v.unit})` : v.label).join(' · ')}
        </span>
        <span className="whitespace-nowrap text-agon-tx2" title={test.fill_mode === 'coach' ? 'Rempli par le coach (vidéo à envoyer)' : 'Rempli par l’athlète'}>
          {test.fill_mode === 'coach' ? 'Coach' : 'Athlète'}
        </span>
        <span className="text-center text-agon-tx2">{hasFiche ? 'Oui' : <span className="text-agon-tx3">—</span>}</span>
        {canManage ? (
          <ActionsMenu
            label={`Actions pour ${test.name}`}
            items={[
              { label: 'Modifier', icon: <Pencil size={13} />, onSelect: onEdit },
              { label: 'Supprimer', icon: <Trash2 size={13} />, danger: true, confirmLabel: 'Confirmer la suppression', onSelect: onDelete },
            ]}
          />
        ) : <span />}
      </div>

      {expanded && (
        <div className="px-3.5 pb-4 pl-[38px] pt-1">
          {test.description && (
            <p className="mb-3 mt-1 max-w-[72ch] text-[13px] leading-relaxed text-agon-tx2">{test.description}</p>
          )}
          {test.protocol?.text && (
            <div className="mb-3 max-w-[72ch]">
              <div className="mb-1 text-[12px] text-agon-tx3">Protocole</div>
              <p className="m-0 whitespace-pre-wrap text-[13px] leading-relaxed text-agon-tx2">{test.protocol.text}</p>
            </div>
          )}
          {vars.length > 0 && (
            <div className="mb-1 flex flex-wrap gap-x-5 gap-y-1.5">
              {vars.map(v => (
                <span key={v.id} className="inline-flex items-center gap-1.5 text-[12px] text-agon-tx2">
                  {v.better_when === 'higher'
                    ? <TrendingUp size={12} className="text-agon-tx3" aria-label="Plus haut = meilleur" />
                    : <TrendingDown size={12} className="text-agon-tx3" aria-label="Plus bas = meilleur" />}
                  <span className="text-agon-tx">{v.label}</span>
                  {v.unit && <span className="text-agon-tx3">{v.unit}</span>}
                </span>
              ))}
            </div>
          )}
          <TestFicheSelect testKey={test.id} />
        </div>
      )}
    </div>
  );
}

// ── Biométrie (mensurations, photos, longueurs) ──────────────────────────────

function BiometryRow() {
  const [expanded, setExpanded] = useState(false);
  const { profile } = useAuth();
  const { data: testFiches = {} } = useCoachTestFiches(profile?.id);
  const hasFiche = !!testFiches[BIOMETRY_TEST_KEY];
  return (
    <div className="border-b border-agon-brd last:border-b-0">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpanded(e => !e)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(v => !v); } }}
        className={cn(ROW_GRID, 'cursor-pointer px-3.5 py-2 text-[13px] hover:bg-agon-s1', expanded && 'bg-agon-s1')}
      >
        <div className="flex min-w-0 items-center gap-2">
          {expanded ? <ChevronDown size={14} className="flex-none text-agon-tx3" /> : <ChevronRight size={14} className="flex-none text-agon-tx3" />}
          <span className="truncate text-agon-tx">Biométrie</span>
        </div>
        <span className="truncate text-agon-tx2">Poids, taille, tours, photos · longueurs · MyJump</span>
        <span className="whitespace-nowrap text-agon-tx2">Coach</span>
        <span className="text-center text-agon-tx2">{hasFiche ? 'Oui' : <span className="text-agon-tx3">—</span>}</span>
        <span />
      </div>
      {expanded && (
        <div className="px-3.5 pb-4 pl-[38px] pt-1">
          <p className="mb-2 mt-1 max-w-[72ch] text-[13px] leading-relaxed text-agon-tx2">
            Classique (toujours) : poids, taille debout, tours, photos. Avancée : envergure, longueurs de cuisse, jambe et bras. MyJump : membre inférieur, hauteur de départ.
            Les niveaux se cochent sur la biométrie planifiée.
          </p>
          <TestFicheSelect testKey={BIOMETRY_TEST_KEY} />
        </div>
      )}
    </div>
  );
}

/** En-tête de colonnes, répété en tête de chaque groupe. */
function ListHead() {
  return (
    <div className={cn(ROW_GRID, 'border-b border-agon-brd bg-agon-s1 px-3.5 py-2 text-[12px] text-agon-tx3')}>
      <span className="pl-[22px]">Test</span>
      <span>Mesures</span>
      <span>Rempli par</span>
      <span className="text-center">Fiche</span>
      <span />
    </div>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-[15px] font-medium text-agon-tx">{title}</h2>
        <span className="text-[12px] text-agon-tx3">{count} test{count > 1 ? 's' : ''}</span>
      </div>
      <div className="overflow-hidden rounded-[10px] border border-agon-brd">
        <ListHead />
        {children}
      </div>
    </section>
  );
}

// ── Formulaire création / édition (inline) ────────────────────────────────────

function TestFormPanel({
  initial, onSave, onCancel, saving,
}: {
  initial: TestForm;
  onSave: (f: TestForm) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<TestForm>(initial);

  const updateVar = (i: number, v: CreateVariableInput) =>
    setForm(f => ({ ...f, variables: f.variables.map((x, j) => j === i ? v : x) }));

  const addVar = () =>
    setForm(f => ({ ...f, variables: [...f.variables, { ...EMPTY_VAR }] }));

  const removeVar = (i: number) =>
    setForm(f => ({ ...f, variables: f.variables.filter((_, j) => j !== i) }));

  // Le champ vidé pendant la frappe ne doit pas décocher la case : la sorte d'effort se garde à part.
  const [csKind, setCsKind] = useState<'temps' | 'distance' | null>(initial.cs_meters ? 'distance' : initial.cs_minutes ? 'temps' : null);
  const csOn = csKind != null;
  const isCsResult = csKind === 'distance' ? isCsTime : isCsDistance;
  const csValid = !csOn || (
    (csKind === 'distance' ? csEffortMeters(form.cs_meters) : csEffortSeconds(form.cs_minutes)) != null
    && form.variables.some(isCsResult)
  );
  const isValid = form.name.trim() && form.variables.every(v => v.label.trim() && v.unit.trim()) && csValid;

  /**
   * Effort au temps (6 min par défaut, résultat = distance) ou à la distance
   * (1 000 m, résultat = temps) : catégorie endurance et variable résultat ajoutée si absente.
   */
  const chooseCs = (kind: 'temps' | 'distance' | null) => { setCsKind(kind); setForm(f => {
    if (!kind) return { ...f, cs_minutes: '', cs_meters: '' };
    const dist = kind === 'distance';
    const blank = f.variables.filter(v => v.label.trim() || v.unit.trim());
    const variables = blank.some(dist ? isCsTime : isCsDistance) ? blank : [
      dist
        ? { ...EMPTY_VAR, key: 'time_s', label: 'Temps', unit: 's', value_type: 'duration' as const, better_when: 'lower' as const }
        : { ...EMPTY_VAR, key: 'distance_m', label: 'Distance', unit: 'm' },
      ...blank,
      ...(blank.some(v => v.key === 'hr_avg') ? [] : [{ ...EMPTY_VAR, key: 'hr_avg', label: 'FC moyenne', unit: 'bpm' }]),
    ];
    return {
      ...f, cs_minutes: dist ? '' : f.cs_minutes || '6', cs_meters: dist ? f.cs_meters || '1000' : '',
      category: f.category ?? 'endurance', variables,
    };
  }); };

  return (
    <div style={{
      background: C.s1, borderRadius: 6, border: '1px solid ' + C.ac + '40',
      padding: '20px', display: 'flex', flexDirection: 'column', gap: 16,
    }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: C.tx }}>
        {initial.name ? 'Modifier le test' : 'Nouveau test'}
      </div>

      {/* Nom */}
      <div>
        <label style={labelStyle}>Nom *</label>
        <input
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          placeholder="Ex: Test Vameval 2024"
          style={{ ...inputStyle, fontSize: 13 }}
          autoFocus
        />
      </div>

      {/* Catégorie + mode de remplissage */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelStyle}>Catégorie</label>
          <select
            value={form.category ?? ''}
            onChange={e => setForm(f => ({ ...f, category: (e.target.value || null) as TestCategory | null }))}
            style={selectStyle}
          >
            <option value="">Aucune</option>
            {TEST_CATEGORY_ORDER.map(c => (
              <option key={c} value={c}>{TEST_CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Remplissage</label>
          <select
            value={form.fill_mode}
            onChange={e => setForm(f => ({ ...f, fill_mode: e.target.value as TestFillMode }))}
            style={selectStyle}
          >
            <option value="self">Par l’athlète</option>
            <option value="coach">Par le coach (vidéo)</option>
          </select>
        </div>
      </div>

      {/* Effort de vitesse critique */}
      <div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.tx, cursor: 'pointer' }}>
          <input type="checkbox" checked={csOn} onChange={e => chooseCs(e.target.checked ? 'temps' : null)} />
          Effort de vitesse critique (course)
        </label>
        {csOn && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Effort au temps ou à la distance"
              value={csKind ?? 'temps'}
              onChange={e => chooseCs(e.target.value as 'temps' | 'distance')}
              style={{ ...selectStyle, width: 'auto' }}
            >
              <option value="temps">Durée (min)</option>
              <option value="distance">Distance (m)</option>
            </select>
            {csKind === 'distance' ? (
              <input
                aria-label="Distance de l'effort en mètres"
                inputMode="numeric"
                value={form.cs_meters}
                onChange={e => setForm(f => ({ ...f, cs_meters: e.target.value.replace(/\D/g, '') }))}
                style={{ ...inputStyle, width: 80 }}
              />
            ) : (
              <input
                aria-label="Durée de l'effort en minutes"
                inputMode="decimal"
                value={form.cs_minutes}
                onChange={e => setForm(f => ({ ...f, cs_minutes: e.target.value.replace(/[^\d.,]/g, '') }))}
                style={{ ...inputStyle, width: 70 }}
              />
            )}
            <span style={{ fontSize: 12, color: C.tx2, flex: '1 1 260px' }}>
              {form.variables.some(isCsResult)
                ? `${csKind === 'distance' ? 'Le temps saisi' : 'La distance saisie'} par l’athlète entre dans son profil de vitesse critique (VC, facteur d’endurance, allures).`
                : csKind === 'distance' ? 'Ajoute une variable « Temps » en s.' : 'Ajoute une variable « Distance » en m.'}
            </span>
          </div>
        )}
      </div>

      {/* Articulation (uniquement bilan articulaire) */}
      {form.category === 'bilan_articulaire' && (
        <div>
          <label style={labelStyle}>Articulation</label>
          <input
            value={form.articulation}
            onChange={e => setForm(f => ({ ...f, articulation: e.target.value }))}
            placeholder="Épaule, Hanche, Genou, Cheville…"
            list="articulations-list"
            style={inputStyle}
          />
          <datalist id="articulations-list">
            {ARTICULATIONS.map(a => <option key={a} value={a} />)}
          </datalist>
        </div>
      )}

      {/* Média explicatif (photo / vidéo) */}
      <div>
        <label style={labelStyle}>Média explicatif (lien photo / vidéo)</label>
        <input
          value={form.media_url}
          onChange={e => setForm(f => ({ ...f, media_url: e.target.value }))}
          placeholder="https://…"
          style={inputStyle}
        />
      </div>

      {/* Description */}
      <div>
        <label style={labelStyle}>Description</label>
        <textarea
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="Objectif du test, population cible…"
          rows={2}
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
        />
      </div>

      {/* Protocole */}
      <div>
        <label style={labelStyle}>Protocole</label>
        <textarea
          value={form.protocol}
          onChange={e => setForm(f => ({ ...f, protocol: e.target.value }))}
          placeholder="Étapes, consignes, matériel requis…"
          rows={3}
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
        />
      </div>

      {/* Variables */}
      <div>
        <label style={labelStyle}>Variables mesurées *</label>
        <div style={{
          fontSize: 10, color: C.tx3, marginBottom: 8,
          display: 'grid', gridTemplateColumns: '1fr 80px 1fr 1fr auto', gap: 8,
        }}>
          <span>Label</span><span>Unité</span><span>Type</span><span>Sens</span><span />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {form.variables.map((v, i) => (
            <VariableRow
              key={i} variable={v} index={i} total={form.variables.length}
              onChange={updateVar} onRemove={removeVar}
            />
          ))}
        </div>
        <button
          onClick={addVar}
          style={{
            marginTop: 10, width: '100%', padding: '8px 0', borderRadius: 4,
            border: '1px dashed ' + C.brdL, background: 'transparent',
            color: C.tx3, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
            transition: 'color 150ms ease-out',
          }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = C.tx)}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = C.tx3)}
        >
          + Ajouter une variable
        </button>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} style={cancelBtnStyle}>
          Annuler
        </button>
        <button
          onClick={() => onSave(form)}
          disabled={!isValid || saving}
          style={{
            padding: '9px 22px', borderRadius: 4, border: 'none', fontFamily: 'inherit',
            background: isValid && !saving ? C.ac : C.s2,
            color: isValid && !saving ? C.tx : C.tx3,
            fontSize: 13, fontWeight: 700,
            cursor: isValid && !saving ? 'pointer' : 'default',
            transition: 'background 150ms ease-out',
          }}
        >
          {saving ? 'Enregistrement…' : initial.name ? 'Enregistrer' : 'Créer'}
        </button>
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

type CatFilter = 'all' | TestCategory | 'mine';

export default function CoachTestsBankPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { profile } = useAuth();
  const coachId = profile?.id ?? '';
  const isAdmin = profile?.is_admin === true;

  const { data: tests = [], isLoading } = useTestDefinitions(coachId);
  const createMut   = useCreateTestDefinition(coachId);
  const updateMut   = useUpdateTestDefinition(coachId);
  const deleteMut   = useDeleteTestDefinition(coachId);

  const [mode, setMode] = useState<'idle' | 'create' | 'edit'>('idle');
  const [editTarget, setEditTarget] = useState<TestDefinitionWithVariables | null>(null);
  const [cat, setCat] = useState<CatFilter>('all');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();
  const matches = (t: TestDefinitionWithVariables) =>
    !q || t.name.toLowerCase().includes(q) || t.test_variables.some(v => v.label.toLowerCase().includes(q));

  const presets = tests.filter(t => t.kind === 'preset' && isPickableTest(t));
  const custom  = tests.filter(t => t.kind === 'custom');

  function handleCreate(form: TestForm) {
    createMut.mutate(
      {
        name: form.name, category: form.category, articulation: form.articulation || null,
        media_url: form.media_url || null, fill_mode: form.fill_mode,
        description: form.description, protocol: form.protocol, variables: form.variables,
        cs_effort_s: csEffortSeconds(form.cs_minutes),
        cs_distance_m: csEffortMeters(form.cs_meters),
      },
      { onSuccess: () => setMode('idle') },
    );
  }

  function handleUpdate(form: TestForm) {
    if (!editTarget) return;
    updateMut.mutate(
      {
        id: editTarget.id, name: form.name, category: form.category, articulation: form.articulation || null,
        media_url: form.media_url || null, fill_mode: form.fill_mode,
        description: form.description, protocol: form.protocol, variables: form.variables,
        cs_effort_s: csEffortSeconds(form.cs_minutes),
        cs_distance_m: csEffortMeters(form.cs_meters),
      },
      { onSuccess: () => { setMode('idle'); setEditTarget(null); } },
    );
  }

  function formFromTest(t: TestDefinitionWithVariables): TestForm {
    return {
      name:         t.name,
      category:     t.category,
      articulation: t.articulation ?? '',
      media_url:    t.media_url ?? '',
      fill_mode:    t.fill_mode ?? 'self',
      description: t.description ?? '',
      protocol:    t.protocol?.text ?? '',
      cs_minutes:  t.cs_effort_s ? String(Math.round((t.cs_effort_s / 60) * 100) / 100).replace('.', ',') : '',
      cs_meters:   t.cs_distance_m ? String(t.cs_distance_m) : '',
      variables:   t.test_variables.map(v => ({
        key: v.key, label: v.label, unit: v.unit,
        value_type: v.value_type, better_when: v.better_when,
        extrap_metric: v.extrap_metric ?? null, extrap_op: v.extrap_op ?? null, extrap_factor: v.extrap_factor ?? null,
      })),
    };
  }

  function startEdit(test: TestDefinitionWithVariables) {
    setEditTarget(test);
    setMode('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Tests livrés : communs à tous les coachs, seul l'admin les modifie (décision Hugo 2026-12-07).
  const rowFor = (t: TestDefinitionWithVariables, canManage: boolean) => (
    mode === 'edit' && editTarget?.id === t.id ? null : (
      <TestRow
        key={t.id} test={t} canManage={canManage}
        onEdit={() => startEdit(t)}
        onDelete={() => deleteMut.mutate(t.id)}
      />
    )
  );

  const shownCats = TEST_CATEGORY_ORDER.filter(c => presets.some(t => t.category === c));
  const showPresets = cat !== 'mine';
  const catsToShow = cat === 'all' ? shownCats : cat === 'mine' ? [] : [cat];
  const uncategorized = presets.filter(t => !t.category && matches(t));
  const customShown = custom.filter(t => (cat === 'all' || cat === 'mine' || t.category === cat) && matches(t));
  const showBiometry = (cat === 'all') && (!q || 'biométrie biometrie mensurations'.includes(q));
  const nothing = !showBiometry
    && catsToShow.every(c => !presets.some(t => t.category === c && matches(t)))
    && (cat !== 'all' || uncategorized.length === 0)
    && customShown.length === 0;

  const filters: { key: CatFilter; label: string }[] = [
    { key: 'all', label: 'Tous' },
    ...shownCats.map(c => ({ key: c as CatFilter, label: TEST_CATEGORY_LABEL[c] })),
    { key: 'mine', label: 'Mes tests' },
  ];

  return (
    <div className={embedded ? "box-border px-6 pb-[60px] pt-5" : "mx-auto box-border max-w-[1040px] px-6 pb-[60px] pt-6"}>

      {/* En-tête */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          {!embedded && <h1 className="m-0 text-[24px] font-semibold text-agon-tx">Banque de tests</h1>}
          <div className="mt-1 text-[13px] text-agon-tx3">
            {presets.length} test{presets.length > 1 ? 's' : ''} livré{presets.length > 1 ? 's' : ''} · {custom.length} personnalisé{custom.length > 1 ? 's' : ''}
          </div>
        </div>
        {mode === 'idle' && (
          <button
            onClick={() => setMode('create')}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] bg-agon-accent px-4 text-[13px] font-semibold text-agon-ink hover:opacity-90"
          >
            <Plus size={14} /> Créer un test
          </button>
        )}
      </div>

      {/* Formulaire création / édition (en haut) */}
      {mode === 'create' && (
        <div className="mb-7">
          <TestFormPanel
            initial={EMPTY_FORM}
            onSave={handleCreate}
            onCancel={() => setMode('idle')}
            saving={createMut.isPending}
          />
        </div>
      )}
      {mode === 'edit' && editTarget && (
        <div className="mb-7">
          <TestFormPanel
            initial={formFromTest(editTarget)}
            onSave={handleUpdate}
            onCancel={() => { setMode('idle'); setEditTarget(null); }}
            saving={updateMut.isPending}
          />
        </div>
      )}

      {/* Filtres neutres */}
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher un test ou une mesure…"
          aria-label="Rechercher un test"
          className="h-9 min-w-0 flex-[1_1_240px] rounded-[10px] border border-agon-brd-l bg-agon-s1 px-3.5 text-[13px] text-agon-tx outline-none"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Catégorie">
          {filters.map(f => {
            const on = cat === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setCat(f.key)}
                aria-pressed={on}
                className={cn(
                  'h-8 cursor-pointer rounded-full border px-3 text-[12px]',
                  on ? 'border-agon-tx2 bg-agon-s2 font-medium text-agon-tx' : 'border-agon-brd-l bg-transparent text-agon-tx3 hover:text-agon-tx2',
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : (
        <>
          {showBiometry && (
            <Group title="Biométrie" count={1}>
              <BiometryRow />
            </Group>
          )}

          {showPresets && catsToShow.map(c => {
            const inCat = presets.filter(t => t.category === c && matches(t));
            if (inCat.length === 0) return null;
            return (
              <Group key={c} title={TEST_CATEGORY_LABEL[c]} count={inCat.length}>
                {inCat.map(t => rowFor(t, isAdmin))}
              </Group>
            );
          })}

          {cat === 'all' && uncategorized.length > 0 && (
            <Group title="Autres" count={uncategorized.length}>
              {uncategorized.map(t => rowFor(t, isAdmin))}
            </Group>
          )}

          {(cat === 'all' || cat === 'mine' || customShown.length > 0) && (
            customShown.length > 0 ? (
              <Group title="Mes tests" count={customShown.length}>
                {customShown.map(t => rowFor(t, t.created_by === coachId || isAdmin))}
              </Group>
            ) : (cat === 'mine' || (cat === 'all' && !q)) && custom.length === 0 && mode !== 'create' ? (
              <section className="mb-7">
                <h2 className="m-0 mb-2 text-[15px] font-medium text-agon-tx">Mes tests</h2>
                <EmptyState
                  icon={FlaskConical}
                  title="Aucun test personnalisé"
                  description="Crée un test avec tes propres mesures."
                  cta={{ label: 'Créer un test', onClick: () => setMode('create') }}
                />
              </section>
            ) : null
          )}

          {nothing && !(cat === 'mine' && custom.length === 0) && (
            <div className="py-10 text-center text-[13px] text-agon-tx3">Aucun test ne correspond.</div>
          )}
        </>
      )}
    </div>
  );
}

// ── Styles partagés ───────────────────────────────────────────────────────────

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 11px', borderRadius: 4,
  border: '1px solid rgba(255,255,255,0.08)',
  background: 'rgba(255,255,255,0.04)',
  color: H.grisPerle, fontSize: 12, fontFamily: 'inherit',
  outline: 'none', boxSizing: 'border-box',
};

const selectStyle: React.CSSProperties = {
  ...inputStyle, cursor: 'pointer',
};

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 600,
  color: C.tx3, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6,
};

const iconBtnStyle: React.CSSProperties = {
  width: 28, height: 28, borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)',
  background: 'transparent', color: C.tx3, cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  transition: 'color 150ms ease-out',
};

const cancelBtnStyle: React.CSSProperties = {
  padding: '9px 18px', borderRadius: 4,
  border: '1px solid rgba(255,255,255,0.08)',
  background: 'transparent', color: C.tx3,
  fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
};
