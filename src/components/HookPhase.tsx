import React from "react";
import {
    useCurrentFrame,
    useVideoConfig,
    spring,
    interpolate,
} from "remotion";
import "../styles/glitch.css";

interface ThreatData {
    metadata: { title: string; hook: string };
    severity: number;
    entities: string[];
    metrics: Array<{ time: string; losses: number; scans: number }>;
    cta: string;
}

export const HookPhase: React.FC<{ data: ThreatData }> = ({ data }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // Severity drives colour palette
    const isHighSeverity = data.severity > 90;
    const accentColor = isHighSeverity ? "#FF003C" : "#00FFFF";

    // ── Spring: text slams into screen ──
    const slamProgress = spring({
        frame,
        fps,
        config: { damping: 8, stiffness: 120, mass: 0.8 },
    });

    const titleScale = interpolate(slamProgress, [0, 1], [3, 1]);
    const titleOpacity = interpolate(slamProgress, [0, 1], [0, 1]);

    // ── Glitch flicker intensity (strong in first 60 frames) ──
    const glitchActive = frame < 60;
    const glitchOpacity = glitchActive
        ? interpolate(frame, [0, 30, 60], [1, 0.8, 0], { extrapolateRight: "clamp" })
        : 0;

    // ── Severity badge pulse ──
    const pulseScale = interpolate(
        Math.sin(frame * 0.3),
        [-1, 1],
        [0.95, 1.05]
    );

    // ── Title bar scan animation ──
    const scanY = interpolate(frame, [0, 240], [0, 100], {
        extrapolateRight: "clamp",
    });

    // ── Words split for kinetic entry ──
    const hookWords = data.metadata.hook.split(" ");

    return (
        <div
            style={{
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "center",
                position: "relative",
                padding: "40px",
            }}
        >
            {/* Top warning bar */}
            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 4,
                    background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)`,
                    opacity: interpolate(frame, [0, 30], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            />

            {/* Threat level badge */}
            <div
                style={{
                    marginBottom: 40,
                    padding: "8px 24px",
                    border: `2px solid ${accentColor}`,
                    borderRadius: 4,
                    transform: `scale(${pulseScale})`,
                    opacity: interpolate(frame, [20, 50], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                <span
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 24,
                        color: accentColor,
                        letterSpacing: "0.2em",
                        textTransform: "uppercase",
                    }}
                >
                    ⚠ SEVERITY: {data.severity}/100
                </span>
            </div>

            {/* Main hook text with glitch */}
            <div
                style={{
                    position: "relative",
                    transform: `scale(${titleScale})`,
                    opacity: titleOpacity,
                }}
            >
                <h1
                    className={glitchActive ? "glitch-text" : ""}
                    data-text={data.metadata.hook}
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 52,
                        fontWeight: 900,
                        color: "#FFFFFF",
                        textAlign: "center",
                        lineHeight: 1.3,
                        maxWidth: 800,
                        textShadow: isHighSeverity
                            ? "0 0 10px #FF003C, 0 0 20px #FF003C, 0 0 40px #FF003C"
                            : "0 0 10px #00FFFF, 0 0 20px #00FFFF, 0 0 40px #00FFFF",
                    }}
                >
                    {/* Kinetic word-by-word reveal */}
                    {hookWords.map((word, i) => {
                        const wordDelay = i * 4;
                        const wordSpring = spring({
                            frame: frame - wordDelay,
                            fps,
                            config: { damping: 12, stiffness: 100 },
                        });
                        const wordOpacity = interpolate(wordSpring, [0, 1], [0, 1]);
                        const wordY = interpolate(wordSpring, [0, 1], [30, 0]);

                        return (
                            <span
                                key={i}
                                style={{
                                    display: "inline-block",
                                    opacity: wordOpacity,
                                    transform: `translateY(${wordY}px)`,
                                    marginRight: 12,
                                }}
                            >
                                {word}
                            </span>
                        );
                    })}
                </h1>
            </div>

            {/* Subtitle — threat report title */}
            <div
                style={{
                    marginTop: 60,
                    opacity: interpolate(frame, [60, 100], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                <span
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 22,
                        color: "rgba(255,255,255,0.5)",
                        letterSpacing: "0.15em",
                        textTransform: "uppercase",
                    }}
                >
                    {data.metadata.title}
                </span>
            </div>

            {/* Glitch overlay flash */}
            {glitchActive && (
                <div
                    style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        height: "100%",
                        background:
                            frame % 6 < 2
                                ? `rgba(255, 0, 60, ${glitchOpacity * 0.15})`
                                : frame % 6 < 4
                                    ? `rgba(0, 255, 255, ${glitchOpacity * 0.1})`
                                    : "transparent",
                        pointerEvents: "none",
                        mixBlendMode: "screen",
                    }}
                />
            )}

            {/* Scan line sweeping down */}
            <div
                style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${scanY}%`,
                    height: 2,
                    background: `linear-gradient(90deg, transparent, ${accentColor}88, transparent)`,
                    opacity: 0.6,
                    pointerEvents: "none",
                }}
            />
        </div>
    );
};
