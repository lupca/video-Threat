/**
 * ThreatTemplate.tsx — Dynamic Sequence Composer
 *
 * Reads scenes array from inputProps and maps them into
 * a dynamic chain of <Sequence> components.
 * Includes BGM loop, Badge overlay, and per-scene audio via DynamicScene.
 */

import React, { useMemo } from "react";
import { Sequence, Audio, staticFile, useCurrentFrame } from "remotion";
import { SafeZoneWrapper } from "../SafeZoneWrapper";
import { DynamicScene, SceneData, BadgeData } from "./DynamicScene";
import { Badge } from "../components/Badge";

interface ThreatTemplateProps {
    scenes: SceneData[];
    badge?: BadgeData;
}

export const ThreatTemplate: React.FC<ThreatTemplateProps> = ({ scenes, badge }) => {
    const frame = useCurrentFrame();

    // Calculate cumulative `from` values for each scene
    const sequenceLayout = useMemo(() => {
        let accumulator = 0;
        return scenes.map((scene) => {
            const from = accumulator;
            const duration = scene.durationInFrames || 300;
            accumulator += duration;
            return { scene, from, duration };
        });
    }, [scenes]);

    // Background ambient pulse — subtle navy breathing
    const ambientPulse = Math.sin(frame * 0.02) * 0.03;

    return (
        <SafeZoneWrapper severity={50}>
            {/* Background ambient layer */}
            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100%",
                    background: `radial-gradient(ellipse at 50% 50%, rgba(0,255,255,${0.03 + ambientPulse}) 0%, transparent 70%)`,
                    pointerEvents: "none",
                    zIndex: 0,
                }}
            />

            {/* BGM: Cyberpunk background music loop */}
            <Audio src={staticFile("bgm/bgm-cyberpunk.mp3")} volume={0.15} loop />

            {/* Badge overlay — persists across all scenes */}
            {badge && <Badge text={badge.text} theme={badge.theme} />}

            {/* Dynamic Sequences from scenes array */}
            {sequenceLayout.map(({ scene, from, duration }, index) => (
                <Sequence
                    key={scene.id}
                    from={from}
                    durationInFrames={duration}
                    name={`Scene-${index + 1}-${scene.type}`}
                >
                    <DynamicScene scene={scene} badge={badge} />
                </Sequence>
            ))}
        </SafeZoneWrapper>
    );
};
