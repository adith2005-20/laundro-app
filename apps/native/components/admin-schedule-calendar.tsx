import { Text, View } from "react-native";

import { getCalendarCells, type AdminScheduleEntry, adminWeekdayOptions } from "@/lib/admin-runtime";
import { useUITheme } from "@/lib/ui-theme";

type AdminScheduleCalendarProps = {
  month: string;
  entries: AdminScheduleEntry[];
};

export function AdminScheduleCalendar({ month, entries }: AdminScheduleCalendarProps) {
  const theme = useUITheme();
  const cells = getCalendarCells(month);
  const entryMap = entries.reduce<Record<string, AdminScheduleEntry[]>>((result, entry) => {
    result[entry.serviceDate] = result[entry.serviceDate] ?? [];
    result[entry.serviceDate]?.push(entry);
    return result;
  }, {});

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row" }}>
        {adminWeekdayOptions.map((day) => (
          <View key={day.value} style={{ width: "14.285%", paddingHorizontal: 2 }}>
            <Text
              style={{
                color: theme.textSoft,
                fontSize: 12,
                textAlign: "center",
                fontFamily: "Inter_700Bold",
              }}
            >
              {day.label}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 8 }}>
        {cells.map((cell) => {
          const dayEntries = cell.date ? entryMap[cell.date] ?? [] : [];

          return (
            <View key={cell.key} style={{ width: "14.285%", paddingHorizontal: 2 }}>
              <View
                style={{
                  minHeight: 96,
                  borderRadius: 18,
                  borderCurve: "continuous",
                  backgroundColor: cell.date
                    ? dayEntries.length
                      ? theme.accentMuted
                      : theme.panelAlt
                    : "transparent",
                  paddingHorizontal: 8,
                  paddingVertical: 8,
                  gap: 6,
                }}
              >
                {cell.dayNumber ? (
                  <>
                    <Text
                      style={{
                        color: dayEntries.length ? theme.accentText : theme.text,
                        fontFamily: "Inter_800ExtraBold",
                        fontSize: 13,
                      }}
                    >
                      {cell.dayNumber}
                    </Text>
                    {dayEntries.slice(0, 2).map((entry) => (
                      <View
                        key={`${cell.key}:${entry.block}:${entry.roomNumber}`}
                        style={{
                          borderRadius: 999,
                          backgroundColor: theme.panelBg,
                          paddingHorizontal: 6,
                          paddingVertical: 4,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: theme.text,
                            fontSize: 10,
                            fontFamily: "Inter_700Bold",
                          }}
                        >
                          {entry.block}-{entry.roomNumber}
                        </Text>
                      </View>
                    ))}
                    {dayEntries.length > 2 ? (
                      <Text style={{ color: theme.accentText, fontSize: 10, fontFamily: "Inter_700Bold" }}>
                        +{dayEntries.length - 2} more
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
