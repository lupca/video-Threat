/**
 * DynamicScene.tsx — Scene type router
 *
 * Renders the appropriate phase component based on scene.type,
 * plus voiceover audio and SFX transition.
 */

import React from "react";
import { Audio, staticFile, useCurrentFrame } from "remotion";
import { HookPhase } from "../components/HookPhase";
import { CapabilityPhase } from "../components/CapabilityPhase";
import { InfrastructurePhase } from "../components/InfrastructurePhase";
import { CTAPhase } from "../components/CTAPhase";

export interface SceneData {
    id: string;
    type: string;
    text: string;
    audioUrl: string | null;
    durationInFrames: number;
    data: Record<string, unknown>;
}

export interface BadgeData {
    text: string;
    theme: string;
}

interface DynamicSceneProps {
    scene: SceneData;
    badge?: BadgeData;
}

/**
 * Adapts the scene data into the format expected by original phase components
 */
function buildLegacyData(scene: SceneData, badge?: BadgeData) {
    // Extract severity-like value from badge if available
    const severity = badge?.theme === "danger" ? 95 : badge?.theme === "warning" ? 70 : 50;
    return {
        metadata: { title: "Threat Report", hook: scene.text },
        severity,
        entities: (scene.data?.entities as string[]) || ["Unknown"],
        metrics: (scene.data?.metrics as Array<{
            time: string;
            losses: number;
            scans: number;
        }>) || [
                { time: "T1", losses: 5000, scans: 1200 },
                { time: "T2", losses: 20000, scans: 15000 },
            ],
        cta: scene.text,
    };
}

export const DynamicScene: React.FC<DynamicSceneProps> = ({ scene, badge }) => {
    const frame = useCurrentFrame();

    // Render the correct visual component based on scene type
    const renderVisual = () => {
        const data = buildLegacyData(scene, badge);

        switch (scene.type) {
            case "hook":
                return <HookPhase data={data} />;

            case "barchart":
            case "capability":
                // Pass scene.data directly — CapabilityPhase handles both
                // metrics and bullet_points formats internally
                return (
                    <CapabilityPhase
                        data={scene.data as any}
                    />
                );

            case "infrastructure":
                const entities = (scene.data?.entities as string[]) || data.entities;
                return <InfrastructurePhase entities={entities} />;

            case "cta":
                return <CTAPhase data={data} />;

            default:
                // Fallback: render a simple text card
                return (
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            width: "100%",
                            height: "100%",
                            padding: 60,
                        }}
                    >
                        <p
                            style={{
                                fontFamily: "'Courier New', monospace",
                                fontSize: 40,
                                color: "#00FFFF",
                                textAlign: "center",
                                lineHeight: 1.6,
                                textShadow: "0 0 20px rgba(0, 255, 255, 0.5)",
                            }}
                        >
                            {scene.text}
                        </p>
                    </div>
                );
        }
    };

    return (
        <div
            style={{
                width: "100%",
                height: "100%",
                position: "relative",
            }}
        >
            {/* Visual content */}
            {renderVisual()}

            {/* Voiceover audio (if available) */}
            {scene.audioUrl && <Audio src={scene.audioUrl} volume={1.0} />}

            {/* SFX: Glitch transition at frame 0 of each scene */}
            {frame === 0 && (
                <Audio
                    src={staticFile("sfx/glitch-transition.mp3")}
                    volume={0.5}
                />
            )}
        </div>
    );
};
