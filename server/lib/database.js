import { MongoClient } from 'mongodb';

let connection;

export const initializeIndexes = async (db) => {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('sessions').createIndex({ userId: 1 }),
    db.collection('authAttempts').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('products').createIndex({images:1}),
    db.collection('orders').createIndex({paymentRef:1},{unique:true,sparse:true}),
    db.collection('orders').createIndex({paymentStatus:1,status:1,expiresAt:1}),
    db.collection('orders').createIndex({ userId: 1, createdAt: -1 }),
    db.collection('orders').createIndex({ createdAt: -1 }),
  ]);
};

export const getDatabase = async () => {
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    const error = new Error('Set MONGODB_URI and MONGODB_DB_NAME on the server to connect the database.');
    error.status = 503;
    throw error;
  }
  if (!connection) {
    connection = (async () => {
      const client = new MongoClient(process.env.MONGODB_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      });
      try {
        await client.connect();
        const db = client.db(process.env.MONGODB_DB_NAME);
        await initializeIndexes(db);
        return { client, db };
      } catch (error) {
        await client.close();
        throw error;
      }
    })().catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
};

export const closeDatabase = async () => {
  if (connection) {
    const { client } = await connection;
    await client.close();
    connection = undefined;
  }
};
