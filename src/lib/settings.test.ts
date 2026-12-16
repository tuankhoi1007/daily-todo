import { describe, expect, it } from "vitest";
import {
  MAC_SHORTCUT,
  resolveShortcut,
  sanitizeSettings,
  shortcutFromKeyboard,
  shortcutProblem,
  formatShortcut,
  WINDOWS_SHORTCUT,
} from "./settings";

describe("sanitizeSettings tour", () => {
  it("folds the old Mica glass into Mờ đục and keeps the other levels", () => {
    expect(sanitizeSettings({ version: 6, material: "mica" }).material).toBe("acrylic");
    expect(sanitizeSettings({ version: 6, material: "blur" }).material).toBe("blur");
    expect(sanitizeSettings({ version: 6, material: "clear" }).material).toBe("clear");
  });

  it("shows the guide on a fresh install", () => {
    expect(sanitizeSettings(null).tourSeen).toBe(false);
  });

  it("skips the guide for someone who already used the app", () => {
    expect(sanitizeSettings({ version: 4 }).tourSeen).toBe(true);
  });

  it("keeps a saved choice after the guide exists", () => {
    expect(sanitizeSettings({ version: 5, tourSeen: true }).tourSeen).toBe(true);
    expect(sanitizeSettings({ version: 5, tourSeen: false }).tourSeen).toBe(false);
  });

  it("keeps glass until Island is chosen", () => {
    expect(sanitizeSettings(null).surface).toBe("glass");
    expect(sanitizeSettings({ version: 5 }).surface).toBe("glass");
    expect(sanitizeSettings({ version: 6, surface: "island" }).surface).toBe("island");
  });

  it("collapses expanded panels on outside click by default and respects opt-out", () => {
    expect(sanitizeSettings(null).collapseOnBlur).toBe(true);
    expect(sanitizeSettings({ version: 6, collapseOnBlur: false }).collapseOnBlur).toBe(true);
    expect(sanitizeSettings({ version: 7, collapseOnBlur: false }).collapseOnBlur).toBe(false);
  });
});

describe("sanitizeSettings dock", () => {
  it("keeps an existing side when the island edges arrive", () => {
    expect(sanitizeSettings({ version: 7, anchor: "bottom-right", edgeOffset: 0.2 })).toMatchObject({
      dock: "right",
      hinge: "end",
      edgeOffset: 0.2,
      deadlineStyle: "glass",
    });
    expect(sanitizeSettings({ version: 7, anchor: "top-left" }).dock).toBe("left");
  });

  it("keeps a saved edge and deadline style", () => {
    expect(
      sanitizeSettings({ version: 8, dock: "top", hinge: "start", edgeOffset: 0.5, deadlineStyle: "hourglass" }),
    ).toMatchObject({ dock: "top", hinge: "start", edgeOffset: 0.5, deadlineStyle: "hourglass" });
    expect(sanitizeSettings({ version: 8, dock: "nope", deadlineStyle: "candle" }).dock).toBe("left");
    expect(sanitizeSettings({ version: 8, deadlineStyle: "candle" }).deadlineStyle).toBe("glass");
  });
});

describe("sanitizeSettings edge position", () => {
  it("follows the corner until the tab is dragged somewhere", () => {
    expect(sanitizeSettings(null).edgeOffset).toBeNull();
    expect(sanitizeSettings({ version: 7, edgeOffset: 0.4 }).edgeOffset).toBe(0.4);
    expect(sanitizeSettings({ version: 7, edgeOffset: 3 }).edgeOffset).toBe(1);
    expect(sanitizeSettings({ version: 7, edgeOffset: "x" }).edgeOffset).toBeNull();
  });

  it("shows the edge line until it is turned off", () => {
    expect(sanitizeSettings(null).edgeHint).toBe(true);
    expect(sanitizeSettings({ version: 7 }).edgeHint).toBe(true);
    expect(sanitizeSettings({ version: 7, edgeHint: false }).edgeHint).toBe(false);
  });
});

