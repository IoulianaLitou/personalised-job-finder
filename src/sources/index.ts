// Public API of the job-sourcing-platforms package. Everything outside this
// folder should import from here rather than reaching into individual
// platform modules directly.
export { BoardNotFoundError, type Job, type JobSource } from "./types.js";
export { PRESET_COMPANIES, type CompanyOption } from "./companies.js";
export { fetchJobsForCompany, PLATFORM_LABELS } from "./registry.js";
export { extractSalaryFromText } from "./salary.js";
