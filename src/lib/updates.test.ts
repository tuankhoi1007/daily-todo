import { describe, expect, it } from "vitest";
import { updateFailureMessage, updateStatusText, updatesEnabled } from "./updates";

describe("updatesEnabled", () => {
  it("only updates a production build running inside the desktop app", () => {
    expect(updatesEnabled(true, true)).toBe(true);
    expect(updatesEnabled(false, true)).toBe(false);
    expect(updatesEnabled(true, false)).toBe(false);
  });
});

describe("update status", () => {
  it("names the download percent when the size is known", () => {
    expect(
      updateStatusText({ state: "downloading", version: "0.1.2", received: 25, total: 100 }),
    ).toBe("Đang tải bản 0.1.2… 25%");
  });

  it("turns a bad signature and a missing release into short sentences", () => {
    expect(updateFailureMessage(new Error("minisign signature invalid"))).toBe("Chữ ký bản mới không khớp.");
    expect(updateFailureMessage(new Error("404 Not Found"))).toBe(
      "Chưa có gói cập nhật trên bản phát hành mới nhất.",
    );
    expect(updateFailureMessage(new Error("network timeout"))).toBe("Không kiểm tra được bản mới.");
    expect(updateFailureMessage(new Error("nope"))).toBe("Không cập nhật được.");
  });
});
