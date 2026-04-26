export const appConfig = {
  appName: "늑북이런",
  offCourseThresholdMeters: 60,
  markerAnimationIntervalMs: 380,
  movingSpeedThresholdMps: 0.8,
  mapTileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  mapTileZoom: 13,
  mapCalibration: {
    offsetX: 16,
    offsetY: 64,
    scale: 1.02,
  },
  mobileMapCalibration: {
    offsetX: 0,
    offsetY: 0,
    scale: 1,
  },
  simulationSpeedMetersPerSecond: 90,
  simulationTickMs: 120,
  markerFrames: [
    {
      name: "frame-a",
      imageUrl: "./image/neukbuk1.png",
      fallbackLabel: "늑북 1",
    },
    {
      name: "frame-b",
      imageUrl: "./image/neukbuk2.png",
      fallbackLabel: "늑북 2",
    },
  ],
};
