import { describe, expect, it } from "vitest";
import { bookHref, bookingNotes, levelOf, questions, tasks, worries } from "@/lib/quiz";

describe("quiz", () => {
  it("sets the level from use, one lower when a regular user gets stuck", () => {
    expect(levelOf({ use: "never", snag: "blank" }).n).toBe(1);
    expect(levelOf({ use: "tried", snag: "wrong" }).n).toBe(2);
    expect(levelOf({ use: "weekly", snag: "generic" }).n).toBe(2);
    expect(levelOf({ use: "weekly", snag: "works" }).n).toBe(3);
    expect(levelOf({ use: "daily", snag: "wrong" }).n).toBe(3);
    expect(levelOf({ use: "daily", snag: "works" }).n).toBe(4);
  });

  it("has a plan, a note and an answer for every choice", () => {
    const ids = (key: string) => questions.find((q) => q.key === key)!.choices.map((c) => c.id).sort();
    expect(Object.keys(tasks).sort()).toEqual(ids("task"));
    expect(Object.keys(bookingNotes).sort()).toEqual(ids("task"));
    expect(Object.keys(worries).sort()).toEqual(ids("worry"));
  });

  it("keeps only utm tags on the way to /book", () => {
    expect(bookHref("email", "?utm_source=facebook&utm_content=x&email=a%40b.com")).toBe("/book?task=email&utm_source=facebook&utm_content=x");
    expect(bookHref("home", "")).toBe("/book?task=home&utm_source=quiz");
  });
});
