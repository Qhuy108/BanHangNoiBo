export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.ENABLE_IN_PROCESS_CRON === 'true') {
    const { startReminderScheduler } = await import('./lib/reminders');
    startReminderScheduler();
  }
}
