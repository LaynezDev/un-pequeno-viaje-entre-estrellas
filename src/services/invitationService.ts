import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { getDb } from '../config/firebaseConfig';
import { invitationConfig } from '../config/invitationConfig';

export type AttendanceStatus = 'pending' | 'attending' | 'declined';

/**
 * Ámbito del evento al que está invitado:
 * - 'full': Almuerzo de Bautizo a las 11:30 AM + Celebración de Cumpleaños a las 2:30 PM (por defecto)
 * - 'party_only': Únicamente Fiesta de Cumpleaños a las 2:30 PM
 */
export type EventScope = 'full' | 'party_only';

/**
 * Tipo de público de la invitación:
 * - 'kids_with_adult': Incluye niño(s) y un adulto acompañante
 * - 'adults_only': Exclusivamente para adultos
 */
export type InvitationAudience = 'kids_with_adult' | 'adults_only';

export type MemberRole = 'child' | 'adult';

export const CURRENT_GUEST_DB_RESET_VERSION = '2026-12-04-v1';

export interface InvitationMember {
  id: string;
  name: string;
  status: AttendanceStatus;
  /** Rol de la persona en invitaciones mixtas ('child' o 'adult') */
  role?: MemberRole;
  /** Teléfono o WhatsApp específico de esta persona */
  phone?: string;
}

export interface FamilyGroup {
  id: string;
  name: string;
  createdAt: string;
}

export interface EventTable {
  id: string;
  name: string;
  capacity: number;
  notes?: string;
  createdAt: string;
}

export interface InvitationRecord {
  id: string;
  token: string;
  /** Título visible en el saludo de la invitación, ej: "Esposos Picapiedra" o "Mateo Picapiedra" */
  displayTitle: string;
  /** ID de la familia si pertenece a un grupo familiar (para que puedan ver quiénes de su familia ya confirmaron) */
  familyGroupId: string | null;
  /** Miembros titulares incluidos en esta invitación (1 para individual, 2+ para esposos/pareja) */
  members: InvitationMember[];
  /** Cantidad máxima permitida de acompañantes adicionales (+0, +1, +2, +3) */
  maxPlusOnes: 0 | 1 | 2 | 3;
  /** Cuántos acompañantes adicionales seleccionó llevar (0 a maxPlusOnes) */
  selectedPlusOnesCount: number;
  /** Nombres obligatorios de cada acompañante seleccionado */
  plusOneNames: string[];
  /** Teléfonos opcionales de los acompañantes (+1, +2, +3) */
  companionPhones?: string[];
  /** Mensaje opcional para Christopher Gabriel */
  notes?: string;
  /** Número de teléfono / WhatsApp del contacto de la invitación */
  phone?: string;
  /** ID de la mesa asignada para el evento */
  tableId?: string | null;
  /** Tipo de evento: 'full' (Bautizo 11:30 AM + Cumpleaños 2:30 PM) o 'party_only' (Solo Cumpleaños 2:30 PM) */
  eventScope?: EventScope;
  /** Categoría de público: 'kids_with_adult' (Niño(s) + Adulto) o 'adults_only' (Solo Adultos) */
  audienceType?: InvitationAudience;
  /** Última alerta generada al confirmar (respaldo en tiempo real que no depende de reglas de la colección alerts) */
  lastAlert?: RsvpAlertRecord;
  respondedAt: string | null;
  createdAt: string;
}

export interface AdminDevice {
  id: string;
  name: string;
  platform?: string;
  registeredAt: string;
  lastActiveAt: string;
}

export interface RsvpAlertRecord {
  id: string;
  invitationId: string;
  displayTitle: string;
  summary: string;
  details: {
    attending: string[];
    declined: string[];
    plusOnes: string[];
    notes?: string;
  };
  eventScope: EventScope;
  timestamp: string;
  read: boolean;
}

export interface GlobalInvitationSettings {
  /** PIN almacenado en la base de datos para ingresar a /mi_dashboard */
  dashboardPin: string;
  /** Fecha límite (ISO string YYYY-MM-DDTHH:mm) hasta la que los invitados pueden modificar su confirmación */
  rsvpDeadline: string;
  /** Fecha legible del evento (ej. "Sábado, 28 de Noviembre de 2026") */
  eventDate?: string;
  /** Hora editable de la Misa de Bautizo */
  massTime?: string;
  /** Lugar / Parroquia de la Misa */
  massPlace?: string;
  /** Dirección de la Misa */
  massAddress?: string;
  /** URL de Google Maps de la Misa */
  massMapsUrl?: string;
  /** Hora editable del Almuerzo de Bautizo */
  lunchTime?: string;
  /** Lugar del Almuerzo de Bautizo */
  lunchPlace?: string;
  /** Dirección del Almuerzo de Bautizo */
  lunchAddress?: string;
  /** URL de Google Maps del Almuerzo de Bautizo */
  lunchMapsUrl?: string;
  /** Si es true, el almuerzo usa el mismo lugar y dirección que el cumpleaños */
  sameLocationForLunch?: boolean;
  /** Hora editable de la Fiesta de Cumpleaños */
  partyTime?: string;
  /** Lugar principal del evento (Cumpleaños / Recepción) */
  eventPlace?: string;
  /** Dirección modificable del evento */
  eventAddress?: string;
  /** URL de Google Maps del evento */
  eventMapsUrl?: string;
  /** Alias heredado: si es true, el almuerzo de bautizo usa el mismo lugar y dirección */
  sameLocationForBaptism?: boolean;
  /** Alias heredado: Lugar de ceremonia/almuerzo de bautizo */
  baptismPlace?: string;
  /** Alias heredado: Dirección de ceremonia/almuerzo de bautizo */
  baptismAddress?: string;
  /** Alias heredado: URL de Google Maps del bautizo */
  baptismMapsUrl?: string;
  /** Versión de limpieza de base de datos de invitados ejecutada */
  guestDbResetVersion?: string;
  /** Teléfono de WhatsApp de Papá para alertas */
  adminPhoneDad?: string;
  /** Teléfono de WhatsApp de Mamá para alertas */
  adminPhoneMom?: string;
  /** Lista de dispositivos autorizados de los papás */
  adminDevices?: AdminDevice[];
  /** Activa o desactiva la página pública de fotos y videos (/fotos) */
  galleryEnabled?: boolean;
  /** Activa o desactiva que los invitados puedan ver las fotos y videos subidos */
  galleryPublicViewEnabled?: boolean;
  /** Activa o desactiva la subida de nuevas fotos y videos por los invitados */
  galleryUploadsEnabled?: boolean;
  /** Activa o desactiva el mensaje de sugerencia de regalo en todas las invitaciones */
  giftNoteEnabled?: boolean;
  /** Título editable de la tarjeta de regalo */
  giftNoteTitle?: string;
  /** Texto editable de la sugerencia de regalo */
  giftNoteText?: string;
  updatedAt: string;
}

const LS_SETTINGS_KEY = 'cg_inv_settings_v1';
const LS_FAMILIES_KEY = 'cg_inv_families_v1';
const LS_INVITATIONS_KEY = 'cg_inv_records_v1';
const LS_TABLES_KEY = 'cg_inv_tables_v1';
const LS_ALERTS_KEY = 'cg_inv_alerts_v1';
const LS_DEVICE_ID_KEY = 'cg_admin_device_id_v1';
const LS_GUEST_DB_RESET_VERSION_KEY = 'cg_guest_db_reset_version';

