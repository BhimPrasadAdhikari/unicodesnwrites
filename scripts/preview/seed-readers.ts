/**
 * Adds two SYNTHETIC reader accounts to the THROWAWAY preview database, for the
 * reading-progress checks in scripts/preview/reading-progress-e2e.mjs.
 *
 * - Refuses to run unless MONGODB_URI points at 127.0.0.1/localhost.
 * - The password comes from PREVIEW_READER_PASSWORD (generated per CI run and
 *   masked); no real user data is involved.
 *
 * Usage: MONGODB_URI=mongodb://127.0.0.1:27017/preview PREVIEW_READER_PASSWORD=... npx tsx scripts/preview/seed-readers.ts
 */
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const URI = process.env.MONGODB_URI || '';
const PASSWORD = process.env.PREVIEW_READER_PASSWORD || '';

export const PREVIEW_READERS = ['reader-a@example.test', 'reader-b@example.test'];

async function main() {
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(URI)) {
    throw new Error('Refusing to seed: MONGODB_URI must point at a local throwaway database (127.0.0.1/localhost).');
  }
  if (PASSWORD.length < 16) throw new Error('Set PREVIEW_READER_PASSWORD (16+ characters).');

  await mongoose.connect(URI);
  const users = mongoose.connection.db!.collection('users');
  const hash = await bcrypt.hash(PASSWORD, 12);
  for (const [index, email] of PREVIEW_READERS.entries()) {
    await users.deleteMany({ email });
    await users.insertOne({
      email,
      password: hash,
      name: `Preview Reader ${index === 0 ? 'A' : 'B'}`,
      role: 'learner',
      emailVerified: new Date(),
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  await mongoose.connection.db!.collection('readingprogresses').deleteMany({});
  console.log(`Seeded ${PREVIEW_READERS.length} synthetic readers.`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
