import { OrdersClient } from '@/components/OrdersClient';
import { prisma } from '@/lib/db';
import { serializeOrderItem } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  const rows = await prisma.order.findMany({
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
    orderBy: [{ createdAt: 'desc' }],
  });

  const initialOrders = rows.map(serializeOrderItem);
  return <OrdersClient initialOrders={initialOrders} />;
}
