import React from "react";
import {
    useCurrentFrame,
    useVideoConfig,
    interpolate,
    spring,
} from "remotion";
import "../styles/glitch.css";

interface ThreatData {
    metadata: { title: string; hook: string };
    severity: number;
    entities: string[];
    metrics: Array<{ time: string; losses: number; scans: number }>;
    cta: string;
}

/**
 * CTAPhase — Call-to-Action with safety green transition + loop effect
 *
 * Background transitions to Safety Green (#00FF41).
 * Final frames match frame 0's glitch appearance for seamless loop.
 */
export const CTAPhase: React.FC<{ data: ThreatData }> = ({ data }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    // Total sequence frames = 480 (8 seconds at 60fps)
    const TOTAL_FRAMES = 480;

    // ── Background transition: black → green ──
    const greenTransition = interpolate(frame, [0, 60], [0, 1], {
        extrapolateRight: "clamp",
    });

    const bgR = interpolate(greenTransition, [0, 1], [10, 0]);
    const bgG = interpolate(greenTransition, [0, 1], [15, 40]);
    const bgB = interpolate(greenTransition, [0, 1], [26, 10]);

    // ── CTA text entry ──
    const ctaSpring = spring({
        frame: Math.max(0, frame - 40),
        fps,
        config: { damping: 10, stiffness: 80, mass: 0.8 },
    });

    const ctaScale = interpolate(ctaSpring, [0, 1], [0.5, 1]);
    const ctaOpacity = interpolate(ctaSpring, [0, 1], [0, 1]);

    // ── Shield icon animation ──
    const shieldSpring = spring({
        frame: Math.max(0, frame - 20),
        fps,
        config: { damping: 8, stiffness: 120 },
    });

    // ── Pulse ring on CTA ──
    const pulseScale = 1 + Math.sin(frame * 0.08) * 0.05;

    // ── Loop effect: fade + glitch in final ~60 frames ──
    const loopFadeStart = TOTAL_FRAMES - 90;
    const loopProgress = interpolate(
        frame,
        [loopFadeStart, TOTAL_FRAMES],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
    );

    // Glitch intensity increases toward the end
    const loopGlitchActive = frame > loopFadeStart;

    // ── CTA words split for dramatic reveal ──
    const ctaWords = data.cta.split(" ");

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
                backgroundColor: `rgb(${bgR}, ${bgG}, ${bgB})`,
                transition: "background-color 0.1s",
            }}
        >
            {/* Green accent lines */}
            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 4,
                    background:
                        "linear-gradient(90deg, transparent, #00FF41, transparent)",
                    opacity: greenTransition,
                }}
            />
            <div
                style={{
                    position: "absolute",
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: 4,
                    background:
                        "linear-gradient(90deg, transparent, #00FF41, transparent)",
                    opacity: greenTransition,
                }}
            />

            {/* Shield icon */}
            <div
                style={{
                    transform: `scale(${shieldSpring})`,
                    marginBottom: 40,
                    opacity: interpolate(shieldSpring, [0, 1], [0, 1]),
                }}
            >
                <svg width={100} height={120} viewBox="0 0 100 120">
                    <path
                        d="M50 5 L90 25 L90 55 C90 85 50 115 50 115 C50 115 10 85 10 55 L10 25 Z"
                        fill="none"
                        stroke="#00FF41"
                        strokeWidth={3}
                        opacity={0.9}
                        filter="url(#shield-glow)"
                    />
                    <text
                        x={50}
                        y={65}
                        textAnchor="middle"
                        fontSize={36}
                        fill="#00FF41"
                        fontWeight={900}
                    >
                        ✓
                    </text>
                    <defs>
                        <filter id="shield-glow">
                            <feGaussianBlur stdDeviation="4" result="blur" />
                            <feMerge>
                                <feMergeNode in="blur" />
                                <feMergeNode in="SourceGraphic" />
                            </feMerge>
                        </filter>
                    </defs>
                </svg>
            </div>

            {/* CTA Heading */}
            <div
                style={{
                    transform: `scale(${ctaScale * pulseScale})`,
                    opacity: ctaOpacity,
                    padding: "0 20px",
                }}
            >
                <h1
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 48,
                        fontWeight: 900,
                        color: "#00FF41",
                        textAlign: "center",
                        lineHeight: 1.4,
                        maxWidth: 700,
                        textShadow:
                            "0 0 10px #00FF41, 0 0 20px #00FF41, 0 0 40px #00FF41",
                    }}
                >
                    {ctaWords.map((word, i) => {
                        const wordDelay = 60 + i * 6;
                        const wordSpring = spring({
                            frame: Math.max(0, frame - wordDelay),
                            fps,
                            config: { damping: 12, stiffness: 100 },
                        });
                        const wordOpacity = interpolate(wordSpring, [0, 1], [0, 1]);
                        const wordY = interpolate(wordSpring, [0, 1], [40, 0]);

                        return (
                            <span
                                key={i}
                                style={{
                                    display: "inline-block",
                                    opacity: wordOpacity,
                                    transform: `translateY(${wordY}px)`,
                                    marginRight: 14,
                                }}
                            >
                                {word}
                            </span>
                        );
                    })}
                </h1>
            </div>

            {/* Severity reminder */}
            <div
                style={{
                    marginTop: 50,
                    opacity: interpolate(frame, [120, 160], [0, 1], {
                        extrapolateRight: "clamp",
                    }),
                }}
            >
                <span
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 22,
                        color: data.severity > 90 ? "#FF003C" : "#00FFFF",
                        letterSpacing: "0.15em",
                        textShadow: `0 0 8px ${data.severity > 90 ? "#FF003C" : "#00FFFF"}`,
                    }}
                >
                    ⚠ MỨC ĐỘ NGUY HIỂM: {data.severity}/100
                </span>
            </div>

            {/* Loop Effect Overlay — fade + glitch to match frame 0 */}
            {loopGlitchActive && (
                <>
                    {/* Fade to black */}
                    <div
                        style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: "100%",
                            backgroundColor: "#000000",
                            opacity: interpolate(loopProgress, [0, 0.7, 1], [0, 0, 0.85]),
                            pointerEvents: "none",
                        }}
                    />

                    {/* Glitch flashes matching HookPhase frame 0 */}
                    <div
                        style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: "100%",
                            background:
                                frame % 8 < 3
                                    ? `rgba(255, 0, 60, ${loopProgress * 0.2})`
                                    : frame % 8 < 5
                                        ? `rgba(0, 255, 255, ${loopProgress * 0.15})`
                                        : "transparent",
                            pointerEvents: "none",
                            mixBlendMode: "screen",
                        }}
                    />

                    {/* Scan line */}
                    <div
                        style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            top: `${interpolate(loopProgress, [0, 1], [80, 0])}%`,
                            height: 3,
                            background:
                                "linear-gradient(90deg, transparent, #FF003C88, transparent)",
                            opacity: loopProgress,
                            pointerEvents: "none",
                        }}
                    />
                </>
            )}
        </div>
    );
};
