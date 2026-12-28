"use client";

import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import { STATUSES } from "./status";

// Leads per day for the selected range.
export function LeadsOverTimeChart({ data }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Leads per day">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="leadsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#D6312F" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#D6312F" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d) => format(parseISO(d), "d MMM")} minTickGap={24} tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip labelFormatter={(d) => format(parseISO(d), "EEE d MMM yyyy")} formatter={(v) => [v, "Leads"]} />
          <Area type="monotone" dataKey="count" stroke="#D6312F" strokeWidth={2} fill="url(#leadsFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// Share of each status among the leads in the range (spam is never counted).
export function StatusDonut({ byStatus }) {
  const parts = STATUSES.filter((s) => s.value !== "spam")
    .map((s) => ({ ...s, count: byStatus[s.value] || 0 }))
    .filter((s) => s.count > 0);
  const total = parts.reduce((a, s) => a + s.count, 0);

  if (!total) return <p className="py-16 text-center text-sm text-gray-400">No leads in this period</p>;

  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="h-40 w-40 shrink-0" role="img" aria-label="Leads by status">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={parts} dataKey="count" nameKey="label" innerRadius={45} outerRadius={70} paddingAngle={2} stroke="none">
              {parts.map((s) => (
                <Cell key={s.value} fill={s.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v, name) => [v, name]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm">
        {parts.map((s) => (
          <li key={s.value} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            <span className="w-20">{s.label}</span>
            <span className="font-semibold">{s.count}</span>
            <span className="text-xs text-gray-400">{Math.round((s.count / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
