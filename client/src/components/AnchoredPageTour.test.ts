import { describe, expect, it } from "vitest";
import { tourPlacement } from "./AnchoredPageTour";
describe("visual tour positioning", () => {
  it("places the card below a visible target when space permits", () => expect(tourPlacement({ top: 60, bottom: 100, left: 25, right: 125 }, 1000, 800, 180)).toEqual({ top: 112, left: 25, width: 360 }));
  it("places the card above near the bottom and clamps it horizontally", () => expect(tourPlacement({ top: 680, bottom: 740, left: 950, right: 990 }, 1000, 800, 180)).toEqual({ top: 488, left: 628, width: 360 }));
  it("keeps the card in a narrow viewport when the target is unavailable", () => expect(tourPlacement(null, 320, 600, 200)).toEqual({ top: 200, left: 12, width: 296 }));
});
