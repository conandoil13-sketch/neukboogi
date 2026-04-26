import { appConfig } from "./config.js";
import { fixedCourse } from "./course.js";
import { findNearestPointOnRoute, getRouteLengthMeters, haversineMeters } from "./geo.js";

const elements = {
  courseDistance: document.querySelector("#courseDistance"),
  runState: document.querySelector("#runState"),
  deviationState: document.querySelector("#deviationState"),
  progressValue: document.querySelector("#progressValue"),
  paceHint: document.querySelector("#paceHint"),
  locationSummary: document.querySelector("#locationSummary"),
  routeGuardSummary: document.querySelector("#routeGuardSummary"),
  mapMessage: document.querySelector("#mapMessage"),
  startTrackingButton: document.querySelector("#startTrackingButton"),
  startSimulationButton: document.querySelector("#startSimulationButton"),
};

const totalDistanceMeters = getRouteLengthMeters(fixedCourse.points);
const cumulativeDistances = buildCumulativeDistances(fixedCourse.points);
const routeLatLngs = fixedCourse.points.map((point) => [point.lat, point.lng]);

elements.courseDistance.textContent = `약 ${formatDistance(totalDistanceMeters)} 고정 코스`;

const mapState = {
  map: null,
  routeLine: null,
  snapLine: null,
  runnerMarker: null,
  runnerElement: null,
  runnerImage: null,
  runnerFallback: null,
  startLabel: null,
  endLabel: null,
  trackingId: null,
  simulationTimerId: null,
  simulationProgressMeters: 0,
  animationTimerId: null,
  currentFrameIndex: 0,
  isMoving: false,
  currentDisplayPoint: null,
  currentDisplayTargetPoint: null,
};

init();

function init() {
  if (!window.L) {
    elements.runState.textContent = "지도 로딩 실패";
    setMessage("Leaflet 지도를 불러오지 못했습니다. 네트워크를 확인해 주세요.");
    return;
  }

  renderMap();
  setMessage("고정 코스를 표시했습니다. 러닝 시작 또는 시뮬레이션으로 코스를 확인할 수 있습니다.");
}

