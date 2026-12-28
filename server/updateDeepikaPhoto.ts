import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from './db.js';

async function main() {
  const candidates = [
    path.resolve(import.meta.dirname, '..', 'dist', 'assets', 'ngo-members', 'deepika-dhakad.jpg'),
    path.resolve(import.meta.dirname, '..', 'public', 'assets', 'ngo-members', 'deepika-dhakad.jpg'),
  ];
  let buf: Buffer | null = null;
  for (const candidate of candidates) {
    try {
      buf = await fs.readFile(candidate);
      break;
    } catch {
      // try next path
    }
  }
  if (!buf) {
    throw new Error(`Photo file not found in any expected path: ${candidates.join(', ')}`);
  }
  const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;

  console.log(`Loaded photo (${buf.length} bytes, data URL length ${dataUrl.length})`);

  const memberRes = await pool.query(
    `UPDATE ngo_memberships
        SET photo_data_url = $1,
            updated_at = now()
      WHERE lower(applicant_name) LIKE '%deepika%dhakad%'
      RETURNING id, membership_code, applicant_name, email`,
    [dataUrl],
  );
  console.log(`Updated ngo_memberships rows: ${memberRes.rowCount ?? 0}`);
  for (const row of memberRes.rows) {
    console.log(' - Member:', row.membership_code, row.applicant_name, row.email);
  }

  const teamRes = await pool.query(
    `UPDATE ngo_team_members
        SET photo_url = $1,
            updated_at = now()
      WHERE lower(full_name) LIKE '%deepika%dhakad%'
      RETURNING id, full_name, designation`,
    ['/assets/ngo-members/deepika-dhakad.jpg'],
  ).catch(() => ({ rowCount: 0, rows: [] }));
  console.log(`Updated ngo_team_members rows: ${teamRes.rowCount ?? 0}`);
  for (const row of teamRes.rows) {
    console.log(' - Team member:', row.full_name, row.designation);
  }

  await pool.end();
}

main().catch(async (err) => {
  console.error('Failed to update Deepika Dhakad photo:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
