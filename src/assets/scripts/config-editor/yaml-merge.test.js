import { describe, expect, it } from "vitest";
import { mergePendingCode, mergeYamlSources } from "./yaml-merge.js";

const base = "lang: en\nlimits:\n  claims: 10\n  members: 5\n  allies: 3\nprefix: '[K]'\n";

describe("setting by setting merge", () => {
  it("combines edits to neighbouring settings without asking", () => {
    const merge = mergeYamlSources(
      base,
      base.replace("claims: 10", "claims: 40"),
      base.replace("members: 5", "members: 8").replace("lang: en", "lang: de")
    );

    expect(merge.conflicts).toEqual([]);
    expect(merge.resolve([])).toBe("lang: de\nlimits:\n  claims: 40\n  members: 8\n  allies: 3\nprefix: '[K]'\n");
  });

  it("asks only about the setting both sides changed and keeps every other edit whichever side wins", () => {
    const merge = mergeYamlSources(
      base,
      base.replace("claims: 10", "claims: 40").replace("members: 5", "members: 6"),
      base.replace("claims: 10", "claims: 25").replace("prefix: '[K]'", "prefix: '[S]'")
    );

    expect(merge.conflicts).toMatchObject([{ paths: [["limits", "claims"]], yours: "claims: 40", server: "claims: 25" }]);
    expect(merge.resolve(["yours"])).toBe("lang: en\nlimits:\n  claims: 40\n  members: 6\n  allies: 3\nprefix: '[S]'\n");
    expect(merge.resolve(["server"])).toBe("lang: en\nlimits:\n  claims: 25\n  members: 6\n  allies: 3\nprefix: '[S]'\n");
  });

  it("never writes the same new setting twice when both sides added it in different places", () => {
    const merge = mergeYamlSources(base, `new: 1\n${base}`, `${base}new: 2\n`);

    expect(merge.conflicts).toMatchObject([{ paths: [["new"]], yours: "new: 1", server: "new: 2" }]);
    expect(merge.resolve(["yours"])).toBe(`new: 1\n${base}`);
    expect(merge.resolve(["server"])).toBe(`${base}new: 2\n`);

    const same = mergeYamlSources(base, `new: 1\n${base}`, `${base}new: 1\n`);
    expect(same.conflicts).toEqual([]);
    expect(same.resolve([])).toBe(`${base}new: 1\n`);
  });

  it("does not move an added setting into another section when its own section was removed", () => {
    const sections = "first:\n  a: 1\nsecond:\n  b: 1\nlast: 1\n";
    const merge = mergeYamlSources(
      sections,
      "first:\n  a: 1\nlast: 1\n",
      "first:\n  a: 1\nsecond:\n  b: 1\n  c: 2\nlast: 1\n"
    );

    expect(merge.conflicts).toHaveLength(1);
    expect(merge.resolve(["yours"])).toBe("first:\n  a: 1\nlast: 1\n");
    expect(merge.resolve(["server"])).toBe("first:\n  a: 1\nsecond:\n  b: 1\n  c: 2\nlast: 1\n");
  });

  it("treats a list or text block as one value instead of mixing lines from both sides", () => {
    const lore = "lore:\n  - one\n  - two\n  - three\ntext: |\n  a\n  b\n  c\n";
    const merge = mergeYamlSources(
      lore,
      lore.replace("- one", "- mine").replace("  a\n", "  mine\n"),
      lore.replace("- three", "- server").replace("  c\n", "  server\n")
    );

    expect(merge.conflicts.map((conflict) => conflict.paths)).toEqual([[["lore"]], [["text"]]]);
    expect(merge.resolve(["yours", "server"])).toBe(
      "lore:\n  - mine\n  - two\n  - three\ntext: |\n  a\n  b\n  server\n"
    );
  });

  it("returns the exact edited text when only one side changed anything", () => {
    const edited = "# note\nlang: fr\n\nlimits:\n  members: 5\n  allies: 3\n  extra: [1, 2]\nprefix: '[K]'";

    expect(mergeYamlSources(base, edited, base).resolve([])).toBe(edited);
    expect(mergeYamlSources(base, base, edited).resolve([])).toBe(edited);
    expect(mergeYamlSources(base.replaceAll("\n", "\r\n"), base, edited).resolve([])).toBe(edited);
  });

  it("does not combine edits that leave an alias without its anchor", () => {
    const shared = "first: &old 1\nlang: en\nsecond: *old\nprefix: '[K]'\n";

    expect(mergeYamlSources(shared, shared.replaceAll("old", "new"), `${shared}third: *old\n`)).toBeNull();
    expect(mergeYamlSources(shared, shared.replace("lang: en", "lang: de"), `${shared}third: *old\n`).conflicts).toEqual([]);
  });

  it("gives up on versions that share too little to line up", () => {
    const large = (name) => Array.from({ length: 1_500 }, (_, index) => `${name}-${index}: 1`).join("\n");

    expect(mergeYamlSources(large("a"), large("b"), large("c"))).toBeNull();
  });

  it("merges independent additions at the same line and keeps child keys inside their section", () => {
    const sameTop = mergeYamlSources(base, `a: 1\n${base}`, `b: 1\n${base}`);
    expect(sameTop.conflicts).toEqual([]);
    expect(sameTop.resolve([])).toBe(`a: 1\nb: 1\n${base}`);

    const childAndTop = mergeYamlSources(
      base,
      base.replace("prefix:", "  extra: 1\nprefix:"),
      base.replace("prefix:", "top: 2\nprefix:")
    );
    expect(childAndTop.conflicts).toEqual([]);
    expect(childAndTop.resolve([])).toBe("lang: en\nlimits:\n  claims: 10\n  members: 5\n  allies: 3\n  extra: 1\ntop: 2\nprefix: '[K]'\n");

    const sameKey = mergeYamlSources(base, `a: 1\n${base}`, `a: 2\n${base}`);
    expect(sameKey.conflicts).toMatchObject([{ paths: [["a"]], yours: "a: 1", server: "a: 2" }]);
  });

  it("conflicts when an annotation is added above a setting the server deletes", () => {
    const siblings = "first: 1\nsecond: 2\n";
    const merge = mergeYamlSources(siblings, "# [Final]\nfirst: 1\nsecond: 2\n", "second: 2\n");

    expect(merge.conflicts).toMatchObject([{ paths: [["first"]] }]);
    expect(merge.resolve(["yours"])).toBe("# [Final]\nfirst: 1\nsecond: 2\n");
    expect(merge.resolve(["server"])).toBe("second: 2\n");
  });

  it("keeps one-sided edits inside an adjacent hunk whichever side wins a conflict", () => {
    const adjacent = "a: 1\nb: 1\n";
    const merge = mergeYamlSources(adjacent, "a: 2\nb: 2\nc: 3\n", "a: 9\nb: 1\n");

    expect(merge.conflicts).toMatchObject([{ paths: [["a"]], yours: "a: 2", server: "a: 9" }]);
    expect(merge.resolve(["yours"])).toBe("a: 2\nb: 2\nc: 3\n");
    expect(merge.resolve(["server"])).toBe("a: 9\nb: 2\nc: 3\n");
  });

  it("flags duplicate keys instead of inserting both during pending code rebase", () => {
    const result = mergePendingCode(base, `foo: 1\n${base}`, `foo: 2\n${base}`);

    expect(result).toEqual({ source: `foo: 1\n${base}`, overlapped: true });
  });
});
