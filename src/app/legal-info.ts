// Business details used by the Terms, Privacy Policy and Disclaimer.
// Fill these in when the LLC is formed. Until then the pages fall back to
// "RegretFolio", leave out the address, and name Colorado courts generally.
export const LEGAL = {
  llcName: 'RegretFolio LLC' as string,        // e.g. "RegretFolio LLC"
  mailingAddress: '280 Capitol Reef Street, Berthoud, CO 80513' as string, // registered agent or PO box
  county: 'Larimer' as string,         // e.g. "Denver"
  effectiveDate: 'December 1, 2026',
};

export const operator = LEGAL.llcName || 'RegretFolio';
export const CONTACT_EMAIL = 'hello@regretfolio.com';
