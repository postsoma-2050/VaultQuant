import React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

export const FollowedStrategyPie = ({ percentage = 65 }) => {
    const safePercentage = Math.min(100, Math.max(0, Number(percentage) || 0));
    const data = [
        { name: "Completed", value: safePercentage },
        { name: "Remaining", value: Math.max(0, 100 - safePercentage) },
    ];

    const COLORS = ["var(--buy)", "var(--sell)"];

    return (
        <div className="flex items-center gap-1.5">
            <div className="w-8 h-8 flex items-center justify-center relative" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            startAngle={90}
                            endAngle={-270}
                            innerRadius={11}
                            outerRadius={16}
                            paddingAngle={0}
                            dataKey="value"
                            strokeWidth={0}>
                            {data.map((entry, index) => (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={COLORS[index % COLORS.length]}
                                />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <span className="text-[11px] font-mono tabular-nums font-semibold text-zinc-700">
                {Math.round(safePercentage)}%
            </span>
        </div>
    );
};
