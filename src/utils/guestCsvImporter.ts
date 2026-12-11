import {
  EventScope,
  EventTable,
  FamilyGroup,
  InvitationAudience,
  InvitationRecord,
  MemberRole,
  buildInvitationGreetingMessage,
  generateInvitationToken,
  normalizeUtf8Text,
} from '../services/invitationService';

export type CsvEncodingLabel =
  | 'UTF-8'
  | 'Windows-1252 (Excel)'
  | 'UTF-8 (tildes reparadas)';

/**
 * Decodes an uploaded CSV byte buffer cleanly:
 * 1. Strips UTF-8 BOM if present
 * 2. Tries strict UTF-8 decoding
 * 3. Falls back to Windows-1252 (standard Spanish Excel ANSI CSV)
 * 4. Repairs mojibake and normalizes to Unicode NFC
 */
export function decodeCsvArrayBuffer(buffer: ArrayBuffer): {
  text: string;
  detectedEncoding: CsvEncodingLabel;
} {
  let bytes = new Uint8Array(buffer);
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    bytes = bytes.slice(3);
  }

  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const repaired = normalizeUtf8Text(strictUtf8);
    if (repaired !== strictUtf8.normalize('NFC')) {
      return {
        text: repaired,
        detectedEncoding: 'UTF-8 (tildes reparadas)',
      };
    }
    return {
      text: repaired,
      detectedEncoding: 'UTF-8',
    };
  } catch {
    const win1252 = new TextDecoder('windows-1252').decode(bytes);
    return {
      text: win1252.normalize('NFC'),
      detectedEncoding: 'Windows-1252 (Excel)',
    };
  }
}

export interface ParsedCsvGuestRow {
  rowNumber: number;
  displayTitle: string;
  audienceType: InvitationAudience;
  eventScope: EventScope;
  members: { name: string; role: MemberRole; phone?: string }[];
  maxPlusOnes: 0 | 1 | 2 | 3;
  phone: string;
  familyName: string;
  tableName: string;
  token: string;
  greetingPreview: string;
  errors: string[];
  warnings: string[];
}

export interface CsvParseSummary {
  rows: ParsedCsvGuestRow[];
  validRows: ParsedCsvGuestRow[];
  invalidRows: ParsedCsvGuestRow[];
  newFamilies: string[];
  newTables: string[];
  totalPeopleCount: number;
  detectedDelimiter: ',' | ';' | '\t';
  detectedEncoding?: string;
  fileError?: string;
}

export const GUEST_CSV_HEADERS = [
  'titulo_invitacion',
  'categoria',
  'evento',
  'ninos',
  'adultos',
  'acompanantes_extra',
  'telefono',
  'familia',
  'mesa',
  'token',
] as const;

const TEMPLATE_EXAMPLE_ROWS: string[][] = [
  [
    'Sofía López',
    'ninos_y_adulto',
    'solo_cumple',
    'Sofía López',
    '',
    '1',
    '+502 5555 1001',
    '',
    'Mesa 1 - Niños',
    '',
  ],
  [
    'Mateo y Lucas Pérez',
    'ninos_y_adulto',
    'almuerzo_y_cumple',
    'Mateo Pérez | Lucas Pérez',
    'Laura de Pérez',
    '0',
    '+502 5555 2002',
    'Familia Pérez',
    'Mesa 2 - Familia',
    '',
  ],
  [
    'Esposos Pérez',
    'solo_adultos',
    'almuerzo_y_cumple',
    '',
    'Juan Pérez | María Pérez',
    '0',
    '+502 5555 3003 | +502 5555 3004',
    'Familia Pérez',
    'Mesa 2 - Familia',
    'esposos-perez',
  ],
  [
    'Carlos Méndez',
    'solo_adultos',
    'solo_cumple',
    '',
    'Carlos Méndez',
    '1',
    '+502 5555 4004',
    '',
    'Mesa 3 - Amigos',
    '',
  ],
  [
    'Ana Morales',
    'solo_adultos',
    'almuerzo_y_cumple',
    '',
    'Ana Morales',
    '0',
    '+502 5555 5005',
    '',
    'Mesa 3 - Amigos',
    '',
  ],
];

