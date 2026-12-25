export const INSTITUTION_DOCUMENT_CATEGORIES = [
  'Registration Certificate',
  'PAN Card',
  'Address Proof',
  'Affiliation / Recognition Certificate',
  'Authorized Person’s ID Proof',
] as const;

export type InstitutionDocumentCategory = typeof INSTITUTION_DOCUMENT_CATEGORIES[number];

/**
 * Settings & Support (2026-11-29). The registration submission cycle keeps the five categories above; the
 * Institute Workspace adds the Institution Recognition Certificate and three identity assets. All share the
 * same private, versioned store and review history.
 */
export const WORKSPACE_DOCUMENT_CATEGORIES = [
  'Registration Certificate',
  'Institution Recognition Certificate',
  'Address Proof',
  'Authorized Person’s ID Proof',
  'Affiliation / Recognition Certificate',
  'PAN Card',
] as const;
export const IDENTITY_ASSET_CATEGORIES = ['Institute Logo', 'Seal / Stamp', 'Digital Signature'] as const;
export const SUPPORTING_DOCUMENT_CATEGORIES = ['Other Supporting Document'] as const;
export const ALL_DOCUMENT_CATEGORIES = [
  ...WORKSPACE_DOCUMENT_CATEGORIES,
  ...IDENTITY_ASSET_CATEGORIES,
  ...SUPPORTING_DOCUMENT_CATEGORIES,
] as const;
export type AnyDocumentCategory = typeof ALL_DOCUMENT_CATEGORIES[number];

export function isDocumentCategory(value: unknown): value is AnyDocumentCategory {
  return typeof value === 'string' && (ALL_DOCUMENT_CATEGORIES as readonly string[]).includes(value);
}
export function isIdentityAsset(value: string): boolean {
  return (IDENTITY_ASSET_CATEGORIES as readonly string[]).includes(value);
}
