import { describe, expect, it } from "vitest";
import { levelLabel, levelMatches, parseYouTubeId } from "@/lib/lessons";

describe("parseYouTubeId", () => {
  it.each([
    ["VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://www.youtube.com/watch?v=VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://youtube.com/watch?v=VimJdZlhjyM&t=42s", "VimJdZlhjyM"],
    ["https://m.youtube.com/watch?feature=share&v=VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://youtu.be/VimJdZlhjyM?si=abc", "VimJdZlhjyM"],
    ["youtu.be/VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://www.youtube.com/embed/VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://www.youtube.com/shorts/VimJdZlhjyM", "VimJdZlhjyM"],
    ["https://www.youtube-nocookie.com/embed/VimJdZlhjyM?rel=0", "VimJdZlhjyM"],
    ["  https://youtu.be/VimJdZlhjyM  ", "VimJdZlhjyM"],
  ])("%s", (input, id) => expect(parseYouTubeId(input)).toBe(id));

  it.each(["", "hello", "https://vimeo.com/123456789", "https://www.youtube.com/watch?v=short", "https://evil.com/watch?v=VimJdZlhjyM", "https://youtube.com/channel/UC123"])(
    "rejects %s",
    (input) => expect(parseYouTubeId(input)).toBeNull(),
  );
});

describe("levels", () => {
  it("ranges cover both ends", () => {
    expect(levelMatches("A1-A2", "A1")).toBe(true);
    expect(levelMatches("A1-A2", "A2")).toBe(true);
    expect(levelMatches("A1-A2", "B1")).toBe(false);
    expect(levelMatches("B1", "B1")).toBe(true);
    expect(levelMatches("A2-B1", "A1")).toBe(false);
  });
  it("labels use an en dash", () => expect(levelLabel("A2-B1")).toBe("A2–B1"));
});