function csvQuote(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Generates a UTF-8 BOM CSV template containing the canonical headers and 5 example rows
 * illustrating every guest category, event scope, multi-member separator, and optional field.
 */
export function buildGuestCsvTemplate(): string {
  const headerLine = GUEST_CSV_HEADERS.join(',');
  const dataLines = TEMPLATE_EXAMPLE_ROWS.map((row) =>
    row.map(csvQuote).join(',')
  );
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n') + '\r\n';
}

function detectDelimiter(headerSample: string): ',' | ';' | '\t' {
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;

  for (let i = 0; i < headerSample.length; i++) {
    const ch = headerSample[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas++;
      else if (ch === ';') semis++;
      else if (ch === '\t') tabs++;
    }
  }

  if (semis > commas && semis >= tabs) return ';';
  if (tabs > commas && tabs > semis) return '\t';
  return ',';
}

interface RawCsvLine {
  rowNumber: number;
  cells: string[];
}

/**
 * Parses RFC-4180 CSV text, strips BOM, auto-detects delimiter (`,`, `;`, `\t`),
 * handles quoted fields with `""` escapes, and skips blank or `#`-commented lines.
 */
export function parseCsvText(rawText: string): {
  lines: RawCsvLine[];
  detectedDelimiter: ',' | ';' | '\t';
} {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const firstNonEmptyLine =
    cleanText.split(/\r?\n/).find((l) => l.trim().length > 0 && !l.trim().startsWith('#')) || '';
  const delimiter = detectDelimiter(firstNonEmptyLine);

  const lines: RawCsvLine[] = [];
  let currentCells: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let currentLineNum = 1;
  let rowStartLineNum = 1;

  const pushRow = () => {
    currentCells.push(currentField);
    const hasAnyContent = currentCells.some((c) => c.trim().length > 0);
    const firstTrimmed = (currentCells[0] || '').trim();
    if (hasAnyContent && !firstTrimmed.startsWith('#')) {
      lines.push({ rowNumber: rowStartLineNum, cells: currentCells });
    }
    currentCells = [];
    currentField = '';
  };

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') currentLineNum++;
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentCells.length === 0 && currentField.length === 0) {
        rowStartLineNum = currentLineNum;
      }
      inQuotes = true;
    } else if (ch === delimiter) {
      if (currentCells.length === 0 && currentField.length === 0) {
        rowStartLineNum = currentLineNum;
      }
      currentCells.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (cleanText[i + 1] === '\n') {
        i++;
      }
      pushRow();
      currentLineNum++;
      rowStartLineNum = currentLineNum;
    } else if (ch === '\n') {
      pushRow();
      currentLineNum++;
      rowStartLineNum = currentLineNum;
    } else {
      if (currentCells.length === 0 && currentField.length === 0) {
        rowStartLineNum = currentLineNum;
      }
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentCells.length > 0) {
    pushRow();
  }

  return { lines, detectedDelimiter: delimiter };
}

type CanonicalColumn = (typeof GUEST_CSV_HEADERS)[number];