describe("macOS shortcut", () => {
  it("leaves the Windows default on Ctrl+Alt+Space", () => {
    expect(resolveShortcut(WINDOWS_SHORTCUT, 5, false)).toBe(WINDOWS_SHORTCUT);
    expect(resolveShortcut(undefined, 6, false)).toBe(WINDOWS_SHORTCUT);
  });

  it("moves the old macOS default off Finder search", () => {
    expect(resolveShortcut(WINDOWS_SHORTCUT, 5, true)).toBe(MAC_SHORTCUT);
  });

  it("keeps a shortcut someone already chose", () => {
    expect(resolveShortcut("CommandOrControl+Alt+Shift+K", 5, true)).toBe("CommandOrControl+Alt+Shift+K");
    expect(resolveShortcut(WINDOWS_SHORTCUT, 6, true)).toBe(WINDOWS_SHORTCUT);
  });
});

describe("shortcutFromKeyboard", () => {
  it("keeps the letter when Option rewrites the key on macOS", () => {
    expect(
      shortcutFromKeyboard({
        key: "∂",
        code: "KeyD",
        metaKey: true,
        ctrlKey: false,
        altKey: true,
        shiftKey: true,
      }, true),
    ).toBe("CommandOrControl+Alt+Shift+D");
  });

  it("ignores a key that has no modifier", () => {
    expect(
      shortcutFromKeyboard({
        key: "d",
        code: "KeyD",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
      }),
    ).toBeNull();
  });

  const press = (key: string, code: string, mods: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>>) => ({
    key,
    code,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  });

  it("keeps Control apart from Command on macOS", () => {
    expect(shortcutFromKeyboard(press("k", "KeyK", { ctrlKey: true, altKey: true }), true)).toBe("Control+Alt+K");
    expect(formatShortcut("Control+Alt+K", true)).toBe("⌃⌥K");
    expect(formatShortcut("CommandOrControl+Control+Shift+K", true)).toBe("⌃⇧⌘K");
  });

  it("maps Ctrl and the Win key on Windows", () => {
    expect(shortcutFromKeyboard(press("k", "KeyK", { ctrlKey: true, shiftKey: true }), false)).toBe(
      "CommandOrControl+Shift+K",
    );
    expect(shortcutFromKeyboard(press("k", "KeyK", { metaKey: true, altKey: true }), false)).toBe("Super+Alt+K");
    expect(formatShortcut("CommandOrControl+Super+Alt+K", false)).toBe("Ctrl+Win+Alt+K");
  });

  it("accepts punctuation, arrows and keypad digits", () => {
    expect(shortcutFromKeyboard(press(".", "Period", { metaKey: true, altKey: true }), true)).toBe(
      "CommandOrControl+Alt+Period",
    );
    expect(shortcutFromKeyboard(press("ArrowUp", "ArrowUp", { ctrlKey: true }), false)).toBe("CommandOrControl+ArrowUp");
    expect(shortcutFromKeyboard(press("5", "Numpad5", { altKey: true }), false)).toBe("Alt+Numpad5");
    expect(formatShortcut("CommandOrControl+Alt+Period", true)).toBe("⌥⌘.");
    expect(formatShortcut("CommandOrControl+ArrowUp", false)).toBe("Ctrl+↑");
  });

  it("explains why a key press was not taken", () => {
    expect(shortcutProblem(press("Shift", "ShiftLeft", { shiftKey: true }), true)).toBeNull();
    expect(shortcutProblem(press("k", "KeyK", {}), true)).toBe("Cần giữ thêm ⌘, ⌃, ⌥ hoặc ⇧.");
    expect(shortcutProblem(press("Unidentified", "IntlRo", { metaKey: true }), true)).toMatch(/không dùng/);
    expect(shortcutProblem(press("k", "KeyK", { metaKey: true }), true)).toBeNull();
  });
});
