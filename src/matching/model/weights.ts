import { sql } from '../db';
import type { LogisticModel } from './logistic';

export async function saveModel(
  name: string,
  trainCutoff: Date,
  model: LogisticModel,
  metrics?: Record<string, unknown>,
): Promise<number> {
  const rows = await sql`
    insert into matching.model_weights (name, train_cutoff, features, model, metrics)
    values (${name}, ${trainCutoff.toISOString()}, ${model.features}, ${sql.json(model as never)}, ${metrics ? sql.json(metrics as never) : null})
    returning id`;
  return rows[0].id as number;
}

/** For `name`, the row with the latest train_cutoff <= asOf (newest created_at on ties). */
export async function loadLatestModel(
  name: string,
  asOf: Date,
): Promise<{ model: LogisticModel; trainCutoff: Date } | null> {
  const rows = await sql`
    select model, train_cutoff from matching.model_weights
    where name = ${name} and train_cutoff <= ${asOf.toISOString()}
    order by train_cutoff desc, created_at desc, id desc limit 1`;
  if (!rows.length) return null;
  return { model: rows[0].model as LogisticModel, trainCutoff: new Date(rows[0].train_cutoff) };
}
