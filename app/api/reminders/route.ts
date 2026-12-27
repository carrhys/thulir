import { handleSchedule } from '@vercel/schedules';
import { getDb } from '@/lib/db';
import { runReminders } from '@/lib/reminders';

/** Started every hour by Vercel's scheduler (vercel.json). It has no public address there. */
export const POST = handleSchedule(async () => {
  console.log('Reminders sent:', await runReminders(await getDb()));
});
