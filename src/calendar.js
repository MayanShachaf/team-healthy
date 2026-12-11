import { getScheduledDoses } from './state.js';

function pad(n) {
  return String(n).padStart(2, '0');
}

function makeEvent({ uid, title, description, hhmm }) {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  const now = new Date();
  const y = now.getFullYear();
  const mo = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const start = `${y}${mo}${d}T${pad(h)}${pad(m)}00`;
  const endMinutes = h * 60 + m + 15;
  const endH = pad(Math.floor(endMinutes / 60) % 24);
  const endM = pad(endMinutes % 60);
  const end = `${y}${mo}${d}T${endH}${endM}00`;

  return [
    'BEGIN:VEVENT',
    `UID:${uid}@pillpop.app`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'END:VALARM',
    'END:VEVENT'
  ].join('\r\n');
}

export function downloadPillCalendar(member) {
  const doses = getScheduledDoses(member);
  if (!doses.length) return false;

  const name = member.name || 'Friend';
  const events = doses.map((dose, idx) =>
    makeEvent({
      uid: `pillpop-${dose.doseKey}-${Date.now()}-${idx}`,
      title: `${dose.emoji} ${dose.pillName}${dose.dosage ? ` (${dose.dosage})` : ''} — Take & Snap Photo!`,
      description: `Hey ${name}! Reminder to take your ${dose.pillName}, snap a quick photo of it in PillPop, and unlock your fun couple mission! 💊📸`,
      hhmm: dose.scheduledTime
    })
  );

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PillPop//Daily Pill Reminder//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PillPop-${(member.name || 'Reminders').replace(/[^a-zA-Z0-9_-]/g, '')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
