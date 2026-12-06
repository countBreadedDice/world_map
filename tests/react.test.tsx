import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { WorldMap } from "../src/react/WorldMap.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  const currentRoot = root;
  if (currentRoot) act(() => currentRoot.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

describe("React integration", () => {
  it("mounts, updates controlled selection, and unmounts", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => {
      root!.render(<WorldMap scope={{ type: "countries", ids: ["FR", "DE"] }} selectedIds={["FR"]} />);
    });
    expect(host.querySelectorAll(".wm-country")).toHaveLength(2);
    expect(host.querySelector('[data-country-id="FR"]')?.getAttribute("data-selected")).toBe("true");
    act(() => {
      root!.render(<WorldMap scope={{ type: "countries", ids: ["FR", "DE"] }} selectedIds={["DE"]} />);
    });
    expect(host.querySelector('[data-country-id="DE"]')?.getAttribute("data-selected")).toBe("true");
  });
});
