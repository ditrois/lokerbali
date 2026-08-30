import { describe, expect, it } from "vitest";
import { findJobs, jobs } from "./jobs";

describe("job catalogue", () => {
  it("has unique slugs and complete required fields", () => {
    expect(new Set(jobs.map(({ slug }) => slug)).size).toBe(jobs.length);
    for (const job of jobs) expect([job.title, job.company, job.region, job.summary, job.expiresAt].every(Boolean)).toBe(true);
  });
  it("filters by keyword, region, and category", () => {
    expect(findJobs("engineer")).toHaveLength(1);
    expect(findJobs("", "Badung")).toHaveLength(2);
    expect(findJobs("", "", "Finance")[0].title).toBe("Accounting Intern");
  });
});
