import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(plain) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const DEFAULT_MEMBERS = [
  { email: 'leader@nhom.local', name: 'Trưởng nhóm', role: 'LEADER' },
  { email: 'tv2@nhom.local', name: 'Thành viên 2', role: 'MEMBER' },
  { email: 'tv3@nhom.local', name: 'Thành viên 3', role: 'MEMBER' },
  { email: 'tv4@nhom.local', name: 'Thành viên 4', role: 'MEMBER' },
];

async function main() {
  const existingCount = await prisma.user.count();
  if (existingCount > 0) {
    console.log(`[bootstrap-seed] Skipped: ${existingCount} users already exist.`);
    return;
  }

  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD?.trim();
  if (!defaultPassword || defaultPassword.length < 8) {
    throw new Error(
      'SEED_DEFAULT_PASSWORD must be configured with at least 8 characters when AUTO_SEED_IF_EMPTY=true.',
    );
  }
  const passwordHash = hashPassword(defaultPassword);

  for (const member of DEFAULT_MEMBERS) {
    await prisma.user.create({
      data: {
        email: member.email,
        name: member.name,
        role: member.role,
        passwordHash,
      },
    });
  }

  console.log('[bootstrap-seed] Created 4 initial team accounts.');
}

main()
  .catch((err) => {
    console.error('[bootstrap-seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
