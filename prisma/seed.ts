import { PrismaClient, Role } from '@prisma/client';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

const DEFAULT_MEMBERS: ReadonlyArray<{
  email: string;
  name: string;
  role: Role;
}> = [
  { email: 'leader@nhom.local', name: 'Trưởng nhóm', role: Role.LEADER },
  { email: 'tv2@nhom.local', name: 'Thành viên 2', role: Role.MEMBER },
  { email: 'tv3@nhom.local', name: 'Thành viên 3', role: Role.MEMBER },
  { email: 'tv4@nhom.local', name: 'Thành viên 4', role: Role.MEMBER },
];

async function main() {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe123!';
  const passwordHash = hashPassword(defaultPassword);

  for (const member of DEFAULT_MEMBERS) {
    await prisma.user.upsert({
      where: { email: member.email },
      update: {},
      create: {
        email: member.email,
        name: member.name,
        role: member.role,
        passwordHash,
      },
    });
  }

  const count = await prisma.user.count();
  console.log(`Seeded users successfully. Total users in DB: ${count}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
