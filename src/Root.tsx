import "./index.css";
import { Composition } from "remotion";
import {
  ThreatReportScene,
  ThreatReportProps,
} from "./ThreatReportScene";
import defaultData from "./data/threatData.json";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ThreatReport"
        component={ThreatReportScene}
        durationInFrames={1800}
        fps={60}
        width={1080}
        height={1920}
        defaultProps={defaultData as ThreatReportProps}
      />
    </>
  );
};
