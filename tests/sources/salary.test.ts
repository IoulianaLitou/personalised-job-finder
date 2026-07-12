import { describe, expect, it } from "vitest";
import { extractSalaryFromText } from "../../src/sources/salary.js";

describe("extractSalaryFromText", () => {
  it("extracts a comma-formatted dollar range", () => {
    expect(
      extractSalaryFromText("The salary range for this role is $182,208 - $236,580 depending on location."),
    ).toBe("$182,208 – $236,580");
  });

  it("extracts a range missing the second dollar sign", () => {
    expect(extractSalaryFromText("$58,700 - 66,038")).toBe("$58,700 – $66,038");
  });

  it("extracts a K-shorthand range and normalizes it to full numbers", () => {
    expect(extractSalaryFromText("Pay Range Transparency: $120K - $150K annually")).toBe(
      "$120,000 – $150,000",
    );
  });

  it("rejects a range that looks like a funding amount, not a salary", () => {
    expect(
      extractSalaryFromText("We raised $50,000,000 - $100,000,000 in Series C funding."),
    ).toBeUndefined();
  });

  it("rejects an implausibly low range (e.g. an hourly rate misread as annual)", () => {
    expect(extractSalaryFromText("$45 - $60 per hour")).toBeUndefined();
  });

  it("returns undefined when there is no range in the text", () => {
    expect(extractSalaryFromText("No salary info here at all.")).toBeUndefined();
  });

  it("returns undefined for empty input", () => {
    expect(extractSalaryFromText("")).toBeUndefined();
  });
});
