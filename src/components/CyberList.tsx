import React from "react";
import { useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";

interface CyberListProps {
    items: string[];
}

/**
 * CyberList — Animated bullet point list with cyberpunk styling
 *
 * Each bullet point fades in sequentially from bottom to top.
 * Uses cyan triangle markers and large readable text.
 */
export const CyberList: React.FC<CyberListProps> = ({ items }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // Overall entry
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
                padding: "0 60px",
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
                    marginBottom: 40,
                    textShadow: "0 0 10px #00FFFF, 0 0 20px #00FFFF",
                    opacity: interpolate(frame, [0, 40], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                ▲ KEY FINDINGS
            </div>

            {/* Bullet list */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 28,
                    width: "100%",
                    maxWidth: 860,
                }}
            >
                {items.map((item, i) => {
                    // Staggered entry per item
                    const itemDelay = 40 + i * 35;
                    const itemSpring = spring({
                        frame: Math.max(0, frame - itemDelay),
                        fps,
                        config: { damping: 12, stiffness: 80, mass: 0.8 },
                    });

                    const itemOpacity = interpolate(itemSpring, [0, 1], [0, 1]);
                    const itemY = interpolate(itemSpring, [0, 1], [50, 0]);

                    // Subtle glow effect on the marker
                    const glowPulse = 1 + Math.sin((frame - itemDelay) * 0.08) * 0.3;

                    return (
                        <div
                            key={i}
                            style={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: 20,
                                opacity: itemOpacity,
                                transform: `translateY(${itemY}px)`,
                            }}
                        >
                            {/* Cyan triangle marker */}
                            <div
                                style={{
                                    color: "#00FFFF",
                                    fontSize: 26,
                                    lineHeight: 1.4,
                                    flexShrink: 0,
                                    textShadow: `0 0 ${8 * glowPulse}px #00FFFF`,
                                    marginTop: 2,
                                }}
                            >
                                ▶
                            </div>

                            {/* Bullet text */}
                            <div
                                style={{
                                    fontFamily: "'Courier New', monospace",
                                    fontSize: 32,
                                    lineHeight: 1.5,
                                    color: "#F8FAFC",
                                    letterSpacing: "0.02em",
                                    textShadow: "0 2px 8px rgba(0, 0, 0, 0.6)",
                                }}
                            >
                                {item}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Decorative bottom line */}
            <div
                style={{
                    width: "60%",
                    height: 2,
                    marginTop: 50,
                    background: "linear-gradient(90deg, transparent, #00FFFF44, transparent)",
                    opacity: interpolate(frame, [60, 100], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            />
        </div>
    );
};
