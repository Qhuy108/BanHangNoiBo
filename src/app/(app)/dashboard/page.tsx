import { DashboardClient } from '@/components/DashboardClient';
import { computeDashboardStats } from '@/lib/analytics';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [users, deliveredOrders] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true },
    }),
    prisma.order.findMany({
      where: { status: 'DELIVERED' },
      select: {
        assigneeId: true,
        channel: true,
        quantity: true,
        totalAmount: true,
        paymentMethod: true,
        status: true,
      },
    }),
  ]);

  const initialData = computeDashboardStats(users, deliveredOrders);
  return <DashboardClient initialData={initialData} />;
}
