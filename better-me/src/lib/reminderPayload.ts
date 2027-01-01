// The only readable thing the server receives: times, generic wording,
// and which reminders are already taken care of.

import type { ReminderState } from '../../shared/reminders.ts';
import { addDays, range, toMin } from '../../shared/time.ts';
import { doneReminders, eventsOn, overridesFor, reminders, settings, today, zone } from './domain.ts';

export function reminderPayload(): ReminderState {
  const s = settings(), t = today();
  const ahead = range(addDays(t, -2), addDays(t, 60));
  return {
    tz: zone(), dayStart: toMin(s.dayStart),
    quiet: { on: s.quietOn, from: s.quietFrom, to: s.quietTo }, maxPerDay: s.maxPerDay,
    reminders: reminders().map(({ id, time, title, body, enabled, days }) => ({ id, time, title: title.replace('{name}', s.name || 'there'), body, enabled, ...(days ? { days } : {}) })),
    overrides: overridesFor(ahead),
    done: Object.fromEntries(range(addDays(t, -1), t).map((d) => [d, doneReminders(d)])),
    events: ahead.flatMap((d) => eventsOn(d).filter((e) => e.remind && e.time).map((e) => ({ id: e.id.slice(6, 42), date: d, min: toMin(e.time) }))),
  };
}
