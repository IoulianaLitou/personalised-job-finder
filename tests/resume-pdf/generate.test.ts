import { describe, expect, it } from "vitest";
import { generateResumePdf } from "../../src/resume-pdf/generate.js";
import type { ResumeDocumentData } from "../../src/resume-pdf/types.js";

// Counting raw `/Type /Page` object markers is a cheap, dependency-free way
// to verify the actual page count of the generated PDF bytes.
function countPages(buffer: Buffer): number {
  return (buffer.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
}

function makeEntry(i: number) {
  return {
    title: `Senior Software Engineer ${i}`,
    organization: `Company ${i} Inc`,
    location: "San Francisco, CA",
    dates: `${2005 + i} - ${2006 + i}`,
    bullets: [
      "Led a cross-functional team to redesign the core platform architecture, reducing latency by 45% and improving reliability across all customer-facing services.",
      "Built and shipped a distributed caching layer handling 500K requests per second at peak load, cutting infrastructure costs by 30%.",
      "Mentored 6 junior engineers, established code review standards, and drove adoption of automated testing across the organization.",
    ],
  };
}

describe("generateResumePdf", () => {
  it("produces a valid single-page PDF for a small resume", async () => {
    const data: ResumeDocumentData = {
      name: "Jane Doe",
      contactLine: "jane@example.com",
      sections: [
        { heading: "Summary", entries: [], bullets: ["Backend engineer."] },
        { heading: "Experience", entries: [makeEntry(0)], bullets: [] },
      ],
    };

    const buffer = await generateResumePdf(data);
    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
    expect(countPages(buffer)).toBe(1);
  });

  it("never exceeds 2 pages for a realistically long resume", async () => {
    const data: ResumeDocumentData = {
      name: "Alexandria Montgomery-Fitzgerald",
      contactLine: "alexandria@example.com · (555) 987-6543 · San Francisco, CA",
      sections: [
        { heading: "Summary", entries: [], bullets: ["Seasoned engineering leader."] },
        {
          heading: "Experience",
          entries: Array.from({ length: 11 }, (_, i) => makeEntry(i)),
          bullets: [],
        },
        {
          heading: "Education",
          entries: [
            {
              title: "M.S. Computer Science",
              organization: "Stanford University",
              location: "Stanford, CA",
              dates: "2008 - 2010",
              bullets: [],
            },
          ],
          bullets: [],
        },
        { heading: "Skills", entries: [], bullets: ["Go, Python, TypeScript, Kubernetes"] },
      ],
    };

    const buffer = await generateResumePdf(data);
    expect(countPages(buffer)).toBeLessThanOrEqual(2);
  });

  it("omits the contact line block cleanly when none is given", async () => {
    const data: ResumeDocumentData = {
      name: "Jane Doe",
      sections: [{ heading: "Summary", entries: [], bullets: ["Backend engineer."] }],
    };
    const buffer = await generateResumePdf(data);
    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });
});
