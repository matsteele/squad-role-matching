import { describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({ sql: {} }));

import { buildRoleText, textHash, type RoleSource } from './roleText';

const base: RoleSource = {
  roleId: 'r1',
  title: 'Senior Backend Engineer',
  companyName: 'Example Co',
  companySegment: 'Fintech',
  companyOverview: 'x'.repeat(500),
  companyAbout: 'about',
  roleType: 'Remote',
  skills: ['Rust', 'Go', 'Rust'],
  keyIndicators: [],
  requirements: 'Must have: 5+ years',
  enhancedJd: 'Build things.',
};

describe('buildRoleText', () => {
  it('is deterministic', () => {
    expect(buildRoleText(base)).toBe(buildRoleText({ ...base }));
  });
  it('skips empty parts', () => {
    const t = buildRoleText({ ...base, roleType: null, requirements: '  ', keyIndicators: [], enhancedJd: null });
    expect(t).not.toMatch(/Role type|Requirements|Key indicators|Description/);
    expect(t).toMatch(/^Title: Senior Backend Engineer\nCompany: Example Co \| Fintech \| x{400}\nSkills: /);
  });
  it('sorts and dedupes skills', () => {
    expect(buildRoleText(base)).toContain('Skills: Go, Rust');
  });
  it('falls back to about and caps the company blurb', () => {
    const t = buildRoleText({ ...base, companyOverview: null });
    expect(t).toContain('| about');
    expect(buildRoleText(base)).not.toContain('x'.repeat(401));
  });
  it('caps the description', () => {
    const t = buildRoleText({ ...base, enhancedJd: 'a'.repeat(20000) });
    expect(t.split('Description: ')[1].length).toBe(12000);
  });
  it('collapses runs of blank lines', () => {
    expect(buildRoleText({ ...base, enhancedJd: 'a\n\n\n\n\nb' })).toContain('a\n\nb');
  });
});

describe('textHash', () => {
  it('changes with model or text', () => {
    const h = textHash('m1', 't');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(textHash('m2', 't')).not.toBe(h);
    expect(textHash('m1', 'u')).not.toBe(h);
    expect(textHash('m1', 't')).toBe(h);
  });
});
