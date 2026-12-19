import { describe, it, expect } from "vitest";
import { Suspense, isValidElement } from "react";
import { router } from "@/app/routes";
import { RequireWorld } from "@/components/app-shell/RequireWorld";

describe("chunk lazy loads — MainMenu, NewGameWizard, Dashboard", () => {
  it("MainMenu route component is wrapped with Suspense", () => {
    const route = router.routesById["/main-menu"];
    expect(route).toBeDefined();
    const comp = route.options.component;
    expect(typeof comp).toBe("function");
    if (!comp) throw new Error("route component missing");
    const result = comp({});
    expect(isValidElement(result)).toBe(true);
    expect(result.type).toBe(Suspense);
  });

  it("NewGameWizard route component is wrapped with Suspense", () => {
    const route = router.routesById["/new-game"];
    expect(route).toBeDefined();
    const comp = route.options.component;
    expect(typeof comp).toBe("function");
    if (!comp) throw new Error("route component missing");
    const result = comp({});
    expect(isValidElement(result)).toBe(true);
    expect(result.type).toBe(Suspense);
  });

  it("Dashboard route component is wrapped with RequireWorld + Suspense", () => {
    const route = router.routesById["/dashboard"];
    expect(route).toBeDefined();
    const comp = route.options.component;
    expect(typeof comp).toBe("function");
    if (!comp) throw new Error("route component missing");
    const result = comp({});
    expect(isValidElement(result)).toBe(true);
    // Dashboard is world-gated: RequireWorld restores the autosave on cold
    // boot and wraps the lazy Suspense boundary.
    expect(result.type).toBe(RequireWorld);
    const child = (result.props as { children: React.ReactElement }).children;
    expect(isValidElement(child)).toBe(true);
    expect(child.type).toBe(Suspense);
  });
});