const DEFAULT_SETTINGS: GlobalInvitationSettings = {
  dashboardPin: '2026',
  rsvpDeadline: '2026-11-25T23:59',
  eventDate: invitationConfig.eventDetails.date,
  massTime: invitationConfig.eventDetails.massTime,
  massPlace: invitationConfig.eventDetails.baptismPlace,
  massAddress: invitationConfig.eventDetails.baptismAddress,
  massMapsUrl: invitationConfig.eventDetails.baptismMapsUrl,
  lunchTime: invitationConfig.eventDetails.lunchTime,
  lunchPlace: invitationConfig.eventDetails.lunchPlace,
  lunchAddress: invitationConfig.eventDetails.lunchAddress,
  lunchMapsUrl: invitationConfig.eventDetails.lunchMapsUrl,
  sameLocationForLunch: true,
  partyTime: invitationConfig.eventDetails.receptionTime,
  eventPlace: invitationConfig.eventDetails.receptionPlace,
  eventAddress: invitationConfig.eventDetails.receptionAddress,
  eventMapsUrl: invitationConfig.eventDetails.receptionMapsUrl,
  sameLocationForBaptism: false,
  baptismPlace: invitationConfig.eventDetails.baptismPlace,
  baptismAddress: invitationConfig.eventDetails.baptismAddress,
  baptismMapsUrl: invitationConfig.eventDetails.baptismMapsUrl,
  guestDbResetVersion: CURRENT_GUEST_DB_RESET_VERSION,
  adminPhoneDad: '',
  adminPhoneMom: '',
  adminDevices: [],
  galleryEnabled: true,
  galleryPublicViewEnabled: true,
  galleryUploadsEnabled: true,
  giftNoteEnabled: true,
  giftNoteTitle: invitationConfig.eventDetails.giftNoteTitle,
  giftNoteText: invitationConfig.eventDetails.giftNote,
  updatedAt: new Date().toISOString(),
};

const MOJIBAKE_PATTERN = /(?:Ã[\u0080-\u00FF]|Â[\u0080-\u00FF]|â€|ðŸ)/;
const STRICT_UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

/**
 * Repairs common UTF-8-as-Latin1 mojibake (e.g. "SofÃ­a" -> "Sofía") and normalizes
 * all strings to Unicode NFC so Spanish accents always render accurately.
 */
export function normalizeUtf8Text(input: string): string {
  if (!input) return input;
  let result = input;

  if (MOJIBAKE_PATTERN.test(result)) {
    let allSingleByte = true;
    const bytes = new Uint8Array(result.length);
    for (let i = 0; i < result.length; i++) {
      const code = result.charCodeAt(i);
      if (code > 255) {
        allSingleByte = false;
        break;
      }
      bytes[i] = code;
    }

    if (allSingleByte) {
      try {
        result = STRICT_UTF8_DECODER.decode(bytes);
      } catch {
        // Fallback below if full string is not valid byte-packed UTF-8
      }
    }

    if (MOJIBAKE_PATTERN.test(result)) {
      result = result.replace(
        /[\u00C2-\u00F4][\u0080-\u00BF]{1,3}/g,
        (segment) => {
          try {
            const segBytes = new Uint8Array(segment.length);
            for (let i = 0; i < segment.length; i++) {
              segBytes[i] = segment.charCodeAt(i);
            }
            return STRICT_UTF8_DECODER.decode(segBytes);
          } catch {
            return segment;
          }
        }
      );
    }
  }

  return result.normalize('NFC');
}

/**
 * Recursively normalizes all strings to valid UTF-8 NFC and strips `undefined` properties
 * so Firestore setDoc never rejects them.
 */
