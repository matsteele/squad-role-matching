import { describe, expect, it } from 'vitest';
import { buildReasons } from './reasons';

describe('buildReasons', () => {
  const evidence = {
    semantic: { title: 'Senior Backend Engineer', company: 'Circle', submitted: 3, reached: 2 },
    skills: { skills: ['Rust', 'Go'] },
    company: { company: 'Circle', count: 4 },
    preferences: { matched: ['Backend', 'Europe'] },
    popularity: { recent: 7, windowDays: 60, allTime: 9 },
    comp: { maxComp: 200000 },
  };

  it('returns at most 3 positive reasons sorted desc, with text from evidence', () => {
    const r = buildReasons(
      { semantic: 0.9, skills: 0.5, company: -0.2, preferences: 0.7, popularity: 0.1, comp: 2 },
      evidence,
    );
    expect(r.map((x) => x.kind)).toEqual(['similar_past_role', 'preference', 'skill_overlap']);
    expect(r[0].text).toContain('Senior Backend Engineer');
    expect(r[0].text).toContain('Circle');
    expect(r[0].text).toContain('2 of your 3');
    expect(r[1].text).toContain('Backend, Europe');
    expect(r[2].text).toContain('Rust, Go');
    expect(r[0].contribution).toBeGreaterThan(r[1].contribution);
    expect(r[0].evidence).toBe(evidence.semantic);
  });

  it('formats company and popularity facts and drops non-positive groups', () => {
    const r = buildReasons({ company: 0.3, popularity: 0.2, skills: 0 }, evidence);
    expect(r.map((x) => x.text)).toEqual(['You have worked 4 roles at Circle', 'Only 9 recruiters have worked it so far (7 in the last 60 days)']);
  });

  it('names a role nobody has worked as new', () => {
    const r = buildReasons({ popularity: 0.4 }, { popularity: { recent: 0, windowDays: 60, allTime: 0 } });
    expect(r.map((x) => x.text)).toEqual(['New role: no recruiter has worked it yet']);
  });

  it('falls back to semantic when no nearest role is in the evidence, and skips groups without evidence', () => {
    const r = buildReasons({ semantic: 1, track_record: 0.5 }, { semantic: { profileSimilarity: 0.61 } });
    expect(r).toHaveLength(1);
    expect(r[0].kind).toBe('semantic');
    expect(r[0].text).toContain('0.61');
  });
});
