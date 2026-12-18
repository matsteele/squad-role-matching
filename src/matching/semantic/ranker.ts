import type { Ranker, Reason, RoleId, ScoredRole } from '../types';
import { loadSemanticIndex, type SemanticIndex } from './index';
import { loadRoleMeta, type RoleMeta } from './roleMeta';

export type SemanticMode = 'centroid' | 'nearest' | 'blend';

export interface SemanticRankerOpts {
  mode?: SemanticMode;
  name?: string;
  /** Internal: injected loaders for tests. */
  loaders?: {
    index?: (asOf: Date) => Promise<SemanticIndex>;
    meta?: () => Promise<Map<RoleId, RoleMeta>>;
  };
}

export function createSemanticRanker(opts: SemanticRankerOpts = {}): Ranker {
  const mode = opts.mode ?? 'centroid';
  const getIndex = opts.loaders?.index ?? ((asOf: Date) => loadSemanticIndex(asOf));
  const getMeta = opts.loaders?.meta ?? loadRoleMeta;
  return {
    name: opts.name ?? (mode === 'centroid' ? 'semantic' : `semantic-${mode}`),
    async rank(recruiterId, ctx) {
      const [index, meta] = await Promise.all([getIndex(ctx.asOf), getMeta()]);
      const scored = ctx.candidateRoleIds.map((roleId, order): ScoredRole & { order: number } => {
        const f = index.features(recruiterId, roleId);
        // Centered cosines can be negative, so a role with no vector (3 of 540) ranks last (-1) for a recruiter
        // with history; a recruiter with no history gets 0 everywhere.
        const missing = f.nPastRoles > 0 ? -1 : 0;
        const c = f.centroidSim ?? missing;
        const n = f.nearestSim ?? missing;
        const score = mode === 'centroid' ? c : mode === 'nearest' ? n : (c + n) / 2;
        const reasons: Reason[] = [];
        if (score > 0 && f.nearestRoleId) {
          const near = index.similarPastRoles(recruiterId, roleId, 1)[0];
          if (near) {
            const m = meta.get(near.roleId);
            const title = m?.title ?? 'a role you worked';
            const company = m?.company ?? null;
            reasons.push({
              kind: 'similar_past_role',
              text: `Similar to ${title}${company ? ' at ' + company : ''} (similarity ${near.similarity.toFixed(2)}), which you ${near.saved && !isSubmitted(index, recruiterId, near.roleId) ? 'saved' : 'submitted to'}`,
              contribution: 1,
              evidence: { roleId: near.roleId, title, company, similarity: near.similarity, grade: near.grade },
            });
          }
        }
        return { roleId, score, reasons, order };
      });
      scored.sort((a, b) => b.score - a.score || a.order - b.order);
      return scored.map(({ order: _o, ...r }) => r);
    },
  };
}

function isSubmitted(index: SemanticIndex, rec: string, roleId: RoleId): boolean {
  return (index.pastRoles(rec).find((p) => p.roleId === roleId)?.submitted ?? 0) > 0;
}

export const semanticRanker = createSemanticRanker({ name: 'semantic' });
export const semanticNearestRanker = createSemanticRanker({ mode: 'nearest', name: 'semantic-nearest' });
export const rankers: Ranker[] = [semanticRanker, semanticNearestRanker];
