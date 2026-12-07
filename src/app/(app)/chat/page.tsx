import { redirect } from 'next/navigation';
import { ChatWorkspace } from '@/components/ChatWorkspace';
import { getTodayChatSummary } from '@/lib/ai';
import { getCurrentUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const initialSummary = await getTodayChatSummary();

  return <ChatWorkspace initialSummary={initialSummary} currentUserName={user.name} />;
}
