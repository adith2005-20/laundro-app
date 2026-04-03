export type LaundryStatus = "scheduled" | "submitted" | "washed" | "collected";
export type AppRole = "student" | "worker" | "admin";

export function formatHumanDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    weekday: "short",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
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
    subheadline: "Track your clothes count before you head to the laundry room.",
  };
}
