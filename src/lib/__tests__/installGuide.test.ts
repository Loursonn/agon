import { describe, expect, it, vi } from "vitest";
import { androidInstallSteps, iosInstallSteps, needsOtherBrowser } from "../installGuide";
import { canPromptInstall, captureInstallPrompt, promptInstall } from "../installPrompt";

const iphone = (version: string, app = `Version/${version}`) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${app} Mobile/15E148 Safari/604.1`;
const arts = (ua: string) => iosInstallSteps(ua).map((s) => s.art);

describe("guide d'installation", () => {
  it("iPhone : la première image suit la version de Safari", () => {
    expect(arts(iphone("26.1"))).toEqual(["safari-menu", "share-sheet", "add-confirm", "home-screen"]);
    expect(arts(iphone("18.6"))[0]).toBe("safari-share");
    expect(arts(iphone("", "CriOS/131.0"))[0]).toBe("browser-share");
    expect(arts(iphone("26.1").replace("iPhone;", "iPad;"))[0]).toBe("browser-share");
  });

  it("Instagram et autres : changer de navigateur d'abord", () => {
    const ua = `${iphone("18.6")} Instagram 300.0`;
    expect(needsOtherBrowser(ua)).toBe(true);
    expect(arts(ua)).toEqual(["in-app"]);
    expect(androidInstallSteps("Mozilla/5.0 (Linux; Android 14; wv) Chrome/124.0 Mobile Safari/537.36 Instagram 300")[0].art).toBe("in-app");
  });

  it("Android : installation en un geste, une seule fois par proposition", async () => {
    const target = new EventTarget();
    captureInstallPrompt(target);
    expect(await promptInstall()).toBe(false);
    const prompt = vi.fn(async () => undefined);
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "accepted" as const }) });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(canPromptInstall()).toBe(true);
    expect(await promptInstall()).toBe(true);
    expect(prompt).toHaveBeenCalledOnce();
    expect(canPromptInstall()).toBe(false);
  });
});
