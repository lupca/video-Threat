import "./index.css";
import { Composition } from "remotion";
import {
  ThreatReportScene,
  ThreatReportProps,
} from "./ThreatReportScene";
import { ThreatTemplate } from "./remotion/ThreatTemplate";
import { SceneData } from "./remotion/DynamicScene";
import defaultData from "./data/threatData.json";

/**
 * Dynamic composition props — used by the server-side renderer
 */
interface DynamicVideoProps {
  template_type: string;
  scenes: SceneData[];
  badge?: { text: string; theme: string };
  entities?: string[];
}

/**
 * Template router — selects the correct template based on template_type
 */
const TemplateRouter: React.FC<Record<string, unknown>> = (props) => {
  const { template_type, scenes, badge } = props as unknown as DynamicVideoProps;
  switch (template_type) {
    case "ThreatReport":
    default:
      return <ThreatTemplate scenes={scenes || []} badge={badge} />;
  }
};

/**
 * Default scenes for preview in Remotion Studio
 */
const defaultScenes: SceneData[] = [
  {
    id: "s1",
    type: "hook",
    text: defaultData.metadata.hook,
    audioUrl: null,
    durationInFrames: 240,
    data: {},
  },
  {
    id: "s2",
    type: "barchart",
    text: "Thiệt hại ghi nhận đã tăng vọt lên hàng nghìn tỷ đồng.",
    audioUrl: null,
    durationInFrames: 600,
    data: {
      metrics: defaultData.metrics.map((m) => ({
        label: m.time,
        value: m.losses,
        color: "#00FFFF",
      })),
    },
  },
  {
    id: "s3",
    type: "infrastructure",
    text: "Hệ thống lây nhiễm bắt đầu từ mạng xã hội.",
    audioUrl: null,
    durationInFrames: 480,
    data: { entities: defaultData.entities },
  },
  {
    id: "s4",
    type: "cta",
    text: defaultData.cta,
    audioUrl: null,
    durationInFrames: 480,
    data: {},
  },
];

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Legacy composition — preserves existing Remotion Studio preview */}
      <Composition
        id="ThreatReport"
        component={ThreatReportScene}
        durationInFrames={1800}
        fps={60}
        width={1080}
        height={1920}
        defaultProps={defaultData as ThreatReportProps}
      />

      {/* Dynamic composition — used by the API server for rendering */}
      <Composition
        id="DynamicVideo"
        component={TemplateRouter}
        durationInFrames={1800}
        fps={60}
        width={1080}
        height={1920}
        defaultProps={{
          template_type: "ThreatReport",
          scenes: defaultScenes,
        }}
        calculateMetadata={({ props }) => {
          const p = props as unknown as DynamicVideoProps;
          const totalDuration = (p.scenes || []).reduce(
            (acc: number, s: SceneData) => acc + (s.durationInFrames || 300),
            0,
          );
          return {
            durationInFrames: totalDuration || 1800,
            fps: 60,
            width: 1080,
            height: 1920,
          };
        }}
      />
    </>
  );
};
