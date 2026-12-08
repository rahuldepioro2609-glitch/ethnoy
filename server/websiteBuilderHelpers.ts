import { randomUUID } from 'node:crypto';
import { checkUsername } from '../src/utils/instituteWebsite.js';
import {
  ORG_TYPE_BY_CODE,
  defaultBuilderContent,
  evaluateWebsiteCompletion,
  formatInstituteId,
  type OrgTypeCode,
  type TemplateFamily,
} from '../src/utils/websiteBuilder.js';

type Row = Record<string, unknown>;
export interface BuilderQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface BuilderPool extends BuilderQueryClient {
  connect(): Promise<BuilderQueryClient & { release(): void }>;
}

export class BuilderError extends Error {
  constructor(public readonly status: number, message: string, public readonly code: string) {
    super(message);
  }
}

export async function allocateInstituteIdentifier(
  client: BuilderQueryClient,
  instituteId: string,
  orgTypeCode: OrgTypeCode,
): Promise<{ instituteCode: string; sequenceNumber: number; orgTypeCode: OrgTypeCode }> {
  const { rows: seqRows } = await client.query(
    `UPDATE organization_types SET next_sequence = next_sequence + 1 WHERE code = $1 RETURNING next_sequence`,
    [orgTypeCode],
  );
  if (!seqRows[0]) throw new BuilderError(400, 'Invalid organization type selected.', 'INVALID_ORG_TYPE');
  const sequenceNumber = Number(seqRows[0].next_sequence);
  const instituteCode = formatInstituteId(orgTypeCode, sequenceNumber);
  await client.query(
    `INSERT INTO institute_identifiers (institute_id, institute_code, organization_type_code, sequence_number)
     VALUES ($1, $2, $3, $4)`,
    [instituteId, instituteCode, orgTypeCode, sequenceNumber],
  );
  return { instituteCode, sequenceNumber, orgTypeCode };
}

export async function reserveInitialInstituteWebsite(
  client: BuilderQueryClient,
  input: {
    instituteId: string;
    instituteName: string;
    orgTypeCode: OrgTypeCode;
    username: string;
    templateFamily: TemplateFamily;
    contactEmail: string;
    address: string;
    about: string;
  },
): Promise<{ username: string; primaryDomain: string }> {
  const check = checkUsername(input.username);
  if (!check.ok) throw new BuilderError(400, check.reason, 'INVALID_USERNAME');
  const taken = await client.query(
    `SELECT 1 FROM institute_websites WHERE slug = $1 OR requested_slug = $1
      UNION ALL
     SELECT 1 FROM website_domains WHERE username = $1
     LIMIT 1`,
    [check.username],
  );
  if (taken.rows[0]) throw new BuilderError(409, 'This website username is already taken. Choose another.', 'USERNAME_TAKEN');
  const orgMeta = ORG_TYPE_BY_CODE[input.orgTypeCode];
  const primaryDomain = `${check.username}.eltnoy.com`;
  const initialDraft = {
    ...defaultBuilderContent(input.orgTypeCode, input.instituteName),
    about: input.about,
    contactEmail: input.contactEmail,
    address: input.address,
  };
  const completion = evaluateWebsiteCompletion({
    username: check.username,
    instituteName: input.instituteName,
    about: input.about,
    mission: '',
    contactEmail: input.contactEmail,
    address: input.address,
    hasLogo: false,
    hasBanner: false,
    photoCount: 0,
  });

  await client.query(
    `INSERT INTO institute_websites
       (institute_id, requested_slug, status, title, about, site_template, organization_type_code, template_family, publish_status, completion_percent)
     VALUES ($1, $2, 'draft', $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (institute_id) DO UPDATE SET
       requested_slug = EXCLUDED.requested_slug,
       title = EXCLUDED.title,
       about = EXCLUDED.about,
       site_template = EXCLUDED.site_template,
       organization_type_code = EXCLUDED.organization_type_code,
       template_family = EXCLUDED.template_family,
       publish_status = EXCLUDED.publish_status,
       completion_percent = EXCLUDED.completion_percent,
       updated_at = now()`,
    [input.instituteId, check.username, input.instituteName, input.about, orgMeta.slug, input.orgTypeCode, input.templateFamily, completion.readyForSubmission ? 'ready_for_submission' : 'draft', completion.percent],
  );

  await client.query(
    `INSERT INTO website_content (institute_id, draft_json) VALUES ($1, $2::jsonb)
     ON CONFLICT (institute_id) DO UPDATE SET draft_json = EXCLUDED.draft_json, updated_at = now()`,
    [input.instituteId, JSON.stringify(initialDraft)],
  );

  await client.query(
    `INSERT INTO website_domains (id, institute_id, username, primary_domain, domain_status, annual_renewal_fee_paise)
     VALUES ($1, $2, $3, $4, 'reserved', 90000)
     ON CONFLICT (institute_id) DO NOTHING`,
    [randomUUID(), input.instituteId, check.username, primaryDomain],
  );

  return { username: check.username, primaryDomain };
}
