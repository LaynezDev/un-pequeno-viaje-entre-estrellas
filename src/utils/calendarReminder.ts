import { invitationConfig } from '../config/invitationConfig';
import {
  GlobalInvitationSettings,
  InvitationRecord,
  ResolvedEventDetails,
} from '../services/invitationService';

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface CalendarTimeParts {
  hour: number;
  minute: number;
}

export interface CalendarEventPayload {
  uid: string;
  title: string;
  location: string;
  description: string;
  startLocal: string;
  endLocal: string;
}

const SPANISH_MONTHS: Record<string, number> = {
  enero: 1,
  ene: 1,
  febrero: 2,
  feb: 2,
  marzo: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  mayo: 5,
  may: 5,
  junio: 6,
  jun: 6,
  julio: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  septiembre: 9,
  setiembre: 9,
  sep: 9,
  sept: 9,
  octubre: 10,
  oct: 10,
  noviembre: 11,
  nov: 11,
  diciembre: 12,
  dic: 12,
};

function pad2(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

function normalizeForLookup(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function extractFallbackYear(fallbackDeadline?: string): number {
  const yearMatch = fallbackDeadline?.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const parsed = Number(yearMatch[1]);
    if (parsed >= 2024 && parsed <= 2100) return parsed;
  }
  return 2026;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

/**
 * Parses a human-readable Spanish event date (e.g. "Sábado, 28 de Noviembre de 2026"),
 * ISO date ("2026-11-28"), or numeric date ("28/11/2026") into calendar parts.
 */
export function parseSpanishEventDate(
  dateText: string,
  fallbackDeadline?: string
): CalendarDateParts {
  const defaultYear = extractFallbackYear(fallbackDeadline);
  const cleaned = normalizeForLookup(dateText || '');

  // ISO: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
  }

  // Numeric: DD/MM/YYYY or DD-MM-YYYY
  const numericMatch = cleaned.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (numericMatch) {
    const day = Number(numericMatch[1]);
    const month = Number(numericMatch[2]);
    const year = Number(numericMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
  }

  // Spanish text: e.g. "sabado, 28 de noviembre de 2026" or "28 nov 2026"
  const monthNamesPattern = Object.keys(SPANISH_MONTHS)
    .sort((a, b) => b.length - a.length)
    .join('|');
  const textRegex = new RegExp(
    `\\b(\\d{1,2})\\s*(?:de\\s+)?(${monthNamesPattern})(?:\\s*(?:de|del)?\\s*(20\\d{2}))?\\b`
  );
  const textMatch = cleaned.match(textRegex);
  if (textMatch) {
    const day = Number(textMatch[1]);
    const month = SPANISH_MONTHS[textMatch[2]];
    const year = textMatch[3] ? Number(textMatch[3]) : defaultYear;
    if (month && isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
  }

  return { year: 2026, month: 11, day: 28 };
}

/**
 * Parses event time strings like "10:30 AM", "2:30 PM", "2.30 p. m.", "14:30", or "2 pm".
 */
export function parseEventTime(
  timeText: string,
  defaultHour: number,
  defaultMinute: number
): CalendarTimeParts {
  const normalized = normalizeForLookup(timeText || '')
    .replace(/\s+/g, ' ')
    .replace(/([ap])\.\s*m\.?/g, '$1m')
    .replace(/\b([ap])\.m\b/g, '$1m');

  const match = normalized.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (!match) {
    return { hour: defaultHour, minute: defaultMinute };
  }

  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3];

  if (minute < 0 || minute > 59) {
    return { hour: defaultHour, minute: defaultMinute };
  }

  if (meridiem === 'am') {
    if (hour < 1 || hour > 12) {
      return { hour: defaultHour, minute: defaultMinute };
    }
    if (hour === 12) hour = 0;
    return { hour, minute };
  }

  if (meridiem === 'pm') {
    if (hour < 1 || hour > 12) {
      return { hour: defaultHour, minute: defaultMinute };
    }
    if (hour < 12) hour += 12;
    return { hour, minute };
  }

  if (hour < 0 || hour > 23) {
    return { hour: defaultHour, minute: defaultMinute };
  }

  return { hour, minute };
}

function toTotalMinutes(time: CalendarTimeParts): number {
  return time.hour * 60 + time.minute;
}

function formatLocalDateTime(
  date: CalendarDateParts,
  totalMinutes: number
): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const hour = Math.floor(clamped / 60);
  const minute = clamped % 60;
  return `${date.year}${pad2(date.month)}${pad2(date.day)}T${pad2(hour)}${pad2(minute)}00`;
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Builds the calendar event title, schedule window, location, and detailed itinerary
 * tailored to the guest's invitation scope ('full' vs 'party_only').
 */
export function buildCalendarEventPayload(params: {
  invitation: InvitationRecord;
  eventInfo: ResolvedEventDetails;
  settings?: Partial<GlobalInvitationSettings>;
  attendingNames?: string[];
  invitationUrl?: string;
}): CalendarEventPayload {
  const { invitation, eventInfo, settings, attendingNames = [], invitationUrl } =
    params;

  const dateParts = parseSpanishEventDate(
    eventInfo.eventDate,
    settings?.rsvpDeadline
  );
  const massParsed = parseEventTime(eventInfo.massTime, 10, 30);
  const lunchParsed = parseEventTime(eventInfo.lunchTime, 11, 30);
  const partyParsed = parseEventTime(eventInfo.partyTime, 14, 30);

  const isPartyOnly = invitation.eventScope === 'party_only';
  const partyStartMin = toTotalMinutes(partyParsed);

  const startMin = isPartyOnly
    ? partyStartMin
    : Math.min(
        toTotalMinutes(massParsed),
        toTotalMinutes(lunchParsed),
        partyStartMin
      );
  const endMin = Math.min(
    23 * 60 + 59,
    Math.max(partyStartMin + 4 * 60, startMin + 4 * 60)
  );

  const title = isPartyOnly
    ? '🎂 Primer Cumpleaños de Christopher Gabriel'
    : '✨ Bautizo y Primer Cumpleaños de Christopher Gabriel';

  const location = isPartyOnly
    ? `${eventInfo.partyPlace}, ${eventInfo.partyAddress}`
    : `${eventInfo.massPlace}, ${eventInfo.massAddress}`;

  const cleanAttendees = attendingNames.map((n) => n.trim()).filter(Boolean);
  const lines: string[] = [
    `¡Nos dará muchísima alegría celebrar contigo ${
      isPartyOnly
        ? 'el primer cumpleaños'
        : 'el bautizo y primer cumpleaños'
    } de Christopher Gabriel!`,
    '',
    `Invitación para: ${invitation.displayTitle}`,
  ];

  if (cleanAttendees.length > 0) {
    lines.push(`Asistencia confirmada: ${cleanAttendees.join(', ')}`);
  }

  lines.push(`Fecha: ${eventInfo.eventDate}`, '');

  if (!isPartyOnly) {
    lines.push(
      `⛪ Sacramento del Bautismo — ${eventInfo.massTime}`,
      `${eventInfo.massPlace} (${eventInfo.massAddress})`
    );
    if (eventInfo.massMapsUrl) {
      lines.push(`Mapa: ${eventInfo.massMapsUrl}`);
    }
    lines.push(
      '',
      `🍽️ Almuerzo de Bautizo — ${eventInfo.lunchTime}`,
      `${eventInfo.lunchPlace} (${eventInfo.lunchAddress})`
    );
    if (eventInfo.lunchMapsUrl) {
      lines.push(`Mapa: ${eventInfo.lunchMapsUrl}`);
    }
    lines.push('');
  }

  lines.push(
    `🎂 Fiesta de Cumpleaños — ${eventInfo.partyTime}`,
    `${eventInfo.partyPlace} (${eventInfo.partyAddress})`
  );
  if (eventInfo.partyMapsUrl) {
    lines.push(`Mapa: ${eventInfo.partyMapsUrl}`);
  }

  if (eventInfo.giftNoteEnabled && eventInfo.giftNoteText) {
    lines.push('', `🎁 ${eventInfo.giftNoteTitle}:`, eventInfo.giftNoteText);
  }

  if (invitationUrl?.trim()) {
    lines.push('', `Ver tu invitación: ${invitationUrl.trim()}`);
  }

  const safeToken =
    (invitation.token || invitation.id || 'invitado').replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    ) || 'invitado';

  return {
    uid: `christopher-gabriel-${safeToken}-${invitation.eventScope || 'full'}@estrellas.app`,
    title,
    location,
    description: lines.join('\n'),
    startLocal: formatLocalDateTime(dateParts, startMin),
    endLocal: formatLocalDateTime(dateParts, endMin),
  };
}

/**
 * Generates a Google Calendar "Add Event" link using the resolved local schedule.
 */
export function buildGoogleCalendarUrl(payload: CalendarEventPayload): string {
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', payload.title);
  url.searchParams.set('dates', `${payload.startLocal}/${payload.endLocal}`);
  url.searchParams.set('details', payload.description);
  url.searchParams.set('location', payload.location);

  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) {
      url.searchParams.set('ctz', timeZone);
    }
  } catch {
    // Ignore if Intl timeZone is unavailable
  }

  return url.toString();
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an RFC 5545 content line so no folded segment exceeds 75 UTF-8 octets
 * without splitting multi-byte UTF-8 characters (tildes, ñ, emojis).
 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const segments: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    const limit = segments.length === 0 ? 75 : 74;
    if (currentBytes + charBytes > limit && current.length > 0) {
      segments.push(current);
      current = char;
      currentBytes = charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    segments.push(current);
  }

  return segments.join('\r\n ');
}

/**
 * Builds an RFC 5545 `.ics` file with two built-in VALARM reminders
 * (1 day before and 2 hours before the event).
 */
export function buildIcsFileContent(payload: CalendarEventPayload): string {
  const dtStamp = formatUtcTimestamp(new Date());
  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Christopher Gabriel//Un Pequeno Viaje Entre Estrellas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(payload.uid)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${payload.startLocal}`,
    `DTEND:${payload.endLocal}`,
    `SUMMARY:${escapeIcsText(payload.title)}`,
    `LOCATION:${escapeIcsText(payload.location)}`,
    `DESCRIPTION:${escapeIcsText(payload.description)}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Mañana es la celebración de ${invitationConfig.protagonistName}`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`¡Hoy celebramos a ${invitationConfig.protagonistName}! Nos vemos pronto`)}`,
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}

/**
 * Triggers browser download of an `.ics` calendar file compatible with
 * Apple Calendar, Outlook, and mobile calendar apps.
 */
export function downloadIcsReminder(
  payload: CalendarEventPayload,
  filename = 'celebracion-christopher-gabriel.ics'
): void {
  const icsContent = buildIcsFileContent(payload);
  const blob = new Blob([icsContent], {
    type: 'text/calendar;charset=utf-8',
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
}
