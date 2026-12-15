import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { fileURLToPath } from 'node:url';
const replica = await MongoMemoryReplSet.create({
  binary: { version:'7.0.24', downloadDir:fileURLToPath(new URL('../node_modules/.cache/mongodb-memory-server',import.meta.url)) },
  replSet:{count:1},
});
Object.assign(process.env,{ MONGODB_URI:replica.getUri(), MONGODB_DB_NAME:'local_store', APP_ORIGIN:'http://localhost:5173',
  PAYSTACK_SECRET_KEY:'',PAYSTACK_MODE:'test',RESEND_API_KEY:'',OWNER_USER_IDS:'' });
await import('./server.js');
