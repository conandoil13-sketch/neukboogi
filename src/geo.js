const EARTH_RADIUS_METERS = 6371000;

export function haversineMeters(pointA, pointB) {
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);
  const deltaLat = toRadians(pointB.lat - pointA.lat);
  const deltaLng = toRadians(pointB.lng - pointA.lng);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);

  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getRouteLengthMeters(points) {
  return points.slice(1).reduce((total, point, index) => {
    return total + haversineMeters(points[index], point);
  }, 0);
}

export function buildCumulativeDistances(points) {
  const cumulative = [0];

  for (let index = 1; index < points.length; index += 1) {
    cumulative[index] =
      cumulative[index - 1] + haversineMeters(points[index - 1], points[index]);
  }

  return cumulative;
}

export function findNearestPointOnRoute(routePoints, currentPoint) {
  const cumulative = buildCumulativeDistances(routePoints);
  let bestMatch = {
    distanceMeters: Number.POSITIVE_INFINITY,
    progressMeters: 0,
    progressRatio: 0,
  };

  for (let index = 0; index < routePoints.length - 1; index += 1) {
    const start = routePoints[index];
    const end = routePoints[index + 1];
    const projected = projectPointToSegment(start, end, currentPoint);
    const distanceMeters = haversineMeters(currentPoint, projected.point);
    const progressMeters =
      cumulative[index] + projected.ratio * haversineMeters(start, end);

    if (distanceMeters < bestMatch.distanceMeters) {
      bestMatch = {
        distanceMeters,
        progressMeters,
        progressRatio: progressMeters / cumulative[cumulative.length - 1],
        snappedPoint: projected.point,
      };
    }
  }

  return bestMatch;
}

function projectPointToSegment(start, end, current) {
  const latScale = 111320;
  const lngScale = 111320 * Math.cos(toRadians((start.lat + end.lat) / 2));

  const startX = start.lng * lngScale;
  const startY = start.lat * latScale;
  const endX = end.lng * lngScale;
  const endY = end.lat * latScale;
  const currentX = current.lng * lngScale;
  const currentY = current.lat * latScale;

  const dx = endX - startX;
  const dy = endY - startY;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    return { ratio: 0, point: start };
  }

  const rawRatio =
    ((currentX - startX) * dx + (currentY - startY) * dy) / lengthSquared;
  const ratio = clamp(rawRatio, 0, 1);

  return {
    ratio,
    point: {
      lat: start.lat + (end.lat - start.lat) * ratio,
      lng: start.lng + (end.lng - start.lng) * ratio,
    },
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}