function renderMap() {
  const map = window.L.map("map", {
    zoomControl: false,
    attributionControl: true,
    preferCanvas: true,
  });

  window.L.tileLayer(appConfig.mapTileUrl, {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);

  mapState.routeLine = window.L.polyline(routeLatLngs, {
    color: "#d14c1f",
    weight: 8,
    opacity: 0.96,
    lineCap: "round",
    lineJoin: "round",
  }).addTo(map);

  mapState.snapLine = window.L.polyline([], {
    color: "rgba(31, 29, 26, 0.55)",
    weight: 4,
    opacity: 0.8,
    dashArray: "10 10",
  }).addTo(map);

  const startPoint = fixedCourse.points[0];
  const endPoint = fixedCourse.points[fixedCourse.points.length - 1];

  mapState.startLabel = window.L.marker([startPoint.lat, startPoint.lng], {
    interactive: false,
    icon: window.L.divIcon({
      className: "course-station-marker",
      html: '<span class="course-station-label">합정역</span>',
      iconSize: [90, 40],
      iconAnchor: [10, 12],
    }),
  }).addTo(map);

  mapState.endLabel = window.L.marker([endPoint.lat, endPoint.lng], {
    interactive: false,
    icon: window.L.divIcon({
      className: "course-station-marker",
      html: '<span class="course-station-label">삼성역</span>',
      iconSize: [90, 40],
      iconAnchor: [45, 10],
    }),
  }).addTo(map);

  map.fitBounds(mapState.routeLine.getBounds(), {
    padding: [36, 36],
  });

  mapState.map = map;
}

elements.startTrackingButton.addEventListener("click", () => {
  if (!mapState.map) {
    setMessage("지도가 아직 준비되지 않았습니다.");
    return;
  }

  if (!navigator.geolocation) {
    setMessage("이 브라우저는 Geolocation을 지원하지 않습니다.");
    return;
  }

  if (mapState.trackingId !== null) {
    setMessage("이미 GPS 추적 중입니다.");
    return;
  }

  if (mapState.simulationTimerId !== null) {
    stopSimulation();
  }

  elements.runState.textContent = "러닝 중";
  setMessage("GPS 추적을 시작했습니다. 위치 권한을 허용해 주세요.");

  mapState.trackingId = navigator.geolocation.watchPosition(
    (position) => updateUserPosition(position.coords),
    (error) => handleLocationError(error),
    {
      enableHighAccuracy: true,
      maximumAge: 1000,
      timeout: 10000,
    },
  );
});

elements.startSimulationButton.addEventListener("click", () => {
  if (!mapState.map) {
    setMessage("지도가 아직 준비되지 않았습니다.");
    return;
  }

  if (mapState.trackingId !== null) {
    setMessage("GPS 추적 중에는 시뮬레이션을 시작할 수 없습니다.");
    return;
  }

  if (mapState.simulationTimerId !== null) {
    stopSimulation();
    return;
  }

  startSimulation();
});

function updateUserPosition(coords) {
  const currentPoint = {
    lat: coords.latitude,
    lng: coords.longitude,
  };
  const nearest = findNearestPointOnRoute(fixedCourse.points, currentPoint);
  const speedMps = getSpeedFromCoords(coords);
  const isOffCourse = nearest.distanceMeters > appConfig.offCourseThresholdMeters;
  const progressPercent = Math.min(nearest.progressRatio * 100, 100);

  placeRunnerMarker(currentPoint);
  syncRunnerAnimation(speedMps >= appConfig.movingSpeedThresholdMps);
  updateRunnerHeading(currentPoint, nearest.snappedPoint);

  mapState.snapLine.setLatLngs([
    [currentPoint.lat, currentPoint.lng],
    [nearest.snappedPoint.lat, nearest.snappedPoint.lng],
  ]);

  mapState.currentDisplayPoint = currentPoint;
  mapState.currentDisplayTargetPoint = nearest.snappedPoint;

  elements.progressValue.textContent = `${progressPercent.toFixed(1)}%`;
  elements.paceHint.textContent = `코스 기준 ${formatDistance(nearest.progressMeters)} 진행`;
  elements.locationSummary.textContent =
    `현재 위치 ${currentPoint.lat.toFixed(5)}, ${currentPoint.lng.toFixed(5)} / ` +
    `GPS 정확도 약 ${Math.round(coords.accuracy)}m / 속도 ${speedMps.toFixed(1)}m/s`;
  elements.deviationState.textContent = isOffCourse
    ? `경로 이탈 (${Math.round(nearest.distanceMeters)}m 벗어남)`
    : `경로 유지 (${Math.round(nearest.distanceMeters)}m 오차)`;
  elements.routeGuardSummary.textContent = isOffCourse
    ? "기준 코스에서 벗어났습니다. 고정 경로 복귀가 필요합니다."
    : "고정 코스를 따라 러닝 중입니다.";
  elements.runState.textContent = isOffCourse ? "경로 이탈" : "정상 진행";

  const remainingMeters = Math.max(totalDistanceMeters - nearest.progressMeters, 0);
  setMessage(
    `남은 거리 ${formatDistance(remainingMeters)}. ${
      isOffCourse ? "고정 코스로 복귀해 주세요." : "현재 코스를 잘 따라가고 있어요."
    }`,
  );
}

function startSimulation() {
  mapState.simulationProgressMeters = 0;
  elements.startSimulationButton.textContent = "시뮬레이션 중지";
  elements.runState.textContent = "시뮬레이션";
  setMessage("GPS 없이 늑대거북이가 고정 코스를 따라 달립니다.");

  updateSimulationFrame();

  mapState.simulationTimerId = window.setInterval(() => {
    mapState.simulationProgressMeters +=
      appConfig.simulationSpeedMetersPerSecond *
      (appConfig.simulationTickMs / 1000);

    if (mapState.simulationProgressMeters >= totalDistanceMeters) {
      mapState.simulationProgressMeters = totalDistanceMeters;
      updateSimulationFrame();
      stopSimulation(true);
      return;
    }

    updateSimulationFrame();
  }, appConfig.simulationTickMs);
}

function stopSimulation(completed = false) {
  if (mapState.simulationTimerId !== null) {
    window.clearInterval(mapState.simulationTimerId);
    mapState.simulationTimerId = null;
  }

  syncRunnerAnimation(false);
  elements.startSimulationButton.textContent = "시뮬레이션";

  if (completed) {
    elements.runState.textContent = "시뮬레이션 완료";
    setMessage("늑대거북이가 삼성역에 도착했습니다.");
    return;
  }

  elements.runState.textContent = "대기 중";
  setMessage("시뮬레이션을 멈췄습니다.");
}

function updateSimulationFrame() {
  const point = getPointAtProgress(mapState.simulationProgressMeters);
  const nextPoint = getPointAtProgress(
    Math.min(
      mapState.simulationProgressMeters + appConfig.simulationSpeedMetersPerSecond,
      totalDistanceMeters,
    ),
  );
  const progressPercent = Math.min(
    (mapState.simulationProgressMeters / totalDistanceMeters) * 100,
    100,
  );

  placeRunnerMarker(point);
  syncRunnerAnimation(true);
  updateRunnerHeading(point, nextPoint);
  mapState.snapLine.setLatLngs([
    [point.lat, point.lng],
    [nextPoint.lat, nextPoint.lng],
  ]);

  mapState.currentDisplayPoint = point;
  mapState.currentDisplayTargetPoint = nextPoint;

  elements.progressValue.textContent = `${progressPercent.toFixed(1)}%`;
  elements.paceHint.textContent =
    `코스 기준 ${formatDistance(mapState.simulationProgressMeters)} 진행`;
  elements.locationSummary.textContent =
    `시뮬레이션 위치 ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)} / ` +
    `속도 ${appConfig.simulationSpeedMetersPerSecond.toFixed(1)}m/s`;
  elements.deviationState.textContent = "경로 유지 (시뮬레이션)";
  elements.routeGuardSummary.textContent =
    "GPS 없이 고정 코스를 따라 달리는 데모 모드입니다.";
}

function placeRunnerMarker(point) {
  if (!mapState.runnerMarker) {
    createRunnerMarker(point);
    return;
  }

  mapState.runnerMarker.setLatLng([point.lat, point.lng]);
}

function createRunnerMarker(point) {
  const markerElement = document.createElement("div");
  markerElement.className = "runner-marker";
  markerElement.dataset.frame = String(mapState.currentFrameIndex);
  markerElement.innerHTML = `
    <div class="runner-badge">늑대거북이</div>
    <div class="runner-sprite">
      <img class="runner-sprite-image" alt="늑대거북이 마커" />
      <span class="runner-sprite-fallback"></span>
    </div>
  `;

  mapState.runnerElement = markerElement;
  mapState.runnerImage = markerElement.querySelector(".runner-sprite-image");
  mapState.runnerFallback = markerElement.querySelector(".runner-sprite-fallback");
  updateRunnerFrame(0);

  mapState.runnerMarker = window.L.marker([point.lat, point.lng], {
    interactive: false,
    icon: window.L.divIcon({
      className: "runner-marker-icon",
      html: markerElement,
      iconSize: [74, 74],
      iconAnchor: [37, 37],
    }),
  }).addTo(mapState.map);
}

function syncRunnerAnimation(isMoving) {
  if (mapState.isMoving === isMoving && (isMoving ? mapState.animationTimerId : true)) {
    return;
  }

  mapState.isMoving = isMoving;
  mapState.runnerElement?.classList.toggle("is-moving", isMoving);

  if (mapState.animationTimerId) {
    window.clearInterval(mapState.animationTimerId);
    mapState.animationTimerId = null;
  }

  if (!isMoving) {
    mapState.currentFrameIndex = 0;
    updateRunnerFrame(0);
    return;
  }

  mapState.animationTimerId = window.setInterval(() => {
    mapState.currentFrameIndex =
      (mapState.currentFrameIndex + 1) % appConfig.markerFrames.length;
    updateRunnerFrame(mapState.currentFrameIndex);
  }, appConfig.markerAnimationIntervalMs);
}

function updateRunnerFrame(frameIndex) {
  const frame = appConfig.markerFrames[frameIndex];

  if (!frame || !mapState.runnerElement) {
    return;
  }

  mapState.runnerElement.dataset.frame = String(frameIndex);

  if (frame.imageUrl) {
    mapState.runnerImage.src = frame.imageUrl;
    mapState.runnerImage.style.display = "block";
    mapState.runnerFallback.style.display = "none";
  } else {
    mapState.runnerImage.removeAttribute("src");
    mapState.runnerImage.style.display = "none";
    mapState.runnerFallback.style.display = "grid";
    mapState.runnerFallback.textContent = frame.fallbackLabel;
  }
}

function updateRunnerHeading(currentPoint, nextPoint) {
  if (!mapState.runnerElement) {
    return;
  }

  const deltaLat = nextPoint.lat - currentPoint.lat;
  const deltaLng = nextPoint.lng - currentPoint.lng;

  if (Math.abs(deltaLat) < 0.000001 && Math.abs(deltaLng) < 0.000001) {
    return;
  }

  const angle = (Math.atan2(deltaLat, deltaLng) * 180) / Math.PI + 118;
  mapState.runnerElement.style.setProperty("--runner-angle", `${angle}deg`);
}

function handleLocationError(error) {
  const errorMap = {
    1: "위치 권한이 거부되었습니다.",
    2: "위치를 확인할 수 없습니다.",
    3: "위치 요청 시간이 초과되었습니다.",
  };

  const message = errorMap[error.code] ?? "알 수 없는 GPS 오류가 발생했습니다.";
  elements.runState.textContent = "추적 실패";
  setMessage(message);
}

function getSpeedFromCoords(coords) {
  if (typeof coords.speed === "number" && Number.isFinite(coords.speed) && coords.speed > 0) {
    return coords.speed;
  }

  return 0;
}

function buildCumulativeDistances(points) {
  const cumulative = [0];

  for (let index = 1; index < points.length; index += 1) {
    cumulative[index] =
      cumulative[index - 1] + haversineMeters(points[index - 1], points[index]);
  }

  return cumulative;
}

function getPointAtProgress(progressMeters) {
  if (progressMeters <= 0) {
    return fixedCourse.points[0];
  }

  if (progressMeters >= totalDistanceMeters) {
    return fixedCourse.points[fixedCourse.points.length - 1];
  }

  for (let index = 0; index < cumulativeDistances.length - 1; index += 1) {
    const startDistance = cumulativeDistances[index];
    const endDistance = cumulativeDistances[index + 1];

    if (progressMeters <= endDistance) {
      const segmentLength = Math.max(endDistance - startDistance, 1);
      const ratio = (progressMeters - startDistance) / segmentLength;
      const start = fixedCourse.points[index];
      const end = fixedCourse.points[index + 1];

      return {
        lat: start.lat + (end.lat - start.lat) * ratio,
        lng: start.lng + (end.lng - start.lng) * ratio,
      };
    }
  }

  return fixedCourse.points[fixedCourse.points.length - 1];
}

function formatDistance(distanceMeters) {
  if (distanceMeters >= 1000) {
    return `${(distanceMeters / 1000).toFixed(1)}km`;
  }

  return `${Math.round(distanceMeters)}m`;
}

function setMessage(message) {
  elements.mapMessage.textContent = message;
}
