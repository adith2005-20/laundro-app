import { Fragment, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";

import { useUITheme } from "@/lib/ui-theme";

type AdminActivityChartProps = {
  points: Array<{
    serviceDate: string;
    count: number;
  }>;
};

const CHART_HEIGHT = 190;
const CHART_PADDING = {
  top: 16,
  right: 12,
  bottom: 34,
  left: 8,
};

export function AdminActivityChart({ points }: AdminActivityChartProps) {
  const theme = useUITheme();
  const [width, setWidth] = useState(0);
  const maxValue = Math.max(1, ...points.map((point) => point.count));
  const chartWidth = Math.max(0, width - CHART_PADDING.left - CHART_PADDING.right);
  const chartHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;
  const gap = points.length > 20 ? 1.5 : 3;
  const barWidth = points.length ? Math.max(4, chartWidth / points.length - gap) : 0;
  const labelIndexes = new Set(
    points.length
      ? [0, Math.floor(points.length / 3), Math.floor((points.length * 2) / 3), points.length - 1]
      : [],
  );

  return (
    <View
      accessible
      accessibilityLabel="Monthly laundry activity chart"
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        if (nextWidth !== width) {
          setWidth(nextWidth);
        }
      }}
      style={{ minHeight: CHART_HEIGHT }}
    >
      {width > 0 ? (
        <Svg width={width} height={CHART_HEIGHT}>
          <Line
            x1={CHART_PADDING.left}
            y1={CHART_PADDING.top + chartHeight}
            x2={width - CHART_PADDING.right}
            y2={CHART_PADDING.top + chartHeight}
            stroke={theme.borderSoft}
            strokeWidth={1}
          />
          {points.map((point, index) => {
            const height = point.count ? (point.count / maxValue) * chartHeight : 4;
            const x = CHART_PADDING.left + index * (barWidth + gap);
            const y = CHART_PADDING.top + chartHeight - height;
            const dateLabel = point.serviceDate.slice(-2);

            return (
              <Fragment key={point.serviceDate}>
                <Rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={height}
                  rx={barWidth / 2}
                  fill={point.count ? theme.accent : theme.panelAlt}
                />
                {labelIndexes.has(index) ? (
                  <SvgText
                    x={x + barWidth / 2}
                    y={CHART_HEIGHT - 10}
                    fill={theme.textSoft}
                    fontSize={11}
                    fontFamily="Inter_600SemiBold"
                    textAnchor="middle"
                  >
                    {dateLabel}
                  </SvgText>
                ) : null}
              </Fragment>
            );
          })}
          <SvgText
            x={width - CHART_PADDING.right}
            y={CHART_PADDING.top + 10}
            fill={theme.textSoft}
            fontSize={11}
            fontFamily="Inter_600SemiBold"
            textAnchor="end"
          >
            {maxValue} bags
          </SvgText>
        </Svg>
      ) : null}

      {!points.some((point) => point.count > 0) ? (
        <Text style={{ color: theme.textMuted, lineHeight: 22, marginTop: 8 }}>
          No activity recorded for this month yet.
        </Text>
      ) : null}
    </View>
  );
}
