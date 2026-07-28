import { describe, expect, it } from "vitest";
import { SpiralPoint } from "../types";
import { analyzePrimeShape } from "./ShapeAnalyzer";

function point(n: number, angle: number, radius = 10): SpiralPoint {
  return {
    n,
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
    isPrime: true,
  };
}

describe("analyzePrimeShape", () => {
  it("returns a stable empty descriptor", () => {
    const shape = analyzePrimeShape([]);

    expect(shape.primeCount).toBe(0);
    expect(shape.signature).toBe(0);
    expect(shape.contour).toHaveLength(12);
    expect(shape.gapPattern).toHaveLength(8);
  });

  it("is deterministic regardless of input ordering", () => {
    const points = [
      point(101, 0.1, 4),
      point(103, 0.8, 6),
      point(107, 2.2, 9),
      point(109, 4.7, 12),
    ];

    expect(analyzePrimeShape([...points].reverse())).toEqual(analyzePrimeShape(points));
  });

  it("distinguishes a broad constellation from a narrow ray", () => {
    const broad = Array.from({ length: 12 }, (_, index) =>
      point(101 + index * 2, (index / 12) * Math.PI * 2),
    );
    const narrow = Array.from({ length: 12 }, (_, index) =>
      point(101 + index * 2, 0.05 + index * 0.005),
    );

    const broadShape = analyzePrimeShape(broad);
    const narrowShape = analyzePrimeShape(narrow);

    expect(broadShape.entropy).toBeGreaterThan(narrowShape.entropy);
    expect(broadShape.clusterCount).toBeGreaterThanOrEqual(narrowShape.clusterCount);
    expect(broadShape.signature).toBe(narrowShape.signature);
  });
});
