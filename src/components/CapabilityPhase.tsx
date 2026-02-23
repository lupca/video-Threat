import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";
import * as d3 from "d3";
import { CyberList } from "./CyberList";

interface MetricData {
    time: string;
    losses: number;
    scans: number;
}

/** Flexible metric item from LLM — can have label/value/color instead of time/losses/scans */
interface FlexMetricItem {
    label: string;
    value: number;
    color: string;
}

/** Data shape from the API: either metrics array or bullet_points array */
interface CapabilityData {
    metrics?: FlexMetricItem[] | MetricData[];
    bullet_points?: string[];
}

interface CapabilityPhaseProps {
    data: CapabilityData | MetricData[];
}

/**
 * CapabilityPhase — Vertical Bar Chart Race or CyberList fallback
 *
 * If data contains metrics → renders bar chart.
 * If data contains bullet_points → renders CyberList.
 */
export const CapabilityPhase: React.FC<CapabilityPhaseProps> = ({
    data: rawData,
}) => {
    // Normalize input: could be array (legacy) or object with metrics/bullet_points
    const capData: CapabilityData = Array.isArray(rawData)
        ? { metrics: rawData }
        : rawData;

    // If bullet_points present and no metrics, render CyberList
    if (
        capData.bullet_points &&
        capData.bullet_points.length > 0 &&
        !capData.metrics?.length
    ) {
        return <CyberList items={capData.bullet_points} />;
    }

    // Empty data fallback (LLM missed both bullet_points and metrics)
    if (!capData.bullet_points?.length && !capData.metrics?.length) {
        // Render a CyberList with generic text to prevent blank screens
        return (
            <CyberList
                items={[
                    "Analyzing threat vectors...",
                    "Tracing exposure paths...",
                    "Evaluating system vulnerabilities...",
                ]}
            />
        );
    }

    // Normalize metrics to bar items
    const rawMetrics = capData.metrics || [];
    return <BarChartView metrics={rawMetrics} />;
};

// ── Helper: detect if metric is new FlexMetricItem format ──
function isFlexMetric(m: FlexMetricItem | MetricData): m is FlexMetricItem {
    return "label" in m && "value" in m;
}

/**
 * BarChartView — extracted chart rendering using D3 scales + React SVG
 */
const BarChartView: React.FC<{
    metrics: (FlexMetricItem | MetricData)[];
}> = ({ metrics }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // ── Layout constants ──
    const CHART_WIDTH = 780;
    const CHART_HEIGHT = 900;
    const MARGIN = { top: 60, right: 30, bottom: 80, left: 30 };
    const innerWidth = CHART_WIDTH - MARGIN.left - MARGIN.right;
    const innerHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;
    const TOTAL_FRAMES = 600;

    // ── Normalize all metrics into a uniform bar item shape ──
    const barItems = useMemo(() => {
        const items: Array<{
            label: string;
            value: number;
            color: string;
        }> = [];

        for (const m of metrics) {
            if (isFlexMetric(m)) {
                // New format: {label, value, color}
                items.push({
                    label: m.label,
                    value: m.value,
                    color: m.color || "#00FFFF",
                });
            } else {
                // Legacy format: {time, losses, scans}
                items.push({
                    label: `${m.time}\nLosses`,
                    value: m.losses,
                    color: "#FF003C",
                });
                items.push({
                    label: `${m.time}\nScans`,
                    value: m.scans,
                    color: "#00FFFF",
                });
            }
        }
        return items;
    }, [metrics]);

    // ── Compute max value ──
    const maxValue = useMemo(
        () => d3.max(barItems, (d) => d.value) ?? 1,
        [barItems],
    );

    // ── D3 Scales ──
    const xScale = useMemo(
        () =>
            d3
                .scaleBand()
                .domain(barItems.map((_, i) => String(i)))
                .range([0, innerWidth])
                .padding(0.15),
        [barItems, innerWidth],
    );

    const yScale = useMemo(
        () =>
            d3
                .scaleLinear()
                .domain([0, maxValue * 1.15])
                .range([innerHeight, 0]),
        [maxValue, innerHeight],
    );

    // ── Animate bars progressively ──
    const groupCount = barItems.length || 1;
    const framesPerGroup = TOTAL_FRAMES / groupCount;

    // ── Entry spring ──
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
                ▲ ESCALATION
            </div>

            <svg
                width={CHART_WIDTH}
                height={CHART_HEIGHT}
                style={{ overflow: "visible" }}
            >
                <g
                    transform={`translate(${MARGIN.left}, ${MARGIN.top})`}
                >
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
                        const groupStartFrame = i * framesPerGroup;

                        const barProgress = interpolate(
                            frame,
                            [
                                groupStartFrame,
                                groupStartFrame +
                                framesPerGroup * 0.7,
                            ],
                            [0, 1],
                            {
                                extrapolateLeft: "clamp",
                                extrapolateRight: "clamp",
                            },
                        );

                        const barSpring = spring({
                            frame: Math.max(
                                0,
                                frame - groupStartFrame,
                            ),
                            fps,
                            config: {
                                damping: 12,
                                stiffness: 80,
                            },
                        });

                        const animatedValue =
                            item.value *
                            Math.min(barProgress, barSpring);
                        const barHeight =
                            innerHeight - yScale(animatedValue);
                        const barX = xScale(String(i)) ?? 0;
                        const barWidth = xScale.bandwidth();
                        const barY = yScale(animatedValue);
                        const displayValue =
                            Math.round(animatedValue);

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

                                {/* Jumping number label */}
                                {barProgress > 0.05 && (
                                    <text
                                        x={
                                            barX +
                                            barWidth / 2
                                        }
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
                                        {d3.format(",")(
                                            displayValue,
                                        )}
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
                                    {item.label
                                        .split("\n")
                                        .map((line, li) => (
                                            <tspan
                                                key={li}
                                                x={
                                                    barX +
                                                    barWidth / 2
                                                }
                                                dy={
                                                    li === 0
                                                        ? 0
                                                        : 16
                                                }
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

                {/* SVG Defs */}
                <defs>
                    <filter id="glow">
                        <feGaussianBlur
                            stdDeviation="4"
                            result="coloredBlur"
                        />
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
