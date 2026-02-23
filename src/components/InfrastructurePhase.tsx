import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";

interface InfrastructurePhaseProps {
    entities: string[];
}

interface NodeData {
    id: string;
    x: number;
    y: number;
    color: string;
    size: number;
}

interface EdgeData {
    source: number;
    target: number;
}

/**
 * InfrastructurePhase — Animated network graph (Force-directed style)
 *
 * Uses pure SVG + Remotion animation (no ECharts dependency for rendering reliability).
 * Nodes appear sequentially with staggered timing. Edges animate as "beams".
 */
export const InfrastructurePhase: React.FC<InfrastructurePhaseProps> = ({
    entities,
}) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // ── Layout ──
    const WIDTH = 880;
    const HEIGHT = 1000;
    const CENTER_X = WIDTH / 2;
    const CENTER_Y = HEIGHT / 2;

    // Total sequence frames = 480 (8 seconds at 60fps)
    const TOTAL_FRAMES = 480;

    // ── Generate node positions in a radial layout ──
    const nodes: NodeData[] = useMemo(() => {
        const n = entities.length;
        const radius = 250;
        const colors = ["#FF003C", "#00FFFF", "#FFD700", "#FF6B35"];
        const sizes = [35, 28, 28, 22];

        return entities.map((entity, i) => {
            const angle = (2 * Math.PI * i) / n - Math.PI / 2;
            return {
                id: entity,
                x: CENTER_X + radius * Math.cos(angle),
                y: CENTER_Y + radius * Math.sin(angle),
                color: colors[i % colors.length],
                size: sizes[i % sizes.length],
            };
        });
    }, [entities, CENTER_X, CENTER_Y]);

    // ── Generate edges (fully connected mesh) ──
    const edges: EdgeData[] = useMemo(() => {
        const e: EdgeData[] = [];
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                e.push({ source: i, target: j });
            }
        }
        return e;
    }, [nodes]);

    // ── Staggered timing ──
    const framesPerNode = TOTAL_FRAMES / (nodes.length + 2);

    // Entry animation
    const entryOpacity = interpolate(frame, [0, 20], [0, 1], {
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
                    color: "#FF003C",
                    letterSpacing: "0.15em",
                    textTransform: "uppercase",
                    marginBottom: 20,
                    textShadow: "0 0 10px #FF003C, 0 0 20px #FF003C",
                    opacity: interpolate(frame, [0, 40], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                ◆ Infection infrastructure
            </div>

            <svg width={WIDTH} height={HEIGHT} style={{ overflow: "visible" }}>
                <defs>
                    {/* Glow filter */}
                    <filter id="node-glow" x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="6" result="blur" />
                        <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>

                    {/* Edge glow filter */}
                    <filter id="edge-glow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>

                    {/* Particle gradient */}
                    <radialGradient id="particle-grad">
                        <stop offset="0%" stopColor="#00FFFF" stopOpacity={1} />
                        <stop offset="100%" stopColor="#00FFFF" stopOpacity={0} />
                    </radialGradient>
                </defs>

                {/* Background grid */}
                {Array.from({ length: 20 }).map((_, i) => (
                    <React.Fragment key={`grid-${i}`}>
                        <line
                            x1={i * (WIDTH / 20)}
                            y1={0}
                            x2={i * (WIDTH / 20)}
                            y2={HEIGHT}
                            stroke="rgba(0,255,255,0.04)"
                            strokeWidth={0.5}
                        />
                        <line
                            x1={0}
                            y1={i * (HEIGHT / 20)}
                            x2={WIDTH}
                            y2={i * (HEIGHT / 20)}
                            stroke="rgba(0,255,255,0.04)"
                            strokeWidth={0.5}
                        />
                    </React.Fragment>
                ))}

                {/* Edges — animate as beams */}
                {edges.map((edge, i) => {
                    const edgeDelay =
                        Math.max(edge.source, edge.target) * framesPerNode + 30;
                    const edgeProgress = interpolate(
                        frame,
                        [edgeDelay, edgeDelay + 40],
                        [0, 1],
                        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
                    );

                    if (edgeProgress <= 0) return null;

                    const src = nodes[edge.source];
                    const tgt = nodes[edge.target];

                    // Beam animation: draw partial line
                    const currentX = interpolate(edgeProgress, [0, 1], [src.x, tgt.x]);
                    const currentY = interpolate(edgeProgress, [0, 1], [src.y, tgt.y]);

                    // Pulse effect on completed edges
                    const pulseOpacity =
                        edgeProgress >= 1
                            ? interpolate(
                                Math.sin(frame * 0.08 + i),
                                [-1, 1],
                                [0.15, 0.4]
                            )
                            : 0.5;

                    return (
                        <g key={`edge-${i}`} filter="url(#edge-glow)">
                            {/* Main beam */}
                            <line
                                x1={src.x}
                                y1={src.y}
                                x2={currentX}
                                y2={currentY}
                                stroke={
                                    edge.source === 0 || edge.target === 0
                                        ? "#FF003C"
                                        : "#00FFFF"
                                }
                                strokeWidth={1.5}
                                opacity={pulseOpacity}
                            />

                            {/* Beam tip particle */}
                            {edgeProgress < 1 && (
                                <circle
                                    cx={currentX}
                                    cy={currentY}
                                    r={4}
                                    fill="url(#particle-grad)"
                                    opacity={0.9}
                                />
                            )}
                        </g>
                    );
                })}

                {/* Nodes */}
                {nodes.map((node, i) => {
                    const nodeDelay = i * framesPerNode;

                    const nodeSpring = spring({
                        frame: Math.max(0, frame - nodeDelay),
                        fps,
                        config: { damping: 10, stiffness: 100, mass: 0.6 },
                    });

                    const nodeScale = interpolate(nodeSpring, [0, 1], [0, 1]);
                    const nodeOpacity = interpolate(nodeSpring, [0, 1], [0, 1]);

                    // Floating animation
                    const floatY = Math.sin(frame * 0.05 + i * 1.5) * 4;
                    const floatX = Math.cos(frame * 0.03 + i * 2) * 3;

                    // Ring pulse
                    const ringScale =
                        nodeSpring >= 0.9
                            ? 1 + Math.sin(frame * 0.1 + i) * 0.15
                            : nodeScale;

                    return (
                        <g
                            key={`node-${i}`}
                            transform={`translate(${node.x + floatX}, ${node.y + floatY})`}
                            opacity={nodeOpacity}
                        >
                            {/* Outer ring pulse */}
                            <circle
                                r={node.size * ringScale * 1.6}
                                fill="none"
                                stroke={node.color}
                                strokeWidth={1}
                                opacity={0.2}
                            />

                            {/* Node glow */}
                            <circle
                                r={node.size * nodeScale}
                                fill={node.color}
                                opacity={0.15}
                                filter="url(#node-glow)"
                            />

                            {/* Main node */}
                            <circle
                                r={node.size * nodeScale * 0.7}
                                fill={node.color}
                                opacity={0.9}
                                stroke={node.color}
                                strokeWidth={2}
                            />

                            {/* Inner bright core */}
                            <circle
                                r={node.size * nodeScale * 0.25}
                                fill="#FFFFFF"
                                opacity={0.8}
                            />

                            {/* Label */}
                            <text
                                y={node.size + 22}
                                textAnchor="middle"
                                fill={node.color}
                                fontSize={24}
                                fontWeight={700}
                                fontFamily="'Courier New', monospace"
                                style={{
                                    textShadow: `0 0 6px ${node.color}`,
                                }}
                            >
                                {node.id}
                            </text>
                        </g>
                    );
                })}

                {/* Center "INFECTION" label */}
                <text
                    x={CENTER_X}
                    y={CENTER_Y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="rgba(255,255,255,0.15)"
                    fontSize={48}
                    fontWeight={900}
                    fontFamily="'Courier New', monospace"
                    letterSpacing="0.2em"
                    style={{
                        opacity: interpolate(frame, [60, 100], [0, 0.15], {
                            extrapolateRight: "clamp",
                        }),
                    }}
                >
                    INFECTED
                </text>
            </svg>
        </div>
    );
};
