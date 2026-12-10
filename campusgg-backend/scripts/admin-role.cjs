const { Client, escapeIdentifier } = require('pg');
const { isUUID } = require('class-validator');

async function main() {
  const [action, id, ...extra] = process.argv.slice(2);
  if (!['grant', 'revoke'].includes(action) || !isUUID(id) || extra.length) {
    throw new Error('Usage: npm run admin:role -- <grant|revoke> <user-uuid>');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const schema = escapeIdentifier(process.env.DATABASE_SCHEMA || 'public');
  const grant = action === 'grant';
  await client.connect();
  try {
    const result = await client.query(
      `UPDATE ${schema}.users SET is_admin = $2
       WHERE id = $1 AND (NOT $2 OR edu_verified)`,
      [id, grant],
    );
    if (!result.rowCount) {
      throw new Error(grant ? 'Verified account not found.' : 'Account not found.');
    }
    console.log(`Administrator access ${grant ? 'granted' : 'revoked'} for ${id}.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
