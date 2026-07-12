import { describe, expect, it } from "vitest";
import { flattenResume, parseStartMonthIndex, sortEntriesReverseChronological } from "../../src/ai/tailoring.js";

function entry(title: string, dates: string) {
  return { title, organization: "Acme", location: "", dates, bullets: [] };
}

describe("parseStartMonthIndex", () => {
  it("parses a 'Mon YYYY' start date", () => {
    expect(parseStartMonthIndex("Jan 2020 - Present")).toBe(2020 * 12 + 0);
    expect(parseStartMonthIndex("Sep 2020 - Present")).toBe(2020 * 12 + 8);
  });

  it("parses a bare year when no month is present", () => {
    expect(parseStartMonthIndex("2016 - 2017")).toBe(2016 * 12);
  });

  it("returns -Infinity for unparseable dates", () => {
    expect(parseStartMonthIndex("")).toBe(-Infinity);
    expect(parseStartMonthIndex("ongoing")).toBe(-Infinity);
  });
});

describe("sortEntriesReverseChronological", () => {
  it("sorts most-recent-first by start date", () => {
    const entries = [
      entry("Software Engineer", "Jun 2018 - Aug 2020"),
      entry("Intern", "2016 - 2017"),
      entry("Contractor", "Mar 2020 to Jun 2020"),
    ];
    expect(sortEntriesReverseChronological(entries).map((e) => e.title)).toEqual([
      "Contractor",
      "Software Engineer",
      "Intern",
    ]);
  });

  it("puts ongoing ('Present') roles before dated ones, most-recent-start first", () => {
    const entries = [
      entry("Senior Engineer", "Sep 2020 - Present"),
      entry("Staff Engineer", "Jan 2023 - Present"),
      entry("Old Role", "Jun 2018 - Aug 2020"),
    ];
    expect(sortEntriesReverseChronological(entries).map((e) => e.title)).toEqual([
      "Staff Engineer",
      "Senior Engineer",
      "Old Role",
    ]);
  });

  it("sorts entries with no parseable date to the bottom", () => {
    const entries = [entry("No Date", ""), entry("Recent", "2024")];
    expect(sortEntriesReverseChronological(entries).map((e) => e.title)).toEqual([
      "Recent",
      "No Date",
    ]);
  });

  it("does not mutate the input array", () => {
    const entries = [entry("A", "2020"), entry("B", "2022")];
    const original = [...entries];
    sortEntriesReverseChronological(entries);
    expect(entries).toEqual(original);
  });
});

describe("flattenResume", () => {
  it("produces readable plain text from structured resume data", () => {
    const flat = flattenResume({
      name: "Jane Doe",
      contactLine: "jane@example.com",
      sections: [
        {
          heading: "Summary",
          entries: [],
          bullets: ["Backend engineer."],
        },
        {
          heading: "Experience",
          entries: [
            {
              title: "Senior Engineer",
              organization: "Acme",
              location: "SF",
              dates: "2020 - Present",
              bullets: ["Did a thing."],
            },
          ],
          bullets: [],
        },
      ],
      changesSummary: [],
      estimatedAtsScore: 80,
      gaps: [],
      omissions: [],
    });

    expect(flat).toContain("Jane Doe");
    expect(flat).toContain("jane@example.com");
    expect(flat).toContain("SUMMARY");
    expect(flat).toContain("Backend engineer.");
    expect(flat).toContain("EXPERIENCE");
    expect(flat).toContain("Senior Engineer — Acme");
    expect(flat).toContain("- Did a thing.");
  });
});
