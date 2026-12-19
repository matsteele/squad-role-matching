'use client';
import Box from '@mui/material/Box';
import { CHOICE_KEYS, choiceValue, type Choice, type ChoiceKey, type Choices, type Verdicts } from '@/matching/choices';

const INK2 = '#4E5665';

const NOUN: Record<ChoiceKey, string> = { location: 'location', setup: 'work setup', function: 'kind of work', skills: 'skills', pay: 'pay', equity: 'pay', newer: 'date' };
const choiceMatch = (k: ChoiceKey, c: Choice) => (k === 'equity' ? 'Equity offered' : k === 'newer' ? `Added in the ${choiceValue(k, c)}` : choiceValue(k, c));

/**
 * One quiet line when a weight factor is in use: the ones this role matches, then the ones it does not list. Filters are not named,
 * because every listed role passes them. Null when no weight factor is in use or the server sent no verdicts.
 */
export function choiceLine(verdicts: Verdicts | undefined, choices: Choices | undefined): string | null {
  const set = choices?.prefer;
  const v = verdicts?.prefer;
  if (!set || !v) return null;
  const used = CHOICE_KEYS.filter((k) => set[k]);
  if (!used.length) return null;
  const hit = used.filter((k) => v[k] === 'match').map((k) => choiceMatch(k, set[k]!));
  const none = [...new Set(used.filter((k) => v[k] === 'unknown').map((k) => NOUN[k]))].map((n) => `No ${n} listed.`);
  return [`Weight factors matched: ${hit.length ? hit.join(', ') : 'none'}.`, ...none].join(' ');
}

export default function ChoiceLine({ verdicts, choices }: { verdicts: Verdicts | undefined; choices: Choices | undefined }) {
  const text = choiceLine(verdicts, choices);
  return text ? <Box component="p" sx={{ m: 0, mt: '2px', fontSize: 12, color: INK2 }}>{text}</Box> : null;
}
