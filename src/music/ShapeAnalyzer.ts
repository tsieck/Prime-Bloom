import { SpiralPoint } from "../types";
import { PrimeShapeDescriptor } from "./types";

const ANGULAR_BINS = 12;
const MAX_GAP_SAMPLES = 8;
const TWO_PI = Math.PI * 2;

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function hashPrimeSequence(points: SpiralPoint[]): number {
  let hash = 2166136261;

  for (const point of points) {
    hash ^= point.n;
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function countAngularClusters(contour: number[], threshold: number): number {
  const active = contour.map((value) => value >= threshold);
  if (active.every(Boolean)) return 1;
  if (active.every((value) => !value)) return 0;

  let clusters = 0;
  for (let index = 0; index < active.length; index += 1) {
    const previous = active[(index - 1 + active.length) % active.length];
    if (active[index] && !previous) clusters += 1;
  }

  return clusters;
}

function selectRepresentativePrimes(points: SpiralPoint[], count = 8): number[] {
  if (points.length <= count) return points.map((point) => point.n);

  const representatives: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const pointIndex = Math.round((index / (count - 1)) * (points.length - 1));
    representatives.push(points[pointIndex].n);
  }
  return representatives;
}

export function analyzePrimeShape(inputPoints: SpiralPoint[]): PrimeShapeDescriptor {
  const points = inputPoints.filter((point) => point.isPrime).sort((a, b) => a.n - b.n);

  if (points.length === 0) {
    return {
      signature: 0,
      primeCount: 0,
      density: 0,
      angularCentroid: 0,
      radialCentroid: 0,
      radialSpan: 0,
      entropy: 0,
      asymmetry: 0,
      clusterCount: 0,
      contour: new Array<number>(ANGULAR_BINS).fill(0),
      gapPattern: new Array<number>(MAX_GAP_SAMPLES).fill(0),
      dominantBins: [0],
      representativePrimes: [],
    };
  }

  const angularCounts = new Array<number>(ANGULAR_BINS).fill(0);
  const radii = points.map((point) => Math.hypot(point.x, point.y));
  const maxRadius = Math.max(...radii, 1);
  const minRadius = Math.min(...radii);
  let circularX = 0;
  let circularY = 0;

  points.forEach((point) => {
    const angle = Math.atan2(point.y, point.x);
    const normalizedAngle = (angle + TWO_PI) % TWO_PI;
    const bin = Math.min(ANGULAR_BINS - 1, Math.floor((normalizedAngle / TWO_PI) * ANGULAR_BINS));
    angularCounts[bin] += 1;
    circularX += Math.cos(angle);
    circularY += Math.sin(angle);
  });

  const maxBinCount = Math.max(...angularCounts, 1);
  const contour = angularCounts.map((count) => count / maxBinCount);
  const probabilities = angularCounts.map((count) => count / points.length).filter((value) => value > 0);
  const entropy =
    probabilities.length <= 1
      ? 0
      : -probabilities.reduce((sum, probability) => sum + probability * Math.log(probability), 0) /
        Math.log(ANGULAR_BINS);

  let asymmetryTotal = 0;
  for (let index = 0; index < ANGULAR_BINS / 2; index += 1) {
    asymmetryTotal += Math.abs(angularCounts[index] - angularCounts[index + ANGULAR_BINS / 2]);
  }

  const averageContour = contour.reduce((sum, value) => sum + value, 0) / contour.length;
  const dominantBins = angularCounts
    .map((count, index) => ({ count, index }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .slice(0, 4)
    .map(({ index }) => index);

  const gaps = points.slice(1).map((point, index) => point.n - points[index].n);
  const maxGap = Math.max(...gaps, 1);
  const gapPattern = new Array<number>(MAX_GAP_SAMPLES).fill(0).map((_, index) => {
    if (gaps.length === 0) return 0;
    const gapIndex = Math.round((index / Math.max(1, MAX_GAP_SAMPLES - 1)) * (gaps.length - 1));
    return gaps[gapIndex] / maxGap;
  });

  const numberSpan = Math.max(1, points[points.length - 1].n - points[0].n + 1);

  return {
    signature: hashPrimeSequence(points),
    primeCount: points.length,
    density: clamp((points.length / numberSpan) * 8),
    angularCentroid: Math.atan2(circularY, circularX),
    radialCentroid: clamp(radii.reduce((sum, radius) => sum + radius, 0) / points.length / maxRadius),
    radialSpan: clamp((maxRadius - minRadius) / maxRadius),
    entropy: clamp(entropy),
    asymmetry: clamp(asymmetryTotal / points.length),
    clusterCount: countAngularClusters(contour, averageContour * 0.72),
    contour,
    gapPattern,
    dominantBins,
    representativePrimes: selectRepresentativePrimes(points),
  };
}