const HEADER_ALIASES: Record<string, CanonicalColumn> = {
  titulo_invitacion: 'titulo_invitacion',
  titulo: 'titulo_invitacion',
  invitacion: 'titulo_invitacion',
  nombre_invitacion: 'titulo_invitacion',
  categoria: 'categoria',
  publico: 'categoria',
  tipo_publico: 'categoria',
  tipo_invitados: 'categoria',
  evento: 'evento',
  tipo_evento: 'evento',
  horario: 'evento',
  ninos: 'ninos',
  nino: 'ninos',
  menores: 'ninos',
  adultos: 'adultos',
  adulto: 'adultos',
  titulares: 'adultos',
  acompanantes_extra: 'acompanantes_extra',
  acompanantes: 'acompanantes_extra',
  plus_ones: 'acompanantes_extra',
  extras: 'acompanantes_extra',
  telefono: 'telefono',
  telefonos: 'telefono',
  whatsapp: 'telefono',
  familia: 'familia',
  grupo_familiar: 'familia',
  mesa: 'mesa',
  nombre_mesa: 'mesa',
  token: 'token',
};

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function splitMultiCell(raw: string, delimiter: ',' | ';' | '\t'): string[] {
  if (!raw.trim()) return [];
  const pattern = delimiter === ';' ? /\|/ : /[|;]/;
  return raw
    .split(pattern)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseCategory(
  raw: string,
  hasChildrenNames: boolean
): { value: InvitationAudience; error?: string } {
  const norm = normalizeToken(raw);
  if (!norm) {
    return { value: hasChildrenNames ? 'kids_with_adult' : 'adults_only' };
  }
  if (
    norm === 'ninos_y_adulto' ||
    norm === 'ninos' ||
    norm === 'nino' ||
    norm === 'kids' ||
    norm === 'kids_with_adult' ||
    norm.includes('nino') ||
    norm.includes('kid')
  ) {
    return { value: 'kids_with_adult' };
  }
  if (
    norm === 'solo_adultos' ||
    norm === 'adultos' ||
    norm === 'adulto' ||
    norm === 'adults' ||
    norm === 'adults_only' ||
    norm.includes('adult')
  ) {
    return { value: 'adults_only' };
  }
  return {
    value: 'adults_only',
    error: `Categoría no reconocida ("${raw}"). Usa "ninos_y_adulto" o "solo_adultos".`,
  };
}

function parseEventScope(raw: string): {
  value: EventScope;
  error?: string;
  warning?: string;
} {
  const norm = normalizeToken(raw);
  if (!norm) {
    return {
      value: 'full',
      warning: 'Sin columna evento; se asignó Bautizo + Cumpleaños.',
    };
  }
  if (
    norm === 'solo_cumple' ||
    norm === 'solo_cumpleanos' ||
    norm === 'cumple' ||
    norm === 'cumpleanos' ||
    norm === 'fiesta' ||
    norm === 'party' ||
    norm === 'party_only' ||
    norm.includes('solo') ||
    (norm.includes('cumple') &&
      !norm.includes('almuerzo') &&
      !norm.includes('bautizo'))
  ) {
    return { value: 'party_only' };
  }
  if (
    norm === 'almuerzo_y_cumple' ||
    norm === 'almuerzo_y_cumpleanos' ||
    norm === 'bautizo_y_cumple' ||
    norm === 'bautizo_y_cumpleanos' ||
    norm === 'bautizo' ||
    norm === 'almuerzo' ||
    norm === 'completo' ||
    norm === 'full' ||
    norm.includes('bautizo') ||
    norm.includes('almuerzo')
  ) {
    return { value: 'full' };
  }
  return {
    value: 'full',
    error: `Evento no reconocido ("${raw}"). Usa "almuerzo_y_cumple" o "solo_cumple".`,
  };
}

function sanitizeCustomToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Parses and validates an uploaded CSV guest file against existing families, tables, and tokens.
 */
export function parseGuestCsvFile(
  rawText: string,
  context: {
    existingFamilies: FamilyGroup[];
    existingTables: EventTable[];
    existingInvitations: InvitationRecord[];
    detectedEncoding?: string;
  }
): CsvParseSummary {
  const { lines, detectedDelimiter } = parseCsvText(normalizeUtf8Text(rawText));

  if (lines.length === 0) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      newFamilies: [],
      newTables: [],
      totalPeopleCount: 0,
      detectedDelimiter,
      detectedEncoding: context.detectedEncoding,
      fileError:
        'El archivo CSV está vacío. Descarga la plantilla CSV y agrega al menos una fila de invitado.',
    };
  }

  const headerLine = lines[0];
  const columnMap = new Map<CanonicalColumn, number>();

  headerLine.cells.forEach((cell, idx) => {
    const alias = HEADER_ALIASES[normalizeToken(cell)];
    if (alias && !columnMap.has(alias)) {
      columnMap.set(alias, idx);
    }
  });

  if (!columnMap.has('titulo_invitacion')) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      newFamilies: [],
      newTables: [],
      totalPeopleCount: 0,
      detectedDelimiter,
      detectedEncoding: context.detectedEncoding,
      fileError:
        'No se encontró la columna obligatoria "titulo_invitacion" en los encabezados. Descarga la plantilla CSV oficial para respetar el diseño.',
    };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      newFamilies: [],
      newTables: [],
      totalPeopleCount: 0,
      detectedDelimiter,
      detectedEncoding: context.detectedEncoding,
      fileError:
        'El archivo solo contiene encabezados y no tiene filas de invitados.',
    };
  }

  const usedTokens = new Set(
    context.existingInvitations
      .map((inv) => inv.token.trim().toLowerCase())
      .filter(Boolean)
  );
  const existingFamilyNames = new Set(
    context.existingFamilies.map((f) => f.name.trim().toLowerCase())
  );
  const existingTableNames = new Set(
    context.existingTables.map((t) => t.name.trim().toLowerCase())
  );

  const getCell = (cells: string[], col: CanonicalColumn): string => {
    const idx = columnMap.get(col);
    if (idx === undefined || idx >= cells.length) return '';
    return normalizeUtf8Text(cells[idx] || '').trim();
  };

  const rows: ParsedCsvGuestRow[] = [];

  for (const line of dataLines) {
    const errors: string[] = [];
    const warnings: string[] = [];

    const displayTitle = getCell(line.cells, 'titulo_invitacion');
    const rawCategory = getCell(line.cells, 'categoria');
    const rawEvent = getCell(line.cells, 'evento');
    const rawKids = getCell(line.cells, 'ninos');
    const rawAdults = getCell(line.cells, 'adultos');
    const rawPlusOnes = getCell(line.cells, 'acompanantes_extra');
    const rawPhones = getCell(line.cells, 'telefono');
    const familyName = getCell(line.cells, 'familia');
    const tableName = getCell(line.cells, 'mesa');
    const rawToken = getCell(line.cells, 'token');

    if (!displayTitle) {
      errors.push('Falta "titulo_invitacion".');
    }

    const kidNames = splitMultiCell(rawKids, detectedDelimiter);
    const adultNames = splitMultiCell(rawAdults, detectedDelimiter);
    const phones = splitMultiCell(rawPhones, detectedDelimiter);

    const catParsed = parseCategory(rawCategory, kidNames.length > 0);
    if (catParsed.error) errors.push(catParsed.error);
    const audienceType = catParsed.value;

    const eventParsed = parseEventScope(rawEvent);
    if (eventParsed.error) errors.push(eventParsed.error);
    if (eventParsed.warning) warnings.push(eventParsed.warning);
    const eventScope = eventParsed.value;

    const members: { name: string; role: MemberRole; phone?: string }[] = [];

    if (audienceType === 'kids_with_adult') {
      if (kidNames.length === 0) {
        if (adultNames.length === 0) {
          errors.push(
            'Para categoría niños y adulto debes escribir al menos un nombre en la columna "ninos".'
          );
        } else {
          errors.push(
            'La categoría es "ninos_y_adulto" pero falta el nombre del niño(a) en la columna "ninos".'
          );
        }
      }
      kidNames.forEach((name) => members.push({ name, role: 'child' }));
      adultNames.forEach((name) => members.push({ name, role: 'adult' }));
    } else {
      if (kidNames.length > 0) {
        warnings.push('Categoría solo_adultos: se ignoró la columna ninos.');
      }
      if (adultNames.length > 0) {
        adultNames.forEach((name) => members.push({ name, role: 'adult' }));
      } else if (displayTitle) {
        members.push({ name: displayTitle, role: 'adult' });
        warnings.push(
          'Sin nombres en columna "adultos"; se usó el título como adulto titular.'
        );
      }
    }

    // Assign phone numbers cleanly to members
    if (phones.length > 1) {
      members.forEach((m, idx) => {
        if (phones[idx]) m.phone = phones[idx];
      });
    } else if (phones.length === 1 && members.length === 1) {
      members[0].phone = phones[0];
    }

    let maxPlusOnes: 0 | 1 | 2 | 3 = 0;
    if (!rawPlusOnes) {
      const hasNamedAdult = members.some((m) => m.role === 'adult');
      maxPlusOnes =
        audienceType === 'kids_with_adult' && !hasNamedAdult ? 1 : 0;
    } else {
      const parsedNum = Number(rawPlusOnes);
      if (
        !Number.isInteger(parsedNum) ||
        parsedNum < 0 ||
        parsedNum > 3
      ) {
        errors.push(
          `"acompanantes_extra" debe ser 0, 1, 2 o 3 (recibido: "${rawPlusOnes}").`
        );
      } else {
        maxPlusOnes = parsedNum as 0 | 1 | 2 | 3;
      }
    }

    let finalToken = '';
    if (rawToken) {
      finalToken = sanitizeCustomToken(rawToken);
      if (!finalToken) {
        errors.push(`El token "${rawToken}" no contiene caracteres válidos.`);
      } else if (usedTokens.has(finalToken.toLowerCase())) {
        errors.push(`El token "${finalToken}" ya existe o está repetido.`);
      } else {
        usedTokens.add(finalToken.toLowerCase());
      }
    } else if (displayTitle) {
      let candidate = generateInvitationToken(displayTitle);
      let guard = 0;
      while (usedTokens.has(candidate.toLowerCase()) && guard < 10) {
        candidate = generateInvitationToken(displayTitle);
        guard++;
      }
      if (usedTokens.has(candidate.toLowerCase())) {
        candidate = `${candidate}-${line.rowNumber}`;
      }
      finalToken = candidate;
      usedTokens.add(finalToken.toLowerCase());
    }

    const greetingPreview = buildInvitationGreetingMessage({
      audienceType,
      displayTitle,
      members: members.map((m, idx) => ({
        id: `csv-prev-${idx}`,
        name: m.name,
        status: 'pending',
        role: m.role,
      })),
    });

    const rawCombined = [
      displayTitle,
      rawKids,
      rawAdults,
      familyName,
      tableName,
    ].join(' ');
    if (rawCombined.includes('\uFFFD')) {
      warnings.push(
        'Se detectó un carácter inválido (\uFFFD). Revisa las tildes de esta fila antes de importar.'
      );
    }

    rows.push({
      rowNumber: line.rowNumber,
      displayTitle,
      audienceType,
      eventScope,
      members,
      maxPlusOnes,
      phone: phones[0] || '',
      familyName,
      tableName,
      token: finalToken,
      greetingPreview,
      errors,
      warnings,
    });
  }

  const validRows = rows.filter((r) => r.errors.length === 0);
  const invalidRows = rows.filter((r) => r.errors.length > 0);

  const newFamiliesMap = new Map<string, string>();
  const newTablesMap = new Map<string, string>();
  let totalPeopleCount = 0;

  for (const r of validRows) {
    totalPeopleCount += r.members.length;
    if (r.familyName) {
      const key = r.familyName.trim().toLowerCase();
      if (!existingFamilyNames.has(key) && !newFamiliesMap.has(key)) {
        newFamiliesMap.set(key, r.familyName.trim());
      }
    }
    if (r.tableName) {
      const key = r.tableName.trim().toLowerCase();
      if (!existingTableNames.has(key) && !newTablesMap.has(key)) {
        newTablesMap.set(key, r.tableName.trim());
      }
    }
  }

  return {
    rows,
    validRows,
    invalidRows,
    newFamilies: Array.from(newFamiliesMap.values()),
    newTables: Array.from(newTablesMap.values()),
    totalPeopleCount,
    detectedDelimiter,
    detectedEncoding: context.detectedEncoding,
  };
}
