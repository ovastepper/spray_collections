import { MongoClient, BSON } from 'mongodb';
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';

// Stream a consistent snapshot to an encrypted destination through the backup workflow.
// Never print document contents to a terminal or job log.
if (!process.env.BACKUP_URI || !process.env.BACKUP_DB || !process.argv[2]) {
  throw Error('Set BACKUP_URI and BACKUP_DB and supply a new destination file.');
}
const client = new MongoClient(process.env.BACKUP_URI);
const output = createWriteStream(process.argv[2], { flags: 'wx', mode: 0o600 });
await once(output, 'open');
const session = client.startSession({ snapshot: true });
try {
  const db = client.db(process.env.BACKUP_DB);
  for (const name of ['users', 'orders', 'products', 'images', 'settings', 'meta', 'reviews', 'alerts', 'audit']) {
    const projection = name === 'users' ? { reset: 0, verify: 0, pendingFactor: 0, factorUntil: 0 } : {};
    for await (const document of db.collection(name).find({}, { session, projection })) {
      const record = BSON.EJSON.stringify({ name, document }, { relaxed: false });
      if (!output.write(record + '\n')) await once(output, 'drain');
    }
  }
  output.end();
  await once(output, 'finish');
} finally {
  output.destroy();
  await session.endSession();
  await client.close();
}
