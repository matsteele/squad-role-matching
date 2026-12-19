// One-line announcements for the page's live region.
export const ANNOUNCE = 'pf-announce';
export const announce = (text: string) => window.dispatchEvent(new CustomEvent<string>(ANNOUNCE, { detail: text }));
