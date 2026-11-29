import { describe, it, expect } from "vitest";
import { parseYoutubeId, resolveExerciseVideo, youtubeEmbedUrl, youtubeWatchUrl } from "../youtube";

describe("parseYoutubeId", () => {
  it.each([
    ["dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12", "dQw4w9WgXcQ"],
    ["youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/live/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("%s", (input, out) => expect(parseYoutubeId(input)).toBe(out));

  it.each(["", "pas un lien", "https://vimeo.com/123", "https://youtube.com/watch?v=court"])(
    "refuse %s",
    (input) => expect(parseYoutubeId(input)).toBeNull(),
  );
});

describe("resolveExerciseVideo", () => {
  const bank = { ex1: "banqueAAAAA" };

  it("le lien propre à la séance passe devant la banque", () => {
    expect(resolveExerciseVideo({ exercise_id: "ex1", youtube_id: "seanceBBBBB" }, bank))
      .toEqual({ youtubeId: "seanceBBBBB", source: "seance" });
  });

  it("sinon la vidéo de la banque", () => {
    expect(resolveExerciseVideo({ exercise_id: "ex1" }, bank)).toEqual({ youtubeId: "banqueAAAAA", source: "banque" });
  });

  it("null sans vidéo ou hors banque", () => {
    expect(resolveExerciseVideo({ exercise_id: "ex2" }, bank)).toBeNull();
    expect(resolveExerciseVideo({ exercise_id: "" }, bank)).toBeNull();
    expect(resolveExerciseVideo({}, bank)).toBeNull();
  });
});

describe("liens", () => {
  it("lecteur sans cookies et lien YouTube", () => {
    expect(youtubeEmbedUrl("dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(youtubeWatchUrl("dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});
