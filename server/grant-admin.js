import 'dotenv/config';
import { closeDatabase, getDatabase } from './lib/database.js';
import { emailAddress } from './lib/validation.js';

try {
  const email = emailAddress(process.argv[2]);
  const { db } = await getDatabase();
  const result = await db.collection('users').updateOne({ email }, { $set: { role: 'admin' } });
  if (!result.matchedCount) throw new Error('Create this account through the storefront before granting admin access.');
  console.log(`Administrator access granted to ${email}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
