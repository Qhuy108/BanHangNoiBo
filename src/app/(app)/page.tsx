import { TodayClient } from '@/components/TodayClient';
import { prisma } from '@/lib/db';
import { buildOrderWhereClause, serializeOrderItem } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  const rows = await prisma.order.findMany({
    where: buildOrderWhereClause({ scope: 'today' }),
    include: {
      assignee: {
        select: {
          id: true,
          name: true,
          role: true,
          telegramUsername: true,
        },
      },
    },
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
  });

  const initialOrders = rows.map(serializeOrderItem);
  return <TodayClient initialOrders={initialOrders} />;
}
