export type AdminScheduleEntry = {
  id?: string;
  academicYear?: string;
  serviceDate: string;
  block: string;
  roomNumber: string;
};

export type ParsedScheduleCsv = {
  entries: AdminScheduleEntry[];
  month: string;
};

export const adminWeekdayOptions = [
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
  { label: "Sun", value: 0 },
] as const;

export function getCurrentAcademicYear(date = new Date()) {
  const year = date.getFullYear();
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

export function getCurrentMonthValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthLabel(month: string) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T00:00:00.000Z`));
}

export function formatAdminDateTime(value: string | Date | null | undefined) {
  if (!value) {
    return "Not available";
  }

  const date = value instanceof Date ? value : new Date(value);

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function getMonthDays(month: string) {
  const [year, monthIndex] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
}

function sortScheduleEntries(entries: AdminScheduleEntry[]) {
  return [...entries].sort((left, right) => {
    if (left.block !== right.block) {
      return left.block.localeCompare(right.block);
    }
    if (left.serviceDate !== right.serviceDate) {
      return left.serviceDate.localeCompare(right.serviceDate);
    }
    if (left.roomNumber !== right.roomNumber) {
      return left.roomNumber.localeCompare(right.roomNumber);
    }
    return 0;
  });
}

function normalizeCsvHeader(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCsvRows(raw: string) {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentValue = "";
  let inQuotes = false;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    const nextChar = raw[index + 1];

    if (char === "\"") {
      if (inQuotes && nextChar === "\"") {
        currentValue += "\"";
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentValue.trim());
      currentValue = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }

      currentRow.push(currentValue.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentValue = "";
      continue;
    }

    currentValue += char;
  }

  if (currentValue.length > 0 || currentRow.length > 0) {
    currentRow.push(currentValue.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function getColumnIndex(headers: string[], aliases: string[]) {
  return headers.findIndex((header) => aliases.includes(header));
}

function normalizeDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const [, day, month, year] = slashMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  throw new Error(`Invalid service date "${value}". Use YYYY-MM-DD or DD/MM/YYYY.`);
}

function buildRoomRange(startValue: string, endValue: string) {
  const startTrimmed = startValue.trim();
  const endTrimmed = endValue.trim();

  if (!/^\d+$/.test(startTrimmed) || !/^\d+$/.test(endTrimmed)) {
    throw new Error(
      `Invalid room range "${startValue}" to "${endValue}". Room ranges must be numeric.`,
    );
  }

  const start = Number(startTrimmed);
  const end = Number(endTrimmed);

  if (start > end) {
    throw new Error(`Invalid room range "${startValue}" to "${endValue}". Start must be <= end.`);
  }

  const width = Math.max(startTrimmed.length, endTrimmed.length);
  const rooms: string[] = [];

  for (let room = start; room <= end; room += 1) {
    rooms.push(String(room).padStart(width, "0"));
  }

  return rooms;
}

function parseRoomNumbers(rawRoom: string, rawRoomStart?: string, rawRoomEnd?: string) {
  const roomValue = rawRoom.trim();
  const roomStartValue = rawRoomStart?.trim() ?? "";
  const roomEndValue = rawRoomEnd?.trim() ?? "";

  if (roomStartValue || roomEndValue) {
    if (!roomStartValue || !roomEndValue) {
      throw new Error("CSV room range columns must include both roomStart and roomEnd.");
    }

    return buildRoomRange(roomStartValue, roomEndValue);
  }

  if (!roomValue) {
    throw new Error("Room number is missing.");
  }

  const inlineRangeMatch = roomValue.match(/^(\d+)\s*(?:-|to|–|—)\s*(\d+)$/i);
  if (inlineRangeMatch) {
    return buildRoomRange(inlineRangeMatch[1], inlineRangeMatch[2]);
  }

  return [roomValue];
}

export function parseScheduleCsv(raw: string): ParsedScheduleCsv {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) {
    throw new Error("CSV is empty. Add a header row and at least one schedule row.");
  }

  const headers = rows[0]?.map(normalizeCsvHeader) ?? [];
  const serviceDateIndex = getColumnIndex(headers, ["servicedate", "date", "day"]);
  const blockIndex = getColumnIndex(headers, ["block", "hostelblock"]);
  const roomIndex = getColumnIndex(headers, ["roomnumber", "room", "roomno", "roomnum"]);
  const roomStartIndex = getColumnIndex(headers, [
    "roomstart",
    "startroom",
    "roomfrom",
    "fromroom",
  ]);
  const roomEndIndex = getColumnIndex(headers, [
    "roomend",
    "endroom",
    "roomto",
    "toroom",
  ]);

  if (serviceDateIndex === -1 || blockIndex === -1 || (roomIndex === -1 && roomStartIndex === -1)) {
    throw new Error(
      "CSV must include serviceDate/date, block, and either roomNumber/room or roomStart + roomEnd columns.",
    );
  }

  const months = new Set<string>();
  const entriesByKey = new Map<string, AdminScheduleEntry>();

  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const rawDate = row[serviceDateIndex] ?? "";
    const rawBlock = row[blockIndex] ?? "";
    const rawRoom = row[roomIndex] ?? "";
    const rawRoomStart = roomStartIndex === -1 ? "" : row[roomStartIndex] ?? "";
    const rawRoomEnd = roomEndIndex === -1 ? "" : row[roomEndIndex] ?? "";

    if (!rawDate && !rawBlock && !rawRoom && !rawRoomStart && !rawRoomEnd) {
      continue;
    }

    const serviceDate = normalizeDate(rawDate);
    const block = rawBlock.trim().toUpperCase();

    if (!block) {
      throw new Error(`Row ${rowIndex + 1} is missing block or room number.`);
    }

    const month = serviceDate.slice(0, 7);
    months.add(month);
    const roomNumbers = parseRoomNumbers(rawRoom, rawRoomStart, rawRoomEnd);

    for (const roomNumber of roomNumbers) {
      entriesByKey.set(`${serviceDate}:${block}:${roomNumber}`, {
        serviceDate,
        block,
        roomNumber,
      });
    }
  }

  if (!entriesByKey.size) {
    throw new Error("CSV has no usable schedule rows.");
  }

  if (months.size > 1) {
    throw new Error("CSV must contain one month only. Split different months into separate files.");
  }

  return {
    entries: sortScheduleEntries(Array.from(entriesByKey.values())),
    month: Array.from(months)[0]!,
  };
}

export function getCalendarCells(month: string) {
  const [year, monthIndex] = month.split("-").map(Number);
  const totalDays = getMonthDays(month);
  const firstDay = new Date(Date.UTC(year, monthIndex - 1, 1)).getUTCDay();
  const leadingBlankCount = firstDay === 0 ? 6 : firstDay - 1;
  const cells: Array<{ key: string; date: string | null; dayNumber: number | null }> = [];

  for (let index = 0; index < leadingBlankCount; index += 1) {
    cells.push({
      key: `blank-start-${index}`,
      date: null,
      dayNumber: null,
    });
  }

  for (let day = 1; day <= totalDays; day += 1) {
    cells.push({
      key: `day-${day}`,
      date: `${month}-${String(day).padStart(2, "0")}`,
      dayNumber: day,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({
      key: `blank-end-${cells.length}`,
      date: null,
      dayNumber: null,
    });
  }

  return cells;
}
