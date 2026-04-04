export type LaundryStatus = "scheduled" | "submitted" | "washed" | "collected";
export type AppRole = "student" | "worker" | "admin";

export function formatHumanDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    weekday: "short",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function formatHumanMonth(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}-01T00:00:00.000Z`));
}

export function formatClockTime(value: string | Date | null | undefined) {
  if (!value) {
    return "Just now";
  }

  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) {
    return "Just now";
  }

  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function getCurrentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

export function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

export function getFloorValue(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const trimmed = value.trim().toUpperCase();
  const numeric = trimmed.match(/\d+/)?.[0];

  if (numeric && numeric.length >= 2) {
    return numeric.charAt(0);
  }

  return numeric ?? trimmed;
}

export function formatFloorLabel(block: string | null | undefined, floorValue: string | null | undefined) {
  const floor = getFloorValue(floorValue);

  if (block && floor) {
    return `${block} Block • Floor ${floor}`;
  }

  if (floor) {
    return `Floor ${floor}`;
  }

  if (block) {
    return `${block} Block`;
  }

  return "Floor not mapped";
}

export function formatCompactFloorLabel(block: string | null | undefined, floorValue: string | null | undefined) {
  const floor = getFloorValue(floorValue);

  if (block && floor) {
    return `${block}-${floor}`;
  }

  if (floor) {
    return `F${floor}`;
  }

  return block ?? "Floor ?";
}

export function getLaundryStatusTone(status: LaundryStatus) {
  switch (status) {
    case "submitted":
      return "accent" as const;
    case "washed":
      return "success" as const;
    case "collected":
      return "info" as const;
    default:
      return "warning" as const;
  }
}

export function getLaundryStatusLabel(status: LaundryStatus) {
  switch (status) {
    case "submitted":
      return "Submitted";
    case "washed":
      return "Washed";
    case "collected":
      return "Collected";
    default:
      return "Scheduled";
  }
}

export function getScheduleCopy(serviceDate: string | null) {
  if (!serviceDate) {
    return {
      headline: "Schedule not set yet",
      subheadline: "Your block admin needs to publish the monthly laundry calendar.",
    };
  }

  const today = getTodayDate();
  const millisDiff = new Date(`${serviceDate}T00:00:00.000Z`).getTime()
    - new Date(`${today}T00:00:00.000Z`).getTime();
  const dayDiff = Math.round(millisDiff / (1000 * 60 * 60 * 24));

  if (dayDiff <= 0) {
    return {
      headline: "Laundry is today",
      subheadline: "Pack your bag and hand it over at the dhobi counter when ready.",
    };
  }

  if (dayDiff === 1) {
    return {
      headline: "Laundry is tomorrow",
      subheadline: "Keep your bag ready so the submission scan is quick.",
    };
  }

  return {
      headline: `Laundry in ${dayDiff} days`,
      subheadline: "Track your clothes count before you head to the laundry desk.",
  };
}
