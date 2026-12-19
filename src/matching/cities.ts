/** City label -> whole-word terms looked for in Role.requiredLocation. Checked by hand against the open roles' location text. */
export const CITY_ALIASES: Record<string, string[]> = {
  'New York': ['new york', 'new york city', 'nyc', 'ny'],
  'San Francisco': ['san francisco', 'sf', 'sf bay area', 'bay area'],
  Boston: ['boston'],
  Madrid: ['madrid'],
  London: ['london'],
  Singapore: ['singapore'],
  Seattle: ['seattle'],
  Paris: ['paris'],
};
