import { formatBodyweight, formatRate } from "../../domain/units";
import type { WidgetInput, WidgetPlugin, WidgetView } from "../widgetView.js";

export const weightTrendWidget: WidgetPlugin = {
  id: "weight-trend",
  name: "Weight trend",
  description: "Smoothed bodyweight trend and weekly rate.",
  needs: ["bodyweight"],

  compute(input: WidgetInput): WidgetView {
    const bw = input.bodyweight;
    const unit = input.prefs.weightUnit;
    const fmt = (kg: number) => formatBodyweight(kg, unit);

    if (!bw || bw.trendPoints.length < 2) {
      return {
        title: "Weight trend",
        body: [],
        empty: {
          text: "Log your weight a few times to track the trend.",
          action: { navigate: "/nutrition/weight" },
        },
      };
    }

    const rateKg = bw.weeklyRateKg ?? 0;
    const rate =
      Math.abs(rateKg) < 0.05
        ? "steady"
        : `${formatRate(rateKg, unit, { signed: true })}/wk`;

    const points = bw.trendPoints.map((p, i) => ({ x: i, y: p.kg }));

    return {
      title: "Weight trend",
      body: [
        {
          kind: "stat-grid",
          stats: [
            { label: "Current", value: bw.currentKg != null ? fmt(bw.currentKg) : "—" },
            { label: "Rate", value: rate },
          ],
        },
        {
          kind: "line",
          points,
          reference: bw.targetKg,
        },
      ],
      headerActions: [{ icon: "add", label: "Log weight", action: { navigate: "/nutrition/weight" } }],
      action: { navigate: "/nutrition/weight" },
    };
  },
};
