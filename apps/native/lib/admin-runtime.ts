export type AdminScheduleEntry = {
  id?: string;
  academicYear?: string;
  serviceDate: string;
  block: string;
  roomNumber: string;
};

export type AdminScheduleRule = {
  id: string;
  block: string;
  roomNumber: string;
  weekday: number;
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

export function buildEntriesFromRules(month: string, rules: AdminScheduleRule[]) {
  const [year, monthIndex] = month.split("-").map(Number);
  const dates = new Map<string, AdminScheduleEntry>();

  for (const rule of rules) {
    const totalDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

    for (let day = 1; day <= totalDays; day += 1) {
      const currentDate = new Date(Date.UTC(year, monthIndex - 1, day));
      if (currentDate.getUTCDay() !== rule.weekday) {
        continue;
      }

      const serviceDate = currentDate.toISOString().slice(0, 10);
      const block = rule.block.trim().toUpperCase();
      const roomNumber = rule.roomNumber.trim();
      const key = `${serviceDate}:${block}:${roomNumber}`;

      dates.set(key, {
        serviceDate,
        block,
        roomNumber,
      });
    }
  }

  return Array.from(dates.values()).sort((left, right) => {
    if (left.serviceDate !== right.serviceDate) {
      return left.serviceDate.localeCompare(right.serviceDate);
    }
    if (left.block !== right.block) {
      return left.block.localeCompare(right.block);
    }
    return left.roomNumber.localeCompare(right.roomNumber);
  });
}

export function deriveRulesFromEntries(entries: AdminScheduleEntry[]) {
  const rules = new Map<string, AdminScheduleRule>();

  for (const entry of entries) {
    const date = new Date(`${entry.serviceDate}T00:00:00.000Z`);
    const weekday = date.getUTCDay();
    const block = entry.block.trim().toUpperCase();
    const roomNumber = entry.roomNumber.trim();
    const key = `${block}:${roomNumber}:${weekday}`;

    if (!rules.has(key)) {
      rules.set(key, {
        id: key,
        block,
        roomNumber,
        weekday,
      });
    }
  }

  return Array.from(rules.values()).sort((left, right) => {
    if (left.block !== right.block) {
      return left.block.localeCompare(right.block);
    }
    if (left.roomNumber !== right.roomNumber) {
      return left.roomNumber.localeCompare(right.roomNumber);
    }
    return left.weekday - right.weekday;
  });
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
