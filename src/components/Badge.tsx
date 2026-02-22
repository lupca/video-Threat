import React from "react";
import { useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

/**
 * Badge themes with cyberpunk color palette
 */
const THEME_COLORS: Record<string, { color: string; glow: string }> = {
    danger: { color: "#FF003C", glow: "rgba(255, 0, 60, 0.5)" },
    warning: { color: "#FFD700", glow: "rgba(255, 215, 0, 0.5)" },
    info: { color: "#00FFFF", glow: "rgba(0, 255, 255, 0.5)" },
    success: { color: "#00FF88", glow: "rgba(0, 255, 136, 0.5)" },
};

interface BadgeProps {
    text: string;
    theme: string;
}

/**
 * Badge — Cyberpunk-styled status indicator
 *
 * Positioned at the top of the safe zone (top: 220px, centered).
 * Animated entry with spring + glow pulse.
 */
export const Badge: React.FC<BadgeProps> = ({ text, theme }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    const colors = THEME_COLORS[theme] || THEME_COLORS.info;

    // Entry animation
    const entrySpring = spring({
        frame,
        fps,
        config: { damping: 10, stiffness: 100, mass: 0.8 },
    });

    const scale = interpolate(entrySpring, [0, 1], [0.6, 1]);
    const opacity = interpolate(entrySpring, [0, 1], [0, 1]);

    // Subtle glow pulse
    const glowIntensity = 1 + Math.sin(frame * 0.06) * 0.3;

    return (
        <div
            style={{
                position: "absolute",
                top: 220,
                left: 0,
                right: 0,
                display: "flex",
                justifyContent: "center",
                zIndex: 100,
                transform: `scale(${scale})`,
                opacity,
            }}
        >
            <div
                style={{
                    background: "rgba(0, 0, 0, 0.8)",
                    border: `2px solid ${colors.color}`,
                    borderRadius: 8,
                    padding: "10px 24px",
                    boxShadow: `0 0 ${20 * glowIntensity}px ${colors.glow}, inset 0 0 ${10 * glowIntensity}px ${colors.glow}`,
                }}
            >
                <span
                    style={{
                        fontFamily: "'Courier New', monospace",
                        fontSize: 22,
                        fontWeight: 700,
                        color: colors.color,
                        textTransform: "uppercase",
                        letterSpacing: "2px",
                        textShadow: `0 0 8px ${colors.color}`,
                    }}
                >
                    {text}
                </span>
            </div>
        </div>
    );
};
