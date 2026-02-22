import React, { useMemo } from "react";
import { Sequence, Audio, staticFile, useCurrentFrame } from "remotion";
import { SafeZoneWrapper } from "./SafeZoneWrapper";
import { HookPhase } from "./components/HookPhase";
import { CapabilityPhase } from "./components/CapabilityPhase";
import { InfrastructurePhase } from "./components/InfrastructurePhase";
import { CTAPhase } from "./components/CTAPhase";
import defaultData from "./data/threatData.json";
import "./styles/glitch.css";

/**
 * InputProps schema — passed via Remotion CLI or Composition defaultProps
 */
export interface ThreatReportProps {
    metadata: { title: string; hook: string };
    severity: number;
    entities: string[];
    metrics: Array<{ time: string; losses: number; scans: number }>;
    cta: string;
    voiceovers?: {
        hook: string;
        capability: string;
        infrastructure: string;
        cta: string;
    };
    audioPaths?: {
        hook?: string;
        capability?: string;
        infrastructure?: string;
        cta?: string;
    };
}

/**
 * ThreatReportScene — Main composition orchestrating 4 narrative sequences
 *
 * Timeline (30s @ 60fps = 1800 frames):
 *   Seq 1: HookPhase          → Frame 0–240    (4s)
 *   Seq 2: CapabilityPhase    → Frame 240–840  (10s)
 *   Seq 3: InfrastructurePhase→ Frame 840–1320 (8s)
 *   Seq 4: CTAPhase           → Frame 1320–1800(8s)
 */
export const ThreatReportScene: React.FC<ThreatReportProps> = (props) => {
    const frame = useCurrentFrame();

    // props already includes defaultProps merged with inputProps by Remotion.
    // We only need to ensure types and provide fallbacks if necessary.
    const data = useMemo(() => {
        const merged = {
            ...defaultData,
            ...props,
        };
        // Log once at frame 0 to debug audio paths
        if (frame === 0) {
            console.log("ThreatReportScene Props:", JSON.stringify(merged.audioPaths, null, 2));
        }
        return merged;
    }, [props, frame]);

    const audioPaths = data.audioPaths;

    // Background ambient pulse — subtle navy breathing
    const ambientPulse = Math.sin(frame * 0.02) * 0.03;

    return (
        <SafeZoneWrapper severity={data.severity}>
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

            {/* ─── SEQUENCE 1: Hook Phase (0:00 – 0:04) ─── */}
            <Sequence from={0} durationInFrames={240} name="Hook">
                <HookPhase data={data} />
                {audioPaths?.hook && (
                    <Audio src={staticFile(audioPaths.hook)} volume={1.0} />
                )}
            </Sequence>

            {/* ─── SEQUENCE 2: Capability Phase (0:04 – 0:14) ─── */}
            <Sequence from={240} durationInFrames={600} name="Capability">
                <CapabilityPhase data={data.metrics} />
                {audioPaths?.capability && (
                    <Audio src={staticFile(audioPaths.capability)} volume={1.0} />
                )}
            </Sequence>

            {/* ─── SEQUENCE 3: Infrastructure Phase (0:14 – 0:22) ─── */}
            <Sequence from={840} durationInFrames={480} name="Infrastructure">
                <InfrastructurePhase entities={data.entities} />
                {audioPaths?.infrastructure && (
                    <Audio src={staticFile(audioPaths.infrastructure)} volume={1.0} />
                )}
            </Sequence>

            {/* ─── SEQUENCE 4: CTA Phase (0:22 – 0:30) ─── */}
            <Sequence from={1320} durationInFrames={480} name="CTA">
                <CTAPhase data={data} />
                {audioPaths?.cta && (
                    <Audio src={staticFile(audioPaths.cta)} volume={1.0} />
                )}
            </Sequence>
        </SafeZoneWrapper>
    );
};
