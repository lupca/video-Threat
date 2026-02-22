import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";
import * as d3 from "d3";

interface MetricData {
    time: string;
    losses: number;
    scans: number;
}

interface CapabilityPhaseProps {
    data: MetricData[];
}

/**
 * CapabilityPhase — Vertical Bar Chart Race using D3 scales + React SVG
 *
 * Bars grow from bottom → up (vertical orientation).
 * Numbers animate via Remotion interpolate() — "jumping numbers".
 */
export const CapabilityPhase: React.FC<CapabilityPhaseProps> = ({ data }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // ── Layout constants ──
    const CHART_WIDTH = 780;
    const CHART_HEIGHT = 900;
    const MARGIN = { top: 60, right: 30, bottom: 80, left: 30 };
    const innerWidth = CHART_WIDTH - MARGIN.left - MARGIN.right;
    const innerHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;

    // Total sequence duration = 600 frames (10 seconds at 60fps)
    const TOTAL_FRAMES = 600;

    // ── Compute maximum values for scale domain ──
    const maxLosses = useMemo(
        () => d3.max(data, (d) => d.losses) ?? 1,
        [data]
    );
    const maxScans = useMemo(
        () => d3.max(data, (d) => d.scans) ?? 1,
        [data]
    );
    const maxValue = Math.max(maxLosses, maxScans);

    // ── Bar categories = flatten metrics into [T1-losses, T1-scans, T2-losses, ...] ──
    const barItems = useMemo(() => {
        const items: Array<{
            label: string;
            value: number;
            color: string;
            group: string;
        }> = [];
        data.forEach((d) => {
            items.push({
                label: `${d.time}\nThiệt hại`,
                value: d.losses,
                color: "#FF003C",
                group: d.time,
            });
            items.push({
                label: `${d.time}\nQuét`,
                value: d.scans,
                color: "#00FFFF",
                group: d.time,
            });
        });
        return items;
    }, [data]);

    // ── D3 Scales ──
    const xScale = useMemo(
        () =>
            d3
                .scaleBand()
                .domain(barItems.map((_, i) => String(i)))
                .range([0, innerWidth])
                .padding(0.15),
        [barItems, innerWidth]
    );

    const yScale = useMemo(
        () =>
            d3.scaleLinear().domain([0, maxValue * 1.15]).range([innerHeight, 0]),
        [maxValue, innerHeight]
    );

    // ── Animate bars progressively: each time group enters sequentially ──
    const groupCount = data.length;
    const framesPerGroup = TOTAL_FRAMES / groupCount;

    // ── Entry spring for the whole phase ──
    const entryOpacity = interpolate(frame, [0, 30], [0, 1], {
        extrapolateRight: "clamp",
    });

    return (
        <div
            style={{
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                opacity: entryOpacity,
            }}
        >
            {/* Section title */}
            <div
                style={{
                    fontFamily: "'Courier New', monospace",
                    fontSize: 28,
                    color: "#00FFFF",
                    letterSpacing: "0.15em",
                    textTransform: "uppercase",
                    marginBottom: 20,
                    textShadow: "0 0 10px #00FFFF, 0 0 20px #00FFFF",
                    opacity: interpolate(frame, [0, 40], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                ▲ SỰ LEO THANG
            </div>

            <svg
                width={CHART_WIDTH}
                height={CHART_HEIGHT}
                style={{ overflow: "visible" }}
            >
                <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
                    {/* Grid lines */}
                    {yScale.ticks(5).map((tick) => (
                        <g key={tick}>
                            <line
                                x1={0}
                                x2={innerWidth}
                                y1={yScale(tick)}
                                y2={yScale(tick)}
                                stroke="rgba(0,255,255,0.1)"
                                strokeDasharray="4,4"
                            />
                            <text
                                x={-10}
                                y={yScale(tick)}
                                textAnchor="end"
                                dominantBaseline="middle"
                                fill="rgba(255,255,255,0.4)"
                                fontSize={12}
                                fontFamily="'Courier New', monospace"
                            >
                                {d3.format(".2s")(tick)}
                            </text>
                        </g>
                    ))}

                    {/* Bars */}
                    {barItems.map((item, i) => {
                        // Determine which group this bar belongs to
                        const groupIndex = Math.floor(i / 2);
                        const groupStartFrame = groupIndex * framesPerGroup;

                        // Animate value from 0 → target within its time window
                        const barProgress = interpolate(
                            frame,
                            [groupStartFrame, groupStartFrame + framesPerGroup * 0.7],
                            [0, 1],
                            { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
                        );

                        // Spring for organic feel
                        const barSpring = spring({
                            frame: Math.max(0, frame - groupStartFrame),
                            fps,
                            config: { damping: 12, stiffness: 80 },
                        });

                        const animatedValue = item.value * Math.min(barProgress, barSpring);
                        const barHeight = innerHeight - yScale(animatedValue);
                        const barX = xScale(String(i)) ?? 0;
                        const barWidth = xScale.bandwidth();
                        const barY = yScale(animatedValue);

                        // Jumping number
                        const displayValue = Math.round(animatedValue);

                        return (
                            <g key={i}>
                                {/* Bar glow */}
                                <rect
                                    x={barX - 2}
                                    y={barY - 2}
                                    width={barWidth + 4}
                                    height={barHeight + 4}
                                    fill="none"
                                    stroke={item.color}
                                    strokeWidth={1}
                                    opacity={0.3}
                                    rx={2}
                                    filter="url(#glow)"
                                />

                                {/* Bar body */}
                                <rect
                                    x={barX}
                                    y={barY}
                                    width={barWidth}
                                    height={barHeight}
                                    fill={item.color}
                                    opacity={0.85}
                                    rx={3}
                                />

                                {/* Bar gradient overlay */}
                                <rect
                                    x={barX}
                                    y={barY}
                                    width={barWidth}
                                    height={barHeight}
                                    fill={`url(#grad-${i % 2 === 0 ? "red" : "cyan"})`}
                                    rx={3}
                                />

                                {/* Jumping number label on top of bar */}
                                {barProgress > 0.05 && (
                                    <text
                                        x={barX + barWidth / 2}
                                        y={barY - 12}
                                        textAnchor="middle"
                                        fill={item.color}
                                        fontSize={18}
                                        fontWeight={700}
                                        fontFamily="'Courier New', monospace"
                                        style={{
                                            textShadow: `0 0 8px ${item.color}`,
                                        }}
                                    >
                                        {d3.format(",")(displayValue)}
                                    </text>
                                )}

                                {/* X-axis label */}
                                <text
                                    x={barX + barWidth / 2}
                                    y={innerHeight + 20}
                                    textAnchor="middle"
                                    fill="rgba(255,255,255,0.6)"
                                    fontSize={13}
                                    fontFamily="'Courier New', monospace"
                                >
                                    {item.label.split("\n").map((line, li) => (
                                        <tspan
                                            key={li}
                                            x={barX + barWidth / 2}
                                            dy={li === 0 ? 0 : 16}
                                        >
                                            {line}
                                        </tspan>
                                    ))}
                                </text>
                            </g>
                        );
                    })}

                    {/* Baseline */}
                    <line
                        x1={0}
                        x2={innerWidth}
                        y1={innerHeight}
                        y2={innerHeight}
                        stroke="rgba(255,255,255,0.3)"
                        strokeWidth={1}
                    />
                </g>

                {/* SVG Defs — gradients and filters */}
                <defs>
                    <linearGradient id="grad-red" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF003C" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#FF003C" stopOpacity={0.3} />
                    </linearGradient>
                    <linearGradient id="grad-cyan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#00FFFF" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#00FFFF" stopOpacity={0.3} />
                    </linearGradient>
                    <filter id="glow">
                        <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                        <feMerge>
                            <feMergeNode in="coloredBlur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>
            </svg>
        </div>
    );
};
