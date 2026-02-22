import React from "react";

/**
 * SafeZoneWrapper — enforces pixel-perfect safe zones for YouTube Shorts / TikTok
 *
 * paddingTop:    200px  → avoid YouTube Shorts title area
 * paddingBottom: 400px  → avoid subscribe button, channel name
 * paddingLeft:   100px  → avoid like/share buttons
 * paddingRight:  100px  → avoid like/share buttons
 */
export const SafeZoneWrapper: React.FC<{
  children: React.ReactNode;
  severity?: number;
}> = ({ children, severity = 0 }) => {
  const bgColor = severity > 90 ? "#000000" : "#0a0f1a";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: bgColor,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Scanline overlay */}
      <div className="scanlines" />

      {/* Safe zone content area */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          paddingTop: 200,
          paddingBottom: 400,
          paddingLeft: 100,
          paddingRight: 100,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
};
