/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { InstallPwaPage } from "./InstallPwaPage";
import {
  initPwaInstallCapture,
  resetPwaInstallCaptureForTests,
} from "@/lib/pwa/installPrompt";

const ORIGINAL_UA = navigator.userAgent;

function setUserAgent(ua: string) {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: ua,
  });
}

describe("InstallPwaPage", () => {
  beforeEach(() => {
    resetPwaInstallCaptureForTests();
    setUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36");
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        media: "(display-mode: standalone)",
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
    Object.defineProperty(navigator, "standalone", {
      configurable: true,
      value: undefined,
    });
  });

  afterEach(() => {
    cleanup();
    setUserAgent(ORIGINAL_UA);
    resetPwaInstallCaptureForTests();
  });

  it("triggers native 1-tap prompt when beforeinstallprompt has been captured", async () => {
    initPwaInstallCapture();
    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const fakeEvent = Object.assign(new Event("beforeinstallprompt"), {
      platforms: ["web"],
      prompt: promptSpy,
      userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
    });

    render(
      <MemoryRouter>
        <InstallPwaPage />
      </MemoryRouter>,
    );

    act(() => {
      window.dispatchEvent(fakeEvent);
    });

    const btn = await screen.findByRole("button", { name: /Instalar App ahora/i });
    await act(async () => {
      fireEvent.click(btn);
    });

    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/ya está instalada/i)).toBeTruthy();
  });

  it("shows Safari 2-step instructions on iOS", () => {
    setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1");
    render(
      <MemoryRouter>
        <InstallPwaPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Cómo instalar en iPhone \/ iPad/i)).toBeTruthy();
    expect(screen.getByText(/1\. Toca Compartir/i)).toBeTruthy();
    expect(screen.getByText(/2\. Elige/i)).toBeTruthy();
  });

  it("shows already-installed message when opened in standalone mode", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        media: "(display-mode: standalone)",
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });

    render(
      <MemoryRouter>
        <InstallPwaPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/ya está instalada/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Abrir Cronos Gym/i })).toBeTruthy();
  });
});