export function sanitizeUtf8Data<T>(value: T): T {
  if (typeof value === 'string') {
    return normalizeUtf8Text(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeUtf8Data(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = sanitizeUtf8Data(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

function stripUndefined<T>(value: T): T {
  return sanitizeUtf8Data(value);
}

export interface ResolvedEventDetails {
  eventDate: string;
  massTime: string;
  massPlace: string;
  massAddress: string;
  massMapsUrl: string;
  lunchTime: string;
  lunchPlace: string;
  lunchAddress: string;
  lunchMapsUrl: string;
  partyTime: string;
  partyPlace: string;
  partyAddress: string;
  partyMapsUrl: string;
  receptionPlace: string;
  receptionAddress: string;
  receptionMapsUrl: string;
  baptismPlace: string;
  baptismAddress: string;
  baptismMapsUrl: string;
  giftNoteEnabled: boolean;
  giftNoteTitle: string;
  giftNoteText: string;
}

const LEGACY_GIFT_NOTE_DEFAULT =
  '¡Atención, viajeros! En mi primer año crezco a la velocidad de la luz. Si quieres traerme un regalito, me hará muy feliz ropa de algodón talla 24 meses (2T), juguetes Montessori o un sobrecito en efectivo para llenar mi alcancía de sueños.';

function buildMapsUrl(
  customUrl?: string,
  address?: string,
  fallbackUrl?: string
): string {
  if (customUrl?.trim()) return customUrl.trim();
  if (address?.trim()) {
    return `https://maps.google.com/?q=${encodeURIComponent(address.trim())}`;
  }
  return fallbackUrl || '';
}

/**
 * Resolves live event date, times, places, addresses, and Maps URLs from Firestore settings
 * with fallback to invitationConfig.
 */
export function resolveEventDetails(
  settings?: Partial<GlobalInvitationSettings>
): ResolvedEventDetails {
  const s = settings ? sanitizeUtf8Data(settings) : undefined;
  const eventDate =
    s?.eventDate?.trim() || invitationConfig.eventDetails.date;

  const massTime =
    s?.massTime?.trim() || invitationConfig.eventDetails.massTime;
  const massPlace =
    s?.massPlace?.trim() ||
    s?.baptismPlace?.trim() ||
    invitationConfig.eventDetails.baptismPlace;
  const massAddress =
    s?.massAddress?.trim() ||
    s?.baptismAddress?.trim() ||
    invitationConfig.eventDetails.baptismAddress;
  const massMapsUrl = buildMapsUrl(
    s?.massMapsUrl || s?.baptismMapsUrl,
    s?.massAddress || s?.baptismAddress,
    invitationConfig.eventDetails.baptismMapsUrl
  );

  const partyTime =
    s?.partyTime?.trim() || invitationConfig.eventDetails.receptionTime;
  const partyPlace =
    s?.eventPlace?.trim() || invitationConfig.eventDetails.receptionPlace;
  const partyAddress =
    s?.eventAddress?.trim() ||
    invitationConfig.eventDetails.receptionAddress;
  const partyMapsUrl = buildMapsUrl(
    s?.eventMapsUrl,
    s?.eventAddress,
    invitationConfig.eventDetails.receptionMapsUrl
  );

  const lunchTime =
    s?.lunchTime?.trim() || invitationConfig.eventDetails.lunchTime;
  const useSameLunchLocation =
    s?.sameLocationForLunch ?? s?.sameLocationForBaptism ?? false;

  const lunchPlace = useSameLunchLocation
    ? partyPlace
    : s?.lunchPlace?.trim() || partyPlace;
  const lunchAddress = useSameLunchLocation
    ? partyAddress
    : s?.lunchAddress?.trim() || partyAddress;
  const lunchMapsUrl = useSameLunchLocation
    ? partyMapsUrl
    : buildMapsUrl(s?.lunchMapsUrl, s?.lunchAddress, partyMapsUrl);

  return {
    eventDate,
    massTime,
    massPlace,
    massAddress,
    massMapsUrl,
    lunchTime,
    lunchPlace,
    lunchAddress,
    lunchMapsUrl,
    partyTime,
    partyPlace,
    partyAddress,
    partyMapsUrl,
    receptionPlace: partyPlace,
    receptionAddress: partyAddress,
    receptionMapsUrl: partyMapsUrl,
    baptismPlace: massPlace,
    baptismAddress: massAddress,
    baptismMapsUrl: massMapsUrl,
    giftNoteEnabled: s?.giftNoteEnabled !== false,
    giftNoteTitle:
      s?.giftNoteTitle?.trim() || invitationConfig.eventDetails.giftNoteTitle,
    giftNoteText:
      !s?.giftNoteText?.trim() ||
      s.giftNoteText.trim() === LEGACY_GIFT_NOTE_DEFAULT
        ? invitationConfig.eventDetails.giftNote
        : s.giftNoteText.trim(),
  };
}

/**
 * Resolves live event locations from Firestore settings with fallback to invitationConfig.
 */
export function resolveEventLocations(
  settings?: Partial<GlobalInvitationSettings>
): ResolvedEventDetails {
  return resolveEventDetails(settings);
}

/**
 * Formats an ISO datetime-local deadline string into a readable Spanish label.
 */
export function formatDeadlineLabel(deadlineIso: string): string {
  if (!deadlineIso) return '';
  const dt = new Date(deadlineIso);
  if (Number.isNaN(dt.getTime())) {
    return deadlineIso.replace('T', ' ');
  }
  const datePart = dt.toLocaleDateString('es-GT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = dt.toLocaleTimeString('es-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} • ${timePart}`;
}

/**
 * Formats a list of names in natural Spanish ("A", "A y B", "A, B y C").
 */
export function formatSpanishNameList(names: string[]): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} y ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')} y ${clean[clean.length - 1]}`;
}

/**
 * Extracts child names from an invitation, falling back cleanly if no explicit child role is set.
 */
export function getChildNamesFromInvitation(
  inv: Pick<InvitationRecord, 'audienceType' | 'members' | 'displayTitle'>
): string[] {
  const explicitChildren = inv.members
    .filter((m) => m.role === 'child')
    .map((m) => normalizeUtf8Text(m.name).trim())
    .filter(Boolean);
  if (explicitChildren.length > 0) return explicitChildren;

  if (inv.audienceType === 'kids_with_adult') {
    const allMemberNames = inv.members
      .map((m) => normalizeUtf8Text(m.name).trim())
      .filter(Boolean);
    if (allMemberNames.length > 0) return allMemberNames;
    if (inv.displayTitle.trim()) {
      return [normalizeUtf8Text(inv.displayTitle).trim()];
    }
  }
  return [];
}

/**
 * Determines whether an invitation targets children (+ accompanying adult).
 */
export function isKidsInvitation(
  inv: Pick<InvitationRecord, 'audienceType' | 'members'>
): boolean {
  return (
    inv.audienceType === 'kids_with_adult' ||
    inv.members.some((m) => m.role === 'child')
  );
}

/**
 * Generates the exact personalized base greeting message from Christopher Gabriel
 * depending on whether the invitation includes children or is adults-only.
 */
export function buildInvitationGreetingMessage(
  inv: Pick<InvitationRecord, 'audienceType' | 'members' | 'displayTitle'>
): string {
  if (isKidsInvitation(inv)) {
    const childNames = getChildNamesFromInvitation(inv);
    const targetName =
      childNames.length > 0
        ? formatSpanishNameList(childNames)
        : '[nombre de niño o niños]';

    if (childNames.length > 1) {
      return `¡Hola ${targetName}!\nTe saluda Christopher Gabriel, les cuento que mis papis me están organizando la celebración de mi primer añito y bautizo. Me encantaría celebrar con ustedes. Pídele a tu mami o papi que nos confirmen si pueden acompañarnos a festejar. (Tenemos un lugarcito reservado para ustedes y un acompañante)\n¡Será una alegría celebrar con ustedes! Saludos`;
    }

    return `¡Hola ${targetName}!\nTe saluda Christopher Gabriel, te cuento que mis papis me están organizando la celebración de mi primer añito y bautizo. Me encantaría celebrar contigo. Pídele a tu mami o papi que nos confirme si puede acompañarnos a festejar. (Tenemos un lugarcito reservado para ti y un acompañante)\n¡Será una alegría celebrar contigo! Saludos`;
  }

  return '¡Hola! soy Christopher Gabriel: 🎈 mami y papi están preparando mi cumpleaños y me encantaría que vinieras a celebrar conmigo. Por favor, avísanos si nos puedes acompañar ese día (tenemos reservado tu lugarcito). ¡Qué emoción poder conocernos por fin! Un abrazo.';
}

/**
 * Generates a unique URL-safe token for an invitation
 */
export function generateInvitationToken(prefix = 'inv'): string {
  const cleanPrefix = prefix
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 16);
  const rand = Math.random().toString(36).substring(2, 7);
  return `${cleanPrefix || 'inv'}-${rand}`;
}

// ==================== LOCAL STORAGE HELPERS (When Firebase is not yet configured) ====================

function ensureLocalSeed() {
  if (!localStorage.getItem(LS_SETTINGS_KEY)) {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
  }
  if (!localStorage.getItem(LS_FAMILIES_KEY)) {
    localStorage.setItem(LS_FAMILIES_KEY, JSON.stringify([]));
  }
  if (!localStorage.getItem(LS_INVITATIONS_KEY)) {
    localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify([]));
  }
  if (!localStorage.getItem(LS_TABLES_KEY)) {
    localStorage.setItem(LS_TABLES_KEY, JSON.stringify([]));
  }
}

function getLocalSettings(): GlobalInvitationSettings {
  ensureLocalSeed();
  try {
    return JSON.parse(localStorage.getItem(LS_SETTINGS_KEY)!) as GlobalInvitationSettings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getLocalFamilies(): FamilyGroup[] {
  ensureLocalSeed();
  try {
    return JSON.parse(localStorage.getItem(LS_FAMILIES_KEY)!) as FamilyGroup[];
  } catch {
    return [];
  }
}

function getLocalInvitations(): InvitationRecord[] {
  ensureLocalSeed();
  try {
    return JSON.parse(localStorage.getItem(LS_INVITATIONS_KEY)!) as InvitationRecord[];
  } catch {
    return [];
  }
}

function getLocalTables(): EventTable[] {
  ensureLocalSeed();
  try {
    const raw = localStorage.getItem(LS_TABLES_KEY);
    return raw ? (JSON.parse(raw) as EventTable[]) : [];
  } catch {
    return [];
  }
}

function getLocalAlerts(): RsvpAlertRecord[] {
  try {
    const raw = localStorage.getItem(LS_ALERTS_KEY);
    return raw ? (JSON.parse(raw) as RsvpAlertRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalAlert(alert: RsvpAlertRecord) {
  const current = getLocalAlerts();
  const updated = [alert, ...current.filter((a) => a.id !== alert.id)].slice(
    0,
    150
  );
  localStorage.setItem(LS_ALERTS_KEY, JSON.stringify(updated));
  notifyLocalChange();
}

function notifyLocalChange() {
  window.dispatchEvent(new CustomEvent('cg-local-db-updated'));
}

// ==================== PUBLIC SERVICE API (FIRESTORE + LOCAL SYNC) ====================

/**
 * Checks whether the current date/time is still before the configured rsvpDeadline
 */
export function isModificationAllowed(deadlineIso: string): boolean {
  if (!deadlineIso) return true;
  const deadlineTime = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadlineTime)) return true;
  return Date.now() <= deadlineTime;
}

export interface FirestoreInitStatus {
  status: 'connected' | 'local-only' | 'permission-denied' | 'error';
  projectId?: string;
  errorMessage?: string;
}

/**
 * Ensures the settings/general document (containing dashboardPin & rsvpDeadline)
 * exists in Firestore as soon as the application or dashboard loads.
 */
export async function initializeFirestoreSettings(): Promise<FirestoreInitStatus> {
  const db = getDb();
  if (!db) {
    return { status: 'local-only' };
  }

  const projectId = db.app.options.projectId;
  try {
    const ref = doc(db, 'settings', 'general');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        stripUndefined({
          ...DEFAULT_SETTINGS,
          updatedAt: new Date().toISOString(),
        })
      );
    } else {
      const data = snap.data() as Partial<GlobalInvitationSettings>;
      if (!data.dashboardPin) {
        await setDoc(
          ref,
          stripUndefined({
            ...DEFAULT_SETTINGS,
            ...data,
            dashboardPin: DEFAULT_SETTINGS.dashboardPin,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      }
    }
    return { status: 'connected', projectId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || '';
    if (
      code.includes('permission-denied') ||
      msg.toLowerCase().includes('permission')
    ) {
      return {
        status: 'permission-denied',
        projectId,
        errorMessage: msg,
      };
    }
    return {
      status: 'error',
      projectId,
      errorMessage: msg,
    };
  }
}

/**
 * Fetch Global Settings (PIN & RSVP Deadline) from Firebase or Local
 */
export async function fetchGlobalSettings(): Promise<GlobalInvitationSettings> {
  const db = getDb();
  if (db) {
    try {
      const ref = doc(db, 'settings', 'general');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = sanitizeUtf8Data(
          snap.data() as Partial<GlobalInvitationSettings>
        );
        return {
          ...DEFAULT_SETTINGS,
          ...data,
          dashboardPin: data.dashboardPin || DEFAULT_SETTINGS.dashboardPin,
        };
      }
      // Initialize default settings in Firestore if not present yet
      const initialSettings: GlobalInvitationSettings = {
        ...DEFAULT_SETTINGS,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(ref, stripUndefined(initialSettings));
      return initialSettings;
    } catch (err) {
      console.warn(
        'No se pudo leer/crear settings/general en Firestore, usando respaldo local:',
        err
      );
      return getLocalSettings();
    }
  }
  return getLocalSettings();
}

/**
 * Verify PIN against Firebase settings/general.dashboardPin
 */
export async function verifyDashboardPin(enteredPin: string): Promise<boolean> {
  const settings = await fetchGlobalSettings();
  return settings.dashboardPin.trim() === enteredPin.trim();
}

/**
 * Update Global Settings (PIN, RSVP Deadline and/or Event Location) in Firebase
 */
export async function updateGlobalSettings(
  partial: Partial<GlobalInvitationSettings>
): Promise<GlobalInvitationSettings> {
  const current = await fetchGlobalSettings();
  const updated: GlobalInvitationSettings = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };

  const db = getDb();
  if (db) {
    await setDoc(doc(db, 'settings', 'general'), stripUndefined(updated));
  }
  localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(updated));
  notifyLocalChange();
  return updated;
}

/**
 * Subscribe in real time to Global Settings (used by PublicGalleryPage and admin views).
 */
export function subscribeToGlobalSettings(
  callback: (settings: GlobalInvitationSettings, loading: boolean) => void
): () => void {
  const db = getDb();

  if (db) {
    return onSnapshot(
      doc(db, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          callback(
            {
              ...DEFAULT_SETTINGS,
              ...sanitizeUtf8Data(
                snap.data() as Partial<GlobalInvitationSettings>
              ),
            },
            false
          );
        } else {
          callback(DEFAULT_SETTINGS, false);
        }
      },
      (err) => {
        console.warn(
          'No se pudo suscribir a settings/general en Firestore, usando respaldo local:',
          err
        );
        callback({ ...DEFAULT_SETTINGS, ...getLocalSettings() }, false);
      }
    );
  }

  const emitLocal = () => {
    callback({ ...DEFAULT_SETTINGS, ...getLocalSettings() }, false);
  };

  emitLocal();

  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === LS_SETTINGS_KEY) {
      emitLocal();
    }
  };

  window.addEventListener('cg-local-db-updated', emitLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('cg-local-db-updated', emitLocal);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Subscribe in real time to a single Invitation by its unique token,
 * PLUS all sibling invitations in the same familyGroupId (if any) and global settings.
 */
export function subscribeToInvitationByToken(
  token: string,
  callback: (data: {
    invitation: InvitationRecord | null;
    familyInvitations: InvitationRecord[];
    familyGroup: FamilyGroup | null;
    settings: GlobalInvitationSettings;
    loading: boolean;
  }) => void
): () => void {
  const cleanToken = token.trim();
  const db = getDb();

  if (db) {
    let unsubFamily: (() => void) | null = null;
    let currentSettings: GlobalInvitationSettings = DEFAULT_SETTINGS;
    let currentInv: InvitationRecord | null = null;
    let currentFamilyInvitations: InvitationRecord[] = [];
    let currentFamilyGroup: FamilyGroup | null = null;
    let invLoaded = false;

    const emit = () => {
      callback({
        invitation: currentInv,
        familyInvitations: currentFamilyInvitations,
        familyGroup: currentFamilyGroup,
        settings: currentSettings,
        loading: false,
      });
    };

    const unsubSettings = onSnapshot(doc(db, 'settings', 'general'), (snap) => {
      if (snap.exists()) {
        currentSettings = {
          ...DEFAULT_SETTINGS,
          ...sanitizeUtf8Data(snap.data() as Partial<GlobalInvitationSettings>),
        };
        if (invLoaded) {
          emit();
        }
      }
    });

    const q = query(
      collection(db, 'invitations'),
      where('token', '==', cleanToken)
    );

    const unsubInv = onSnapshot(q, async (querySnap) => {
      if (querySnap.empty) {
        if (unsubFamily) {
          unsubFamily();
          unsubFamily = null;
        }
        currentInv = null;
        currentFamilyInvitations = [];
        currentFamilyGroup = null;
        invLoaded = true;
        emit();
        return;
      }

      const inv = sanitizeUtf8Data(querySnap.docs[0].data() as InvitationRecord);
      currentInv = inv;

      if (unsubFamily) {
        unsubFamily();
        unsubFamily = null;
      }

      if (inv.familyGroupId) {
        let famGroup: FamilyGroup | null = null;
        try {
          const famSnap = await getDoc(doc(db, 'families', inv.familyGroupId));
          if (famSnap.exists()) {
            famGroup = sanitizeUtf8Data(famSnap.data() as FamilyGroup);
          }
        } catch {
          // ignore
        }

        const famQuery = query(
          collection(db, 'invitations'),
          where('familyGroupId', '==', inv.familyGroupId)
        );
        unsubFamily = onSnapshot(famQuery, (famQuerySnap) => {
          const siblings = famQuerySnap.docs.map((d) =>
            sanitizeUtf8Data(d.data() as InvitationRecord)
          );
          currentFamilyInvitations = siblings;
          currentFamilyGroup = famGroup;
          invLoaded = true;
          emit();
        });
      } else {
        currentFamilyInvitations = [inv];
        currentFamilyGroup = null;
        invLoaded = true;
        emit();
      }
    });

    return () => {
      unsubSettings();
      unsubInv();
      if (unsubFamily) unsubFamily();
    };
  }

  // Local Storage reactive subscription
  const emitLocal = () => {
    const settings = getLocalSettings();
    const allInvs = getLocalInvitations();
    const allFams = getLocalFamilies();
    const inv = allInvs.find((i) => i.token === cleanToken) ?? null;

    if (!inv) {
      callback({
        invitation: null,
        familyInvitations: [],
        familyGroup: null,
        settings,
        loading: false,
      });
      return;
    }

    const familyInvitations = inv.familyGroupId
      ? allInvs.filter((i) => i.familyGroupId === inv.familyGroupId)
      : [inv];
    const familyGroup = inv.familyGroupId
      ? allFams.find((f) => f.id === inv.familyGroupId) ?? null
      : null;

    callback({
      invitation: inv,
      familyInvitations,
      familyGroup,
      settings,
      loading: false,
    });
  };

  emitLocal();
  window.addEventListener('cg-local-db-updated', emitLocal);
  window.addEventListener('storage', emitLocal);
  return () => {
    window.removeEventListener('cg-local-db-updated', emitLocal);
    window.removeEventListener('storage', emitLocal);
  };
}

/**
 * Save Guest RSVP Confirmation (validating deadline & required +1/+2/+3 names)
 */
export async function submitGuestRsvp(
  invitationId: string,
  payload: {
    members: InvitationMember[];
    selectedPlusOnesCount: number;
    plusOneNames: string[];
    notes?: string;
  }
): Promise<void> {
  const settings = await fetchGlobalSettings();
  if (!isModificationAllowed(settings.rsvpDeadline)) {
    throw new Error(
      'La fecha límite para modificar confirmaciones ha concluido.'
    );
  }

  // Check if any member is attending
  const anyAttending = payload.members.some((m) => m.status === 'attending');
  const effectivePlusOnesCount = anyAttending
    ? payload.selectedPlusOnesCount
    : 0;
  const cleanedPlusOneNames = payload.plusOneNames
    .slice(0, effectivePlusOnesCount)
    .map((n) => n.trim());

  if (effectivePlusOnesCount > 0) {
    for (let i = 0; i < effectivePlusOnesCount; i++) {
      if (!cleanedPlusOneNames[i]) {
        throw new Error(
          `Por favor ingresa el nombre completo del acompañante #${i + 1}.`
        );
      }
    }
  }

  const now = new Date().toISOString();
  const db = getDb();

  let existingRecord: InvitationRecord | null = null;
  if (db) {
    const ref = doc(db, 'invitations', invitationId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('No se encontró la invitación.');
    }
    existingRecord = snap.data() as InvitationRecord;
  } else {
    const all = getLocalInvitations();
    const idx = all.findIndex((i) => i.id === invitationId);
    if (idx === -1) throw new Error('No se encontró la invitación.');
    existingRecord = all[idx];
  }

  // Generate real-time notification alert record for parents
  const attendingMembers = payload.members
    .filter((m) => m.status === 'attending')
    .map((m) => m.name);
  const declinedMembers = payload.members
    .filter((m) => m.status === 'declined')
    .map((m) => m.name);
  const ev = resolveEventDetails(settings);
  const scope: EventScope = existingRecord.eventScope || 'full';
  const scopeLabel =
    scope === 'party_only'
      ? `Cumpleaños (${ev.partyTime})`
      : `Sacramento del Bautismo (${ev.massTime}) • Almuerzo (${ev.lunchTime}) • Cumpleaños (${ev.partyTime})`;

  const summaryParts: string[] = [];
  if (attendingMembers.length > 0) {
    summaryParts.push(
      `${attendingMembers.length} asiste(n) [${attendingMembers.join(', ')}]`
    );
  }
  if (declinedMembers.length > 0) {
    summaryParts.push(
      `${declinedMembers.length} no asiste(n) [${declinedMembers.join(', ')}]`
    );
  }
  if (cleanedPlusOneNames.length > 0) {
    summaryParts.push(
      `+${cleanedPlusOneNames.length} extra (${cleanedPlusOneNames.join(', ')})`
    );
  }

  const alertRecord: RsvpAlertRecord = {
    id: `alert-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    invitationId,
    displayTitle: existingRecord.displayTitle,
    summary: `${existingRecord.displayTitle} confirmó: ${
      summaryParts.join(' • ') || 'Sin cambios'
    } (${scopeLabel})`,
    details: {
      attending: attendingMembers,
      declined: declinedMembers,
      plusOnes: cleanedPlusOneNames,
      notes: payload.notes ?? existingRecord.notes ?? '',
    },
    eventScope: scope,
    timestamp: now,
    read: false,
  };

  saveLocalAlert(alertRecord);

  // Store alert directly inside updatedRecord so it is backed up in invitations
  // (which already has guaranteed read/write permissions in Firestore)
  const updatedRecord: InvitationRecord = {
    ...existingRecord,
    members: payload.members,
    selectedPlusOnesCount: Math.min(
      existingRecord.maxPlusOnes,
      effectivePlusOnesCount
    ),
    plusOneNames: cleanedPlusOneNames,
    notes: payload.notes ?? existingRecord.notes ?? '',
    lastAlert: alertRecord,
    respondedAt: now,
  };

  if (db) {
    const ref = doc(db, 'invitations', invitationId);
    await setDoc(ref, stripUndefined(updatedRecord));

    // Also attempt saving to the dedicated alerts collection (non-blocking)
    void setDoc(
      doc(db, 'alerts', alertRecord.id),
      stripUndefined(alertRecord)
    ).catch((err) => {
      // If Firestore rules in Firebase console haven't been updated yet,
      // the alert is already safely stored in invitations and won't be lost.
      console.info(
        'Aviso: Para habilitar la colección /alerts, agrega match /alerts/{alertId} en las reglas de Firestore Console:',
        (err as Error)?.message || err
      );
    });
  } else {
    const all = getLocalInvitations();
    const idx = all.findIndex((i) => i.id === invitationId);
    if (idx >= 0) {
      all[idx] = updatedRecord;
      localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
      notifyLocalChange();
    }
  }
}

// ==================== DASHBOARD CRUD OPERATIONS ====================

export function subscribeToDashboardData(
  callback: (data: {
    settings: GlobalInvitationSettings;
    families: FamilyGroup[];
    invitations: InvitationRecord[];
    tables: EventTable[];
  }) => void
): () => void {
  const db = getDb();
  if (db) {
    let settings = DEFAULT_SETTINGS;
    let families: FamilyGroup[] = [];
    let invitations: InvitationRecord[] = [];
    let tables: EventTable[] = [];

    const emit = () => callback({ settings, families, invitations, tables });

    const settingsRef = doc(db, 'settings', 'general');
    const unsubSettings = onSnapshot(settingsRef, (snap) => {
      if (snap.exists()) {
        settings = {
          ...DEFAULT_SETTINGS,
          ...sanitizeUtf8Data(snap.data() as Partial<GlobalInvitationSettings>),
        };
        emit();
      } else {
        const initial: GlobalInvitationSettings = {
          ...DEFAULT_SETTINGS,
          updatedAt: new Date().toISOString(),
        };
        setDoc(settingsRef, stripUndefined(initial)).catch(() => {
          // ignore if rules block write
        });
        settings = initial;
        emit();
      }
    });

    const unsubFamilies = onSnapshot(collection(db, 'families'), (snap) => {
      families = snap.docs.map((d) => sanitizeUtf8Data(d.data() as FamilyGroup));
      emit();
    });

    const unsubInvs = onSnapshot(collection(db, 'invitations'), (snap) => {
      invitations = snap.docs.map((d) =>
        sanitizeUtf8Data(d.data() as InvitationRecord)
      );
      emit();
    });

    const unsubTables = onSnapshot(collection(db, 'tables'), (snap) => {
      tables = snap.docs.map((d) => sanitizeUtf8Data(d.data() as EventTable));
      emit();
    });

    return () => {
      unsubSettings();
      unsubFamilies();
      unsubInvs();
      unsubTables();
    };
  }

  const emitLocal = () => {
    callback({
      settings: getLocalSettings(),
      families: getLocalFamilies(),
      invitations: getLocalInvitations(),
      tables: getLocalTables(),
    });
  };
  emitLocal();
  window.addEventListener('cg-local-db-updated', emitLocal);
  window.addEventListener('storage', emitLocal);
  return () => {
    window.removeEventListener('cg-local-db-updated', emitLocal);
    window.removeEventListener('storage', emitLocal);
  };
}

export async function upsertFamilyGroup(family: FamilyGroup): Promise<void> {
  const cleanFamily = stripUndefined(family);
  const db = getDb();
  if (db) {
    await setDoc(doc(db, 'families', cleanFamily.id), cleanFamily);
  }
  const all = getLocalFamilies();
  const idx = all.findIndex((f) => f.id === cleanFamily.id);
  if (idx >= 0) all[idx] = cleanFamily;
  else all.push(cleanFamily);
  localStorage.setItem(LS_FAMILIES_KEY, JSON.stringify(all));
  notifyLocalChange();
}

export async function deleteFamilyGroup(familyId: string): Promise<void> {
  const db = getDb();
  if (db) {
    await deleteDoc(doc(db, 'families', familyId));
  }
  const all = getLocalFamilies().filter((f) => f.id !== familyId);
  localStorage.setItem(LS_FAMILIES_KEY, JSON.stringify(all));
  notifyLocalChange();
}

export async function upsertTable(table: EventTable): Promise<void> {
  const cleanTable = stripUndefined(table);
  const db = getDb();
  if (db) {
    await setDoc(doc(db, 'tables', cleanTable.id), cleanTable);
  }
  const all = getLocalTables();
  const idx = all.findIndex((t) => t.id === cleanTable.id);
  if (idx >= 0) all[idx] = cleanTable;
  else all.push(cleanTable);
  localStorage.setItem(LS_TABLES_KEY, JSON.stringify(all));
  notifyLocalChange();
}

export async function deleteTable(tableId: string): Promise<void> {
  const db = getDb();
  if (db) {
    await deleteDoc(doc(db, 'tables', tableId));
  }
  const all = getLocalTables().filter((t) => t.id !== tableId);
  localStorage.setItem(LS_TABLES_KEY, JSON.stringify(all));

  // Desasignar tableId de las invitaciones vinculadas a esta mesa
  const allInvs = getLocalInvitations();
  let modified = false;
  for (const inv of allInvs) {
    if (inv.tableId === tableId) {
      inv.tableId = null;
      modified = true;
      if (db) {
        await setDoc(doc(db, 'invitations', inv.id), inv);
      }
    }
  }
  if (modified) {
    localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(allInvs));
  }
  notifyLocalChange();
}

export async function assignInvitationToTable(
  invitationId: string,
  tableId: string | null
): Promise<void> {
  const db = getDb();
  if (db) {
    const ref = doc(db, 'invitations', invitationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await setDoc(ref, { tableId: tableId || null }, { merge: true });
    }
  }
  const all = getLocalInvitations();
  const idx = all.findIndex((i) => i.id === invitationId);
  if (idx >= 0) {
    all[idx].tableId = tableId || null;
    localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
  }
  notifyLocalChange();
}

export async function updateInvitationPhone(
  invitationId: string,
  phone: string
): Promise<void> {
  const cleanPhone = phone.trim();
  const db = getDb();
  if (db) {
    const ref = doc(db, 'invitations', invitationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await setDoc(ref, { phone: cleanPhone }, { merge: true });
    }
  }
  const all = getLocalInvitations();
  const idx = all.findIndex((i) => i.id === invitationId);
  if (idx >= 0) {
    all[idx].phone = cleanPhone;
    localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
  }
  notifyLocalChange();
}

/**
 * Updates individual phone number for a specific person in an invitation
 * (either a titular member by memberId, or a companion by plusOneIndex)
 */
export async function updatePersonPhone(
  invitationId: string,
  personIdentifier: { memberId?: string; plusOneIndex?: number },
  phone: string
): Promise<void> {
  const cleanPhone = phone.trim();
  const db = getDb();
  const all = getLocalInvitations();
  const idx = all.findIndex((i) => i.id === invitationId);
  if (idx < 0) return;

  const inv: InvitationRecord = { ...all[idx] };

  if (personIdentifier.memberId) {
    inv.members = inv.members.map((m) =>
      m.id === personIdentifier.memberId ? { ...m, phone: cleanPhone } : m
    );
  } else if (typeof personIdentifier.plusOneIndex === 'number') {
    const companionPhones = [...(inv.companionPhones || [])];
    companionPhones[personIdentifier.plusOneIndex] = cleanPhone;
    inv.companionPhones = companionPhones;
  }

  // Si la invitación no tiene teléfono general de contacto, asignamos este
  if (!inv.phone && cleanPhone) {
    inv.phone = cleanPhone;
  }

  all[idx] = inv;
  localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
  notifyLocalChange();

  if (db) {
    const ref = doc(db, 'invitations', invitationId);
    await setDoc(ref, stripUndefined(inv), { merge: true });
  }
}

export interface TableOccupancyStats {
  assignedInvitations: InvitationRecord[];
  confirmedCount: number;
  expectedCount: number;
  availableSeats: number;
  isOverCapacity: boolean;
  memberNames: { name: string; status: AttendanceStatus; invitationTitle: string }[];
}

export function calculateTableOccupancy(
  tableId: string,
  tableCapacity: number,
  invitations: InvitationRecord[]
): TableOccupancyStats {
  const assigned = invitations.filter((inv) => inv.tableId === tableId);
  let confirmedCount = 0;
  let expectedCount = 0;
  const memberNames: { name: string; status: AttendanceStatus; invitationTitle: string }[] = [];

  for (const inv of assigned) {
    let hasAttending = false;
    for (const m of inv.members) {
      if (m.status === 'attending') {
        confirmedCount++;
        expectedCount++;
        hasAttending = true;
        memberNames.push({
          name: m.name,
          status: 'attending',
          invitationTitle: inv.displayTitle,
        });
      } else if (m.status === 'pending') {
        expectedCount++;
        memberNames.push({
          name: m.name,
          status: 'pending',
          invitationTitle: inv.displayTitle,
        });
      } else {
        memberNames.push({
          name: m.name,
          status: 'declined',
          invitationTitle: inv.displayTitle,
        });
      }
    }

    if (hasAttending && inv.selectedPlusOnesCount > 0) {
      confirmedCount += inv.selectedPlusOnesCount;
      expectedCount += inv.selectedPlusOnesCount;
      for (const pName of inv.plusOneNames) {
        memberNames.push({
          name: `${pName} (+1)`,
          status: 'attending',
          invitationTitle: inv.displayTitle,
        });
      }
    }
  }

  const occupiedForCapacity = confirmedCount > 0 ? confirmedCount : expectedCount;
  const availableSeats = Math.max(0, tableCapacity - occupiedForCapacity);
  const isOverCapacity = occupiedForCapacity > tableCapacity;

  return {
    assignedInvitations: assigned,
    confirmedCount,
    expectedCount,
    availableSeats,
    isOverCapacity,
    memberNames,
  };
}

export async function upsertInvitationRecord(
  record: InvitationRecord
): Promise<void> {
  const cleanRecord = stripUndefined(record);
  const db = getDb();
  if (db) {
    await setDoc(doc(db, 'invitations', cleanRecord.id), cleanRecord);
  }
  const all = getLocalInvitations();
  const idx = all.findIndex((i) => i.id === cleanRecord.id);
  if (idx >= 0) all[idx] = cleanRecord;
  else all.push(cleanRecord);
  localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
  notifyLocalChange();
}

export async function deleteInvitationRecord(id: string): Promise<void> {
  const db = getDb();
  if (db) {
    await deleteDoc(doc(db, 'invitations', id));
  }
  const all = getLocalInvitations().filter((i) => i.id !== id);
  localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(all));
  notifyLocalChange();
}

export interface CsvImportItem {
  displayTitle: string;
  audienceType: InvitationAudience;
  eventScope: EventScope;
  members: { name: string; role: MemberRole; phone?: string }[];
  maxPlusOnes: 0 | 1 | 2 | 3;
  phone: string;
  familyName: string;
  tableName: string;
  token: string;
}

/**
 * Batch-imports validated guest invitations from a parsed CSV list,
 * automatically resolving or creating referenced FamilyGroups and EventTables.
 */
export async function bulkImportInvitationsFromCsv(
  items: CsvImportItem[]
): Promise<{
  importedInvitations: number;
  createdFamilies: number;
  createdTables: number;
}> {
  if (items.length === 0) {
    return { importedInvitations: 0, createdFamilies: 0, createdTables: 0 };
  }

  const db = getDb();
  const baseTs = Date.now();
  const nowIso = new Date().toISOString();

  let currentFamilies: FamilyGroup[] = getLocalFamilies();
  let currentTables: EventTable[] = getLocalTables();
  let currentInvitations: InvitationRecord[] = getLocalInvitations();

  if (db) {
    const [famSnap, tblSnap, invSnap] = await Promise.all([
      getDocs(collection(db, 'families')),
      getDocs(collection(db, 'tables')),
      getDocs(collection(db, 'invitations')),
    ]);
    currentFamilies = famSnap.docs.map((d) => d.data() as FamilyGroup);
    currentTables = tblSnap.docs.map((d) => d.data() as EventTable);
    currentInvitations = invSnap.docs.map((d) => d.data() as InvitationRecord);
  }

  const familyByName = new Map<string, FamilyGroup>();
  currentFamilies.forEach((f) => {
    familyByName.set(f.name.trim().toLowerCase(), f);
  });

  const tableByName = new Map<string, EventTable>();
  currentTables.forEach((t) => {
    tableByName.set(t.name.trim().toLowerCase(), t);
  });

  const newFamilies: FamilyGroup[] = [];
  const newTables: EventTable[] = [];
  const newInvitations: InvitationRecord[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];

    let familyGroupId: string | null = null;
    const cleanFamilyName = item.familyName.trim();
    if (cleanFamilyName) {
      const famKey = cleanFamilyName.toLowerCase();
      let fam = familyByName.get(famKey);
      if (!fam) {
        fam = {
          id: `fam-${baseTs}-${idx}`,
          name: cleanFamilyName,
          createdAt: nowIso,
        };
        familyByName.set(famKey, fam);
        newFamilies.push(fam);
      }
      familyGroupId = fam.id;
    }

    let tableId: string | null = null;
    const cleanTableName = item.tableName.trim();
    if (cleanTableName) {
      const tblKey = cleanTableName.toLowerCase();
      let tbl = tableByName.get(tblKey);
      if (!tbl) {
        tbl = {
          id: `tbl-${baseTs}-${idx}`,
          name: cleanTableName,
          capacity: 8,
          notes: 'Creada al importar CSV',
          createdAt: nowIso,
        };
        tableByName.set(tblKey, tbl);
        newTables.push(tbl);
      }
      tableId = tbl.id;
    }

    const members: InvitationMember[] = item.members.map((m, mIdx) => ({
      id: `m-${baseTs}-${idx}-${mIdx}`,
      name: m.name.trim(),
      status: 'pending',
      role: m.role,
      ...(m.phone?.trim() ? { phone: m.phone.trim() } : {}),
    }));

    const inv: InvitationRecord = {
      id: `inv-${baseTs}-${idx}`,
      token: item.token.trim() || generateInvitationToken(item.displayTitle),
      displayTitle: item.displayTitle.trim(),
      familyGroupId,
      members,
      maxPlusOnes: item.maxPlusOnes,
      selectedPlusOnesCount: 0,
      plusOneNames: [],
      companionPhones: [],
      notes: '',
      phone: item.phone.trim() || members[0]?.phone || '',
      tableId,
      eventScope: item.eventScope,
      audienceType: item.audienceType,
      respondedAt: null,
      createdAt: nowIso,
    };

    newInvitations.push(inv);
  }

  if (db) {
    for (const fam of newFamilies) {
      await setDoc(doc(db, 'families', fam.id), stripUndefined(fam));
    }
    for (const tbl of newTables) {
      await setDoc(doc(db, 'tables', tbl.id), stripUndefined(tbl));
    }
    for (const inv of newInvitations) {
      await setDoc(doc(db, 'invitations', inv.id), stripUndefined(inv));
    }
  }

  localStorage.setItem(
    LS_FAMILIES_KEY,
    JSON.stringify([...currentFamilies, ...newFamilies])
  );
  localStorage.setItem(
    LS_TABLES_KEY,
    JSON.stringify([...currentTables, ...newTables])
  );
  localStorage.setItem(
    LS_INVITATIONS_KEY,
    JSON.stringify([...currentInvitations, ...newInvitations])
  );
  notifyLocalChange();

  return {
    importedInvitations: newInvitations.length,
    createdFamilies: newFamilies.length,
    createdTables: newTables.length,
  };
}

/**
 * Empties guest-related records (invitations, family groups, alerts, and optionally tables)
 * across Firestore and localStorage without touching global settings/PIN.
 */
export async function clearGuestDatabase(options?: {
  includeTables?: boolean;
}): Promise<{
  invitations: number;
  families: number;
  alerts: number;
  tables: number;
}> {
  const counts = { invitations: 0, families: 0, alerts: 0, tables: 0 };
  const db = getDb();

  if (db) {
    const invSnap = await getDocs(collection(db, 'invitations'));
    for (const d of invSnap.docs) {
      await deleteDoc(doc(db, 'invitations', d.id));
      counts.invitations++;
    }

    const famSnap = await getDocs(collection(db, 'families'));
    for (const d of famSnap.docs) {
      await deleteDoc(doc(db, 'families', d.id));
      counts.families++;
    }

    try {
      const alertSnap = await getDocs(collection(db, 'alerts'));
      for (const d of alertSnap.docs) {
        await deleteDoc(doc(db, 'alerts', d.id));
        counts.alerts++;
      }
    } catch {
      // Ignore if /alerts rules are not published yet
    }

    if (options?.includeTables) {
      const tblSnap = await getDocs(collection(db, 'tables'));
      for (const d of tblSnap.docs) {
        await deleteDoc(doc(db, 'tables', d.id));
        counts.tables++;
      }
    }
  }

  localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify([]));
  localStorage.setItem(LS_FAMILIES_KEY, JSON.stringify([]));
  localStorage.setItem(LS_ALERTS_KEY, JSON.stringify([]));
  if (options?.includeTables) {
    localStorage.setItem(LS_TABLES_KEY, JSON.stringify([]));
  }
  notifyLocalChange();

  return counts;
}

/**
 * Performs a safe one-time migration reset of the guest database when upgrading
 * to CURRENT_GUEST_DB_RESET_VERSION, ensuring settings/PIN remain intact.
 */
export async function runOneTimeGuestDbResetIfNeeded(): Promise<boolean> {
  const db = getDb();

  if (db) {
    try {
      const settingsRef = doc(db, 'settings', 'general');
      const snap = await getDoc(settingsRef);
      if (snap.exists()) {
        const data = snap.data() as Partial<GlobalInvitationSettings>;
        if (data.guestDbResetVersion !== CURRENT_GUEST_DB_RESET_VERSION) {
          await clearGuestDatabase({ includeTables: false });
          await setDoc(
            settingsRef,
            {
              guestDbResetVersion: CURRENT_GUEST_DB_RESET_VERSION,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
          localStorage.setItem(
            LS_GUEST_DB_RESET_VERSION_KEY,
            CURRENT_GUEST_DB_RESET_VERSION
          );
          return true;
        }
        return false;
      }

      const initial: GlobalInvitationSettings = {
        ...DEFAULT_SETTINGS,
        guestDbResetVersion: CURRENT_GUEST_DB_RESET_VERSION,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(settingsRef, stripUndefined(initial));
      localStorage.setItem(
        LS_GUEST_DB_RESET_VERSION_KEY,
        CURRENT_GUEST_DB_RESET_VERSION
      );
      return false;
    } catch (err) {
      console.warn(
        'No se pudo verificar la versión de limpieza única en Firestore:',
        err
      );
      return false;
    }
  }

  const localVersion = localStorage.getItem(LS_GUEST_DB_RESET_VERSION_KEY);
  if (localVersion !== CURRENT_GUEST_DB_RESET_VERSION) {
    await clearGuestDatabase({ includeTables: false });
    localStorage.setItem(
      LS_GUEST_DB_RESET_VERSION_KEY,
      CURRENT_GUEST_DB_RESET_VERSION
    );
    return true;
  }
  return false;
}

/**
 * Scans invitations, families, tables, and settings across Firestore and localStorage,
 * repairs any mojibake / non-NFC UTF-8 strings, and counts any records containing
 * irreversible Unicode replacement characters (`\uFFFD`).
 */
export async function repairDatabaseUtf8Encoding(): Promise<{
  repairedInvitations: number;
  repairedFamilies: number;
  repairedTables: number;
  corruptedWithReplacementChar: number;
}> {
  const result = {
    repairedInvitations: 0,
    repairedFamilies: 0,
    repairedTables: 0,
    corruptedWithReplacementChar: 0,
  };

  const hasReplacementChar = (obj: unknown): boolean =>
    JSON.stringify(obj).includes('\uFFFD');

  const db = getDb();
  if (db) {
    const [invSnap, famSnap, tblSnap, setSnap] = await Promise.all([
      getDocs(collection(db, 'invitations')),
      getDocs(collection(db, 'families')),
      getDocs(collection(db, 'tables')),
      getDoc(doc(db, 'settings', 'general')),
    ]);

    for (const d of invSnap.docs) {
      const raw = d.data() as InvitationRecord;
      const clean = stripUndefined(raw);
      if (hasReplacementChar(clean)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(raw) !== JSON.stringify(clean)) {
        await setDoc(doc(db, 'invitations', d.id), clean);
        result.repairedInvitations++;
      }
    }

    for (const d of famSnap.docs) {
      const raw = d.data() as FamilyGroup;
      const clean = stripUndefined(raw);
      if (hasReplacementChar(clean)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(raw) !== JSON.stringify(clean)) {
        await setDoc(doc(db, 'families', d.id), clean);
        result.repairedFamilies++;
      }
    }

    for (const d of tblSnap.docs) {
      const raw = d.data() as EventTable;
      const clean = stripUndefined(raw);
      if (hasReplacementChar(clean)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(raw) !== JSON.stringify(clean)) {
        await setDoc(doc(db, 'tables', d.id), clean);
        result.repairedTables++;
      }
    }

    if (setSnap.exists()) {
      const raw = setSnap.data() as GlobalInvitationSettings;
      const clean = stripUndefined(raw);
      if (JSON.stringify(raw) !== JSON.stringify(clean)) {
        await setDoc(doc(db, 'settings', 'general'), clean);
      }
    }
  } else {
    const localInvs = getLocalInvitations();
    const cleanInvs = localInvs.map((inv) => {
      const c = stripUndefined(inv);
      if (hasReplacementChar(c)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(inv) !== JSON.stringify(c)) {
        result.repairedInvitations++;
      }
      return c;
    });
    localStorage.setItem(LS_INVITATIONS_KEY, JSON.stringify(cleanInvs));

    const localFams = getLocalFamilies();
    const cleanFams = localFams.map((fam) => {
      const c = stripUndefined(fam);
      if (hasReplacementChar(c)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(fam) !== JSON.stringify(c)) {
        result.repairedFamilies++;
      }
      return c;
    });
    localStorage.setItem(LS_FAMILIES_KEY, JSON.stringify(cleanFams));

    const localTbls = getLocalTables();
    const cleanTbls = localTbls.map((tbl) => {
      const c = stripUndefined(tbl);
      if (hasReplacementChar(c)) result.corruptedWithReplacementChar++;
      if (JSON.stringify(tbl) !== JSON.stringify(c)) {
        result.repairedTables++;
      }
      return c;
    });
    localStorage.setItem(LS_TABLES_KEY, JSON.stringify(cleanTbls));

    const localSettings = getLocalSettings();
    localStorage.setItem(
      LS_SETTINGS_KEY,
      JSON.stringify(stripUndefined(localSettings))
    );
    notifyLocalChange();
  }

  return result;
}

// ==================== ALERTS & DEVICE NOTIFICATIONS ====================

/**
 * Gets or creates a unique persistent ID for this admin device / browser instance
 */
export function getLocalDeviceId(): string {
  let id = localStorage.getItem(LS_DEVICE_ID_KEY);
  if (!id) {
    id = `dev-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    localStorage.setItem(LS_DEVICE_ID_KEY, id);
  }
  return id;
}

/**
 * Registers an authorized admin device (Dad / Mom phone) in Global Settings
 */
export async function registerAdminDevice(device: AdminDevice): Promise<void> {
  const current = await fetchGlobalSettings();
  const existingDevices = current.adminDevices || [];
  const idx = existingDevices.findIndex((d) => d.id === device.id);
  const updatedDevices = [...existingDevices];
  if (idx >= 0) {
    updatedDevices[idx] = { ...existingDevices[idx], ...device };
  } else {
    updatedDevices.push(device);
  }
  await updateGlobalSettings({ adminDevices: updatedDevices });
}

/**
 * Removes an authorized admin device
 */
export async function unregisterAdminDevice(deviceId: string): Promise<void> {
  const current = await fetchGlobalSettings();
  const existingDevices = current.adminDevices || [];
  const updatedDevices = existingDevices.filter((d) => d.id !== deviceId);
  await updateGlobalSettings({ adminDevices: updatedDevices });
}

/**
 * Subscribes in real-time to RSVP alerts generated by guests
 */
export function subscribeToAlerts(
  callback: (alerts: RsvpAlertRecord[]) => void
): () => void {
  const emitLocal = () => {
    const alerts = getLocalAlerts();
    alerts.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    callback(alerts);
  };

  const db = getDb();
  if (db) {
    const unsub = onSnapshot(
      collection(db, 'alerts'),
      (snap) => {
        const remoteAlerts = snap.docs.map((d) => d.data() as RsvpAlertRecord);
        remoteAlerts.sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        callback(remoteAlerts);
      },
      (err) => {
        console.info(
          'Aviso: Colección /alerts en Firestore protegida por reglas. Se usará el respaldo en invitaciones y local:',
          err.message
        );
        emitLocal();
      }
    );
    return unsub;
  }

  emitLocal();
  window.addEventListener('cg-local-db-updated', emitLocal);
  window.addEventListener('storage', emitLocal);
  return () => {
    window.removeEventListener('cg-local-db-updated', emitLocal);
    window.removeEventListener('storage', emitLocal);
  };
}

/**
 * Marks a specific alert as read
 */
export async function markAlertAsRead(alertId: string): Promise<void> {
  const db = getDb();
  if (db) {
    try {
      const ref = doc(db, 'alerts', alertId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await setDoc(ref, { ...snap.data(), read: true });
      }
    } catch {
      // Non-blocking fallback
    }
  }

  const alerts = getLocalAlerts();
  const idx = alerts.findIndex((a) => a.id === alertId);
  if (idx >= 0) {
    alerts[idx].read = true;
    localStorage.setItem(LS_ALERTS_KEY, JSON.stringify(alerts));
    notifyLocalChange();
  }
}

/**
 * Marks all alerts as read
 */
export async function markAllAlertsAsRead(): Promise<void> {
  const alerts = getLocalAlerts();
  const updated = alerts.map((a) => ({ ...a, read: true }));
  localStorage.setItem(LS_ALERTS_KEY, JSON.stringify(updated));

  const db = getDb();
  if (db) {
    try {
      const snap = await getDocs(collection(db, 'alerts'));
      for (const d of snap.docs) {
        if (!d.data().read) {
          await setDoc(doc(db, 'alerts', d.id), { ...d.data(), read: true });
        }
      }
    } catch {
      // Non-blocking fallback
    }
  }
  notifyLocalChange();
}

/**
 * Deletes a specific alert
 */
export async function deleteAlertRecord(alertId: string): Promise<void> {
  const db = getDb();
  if (db) {
    try {
      await deleteDoc(doc(db, 'alerts', alertId));
    } catch {
      // Non-blocking fallback
    }
  }
  const alerts = getLocalAlerts().filter((a) => a.id !== alertId);
  localStorage.setItem(LS_ALERTS_KEY, JSON.stringify(alerts));
  notifyLocalChange();
}
