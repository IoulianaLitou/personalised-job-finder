// Public API of the resume-PDF-rendering package. Everything outside this
// folder should import from here rather than reaching into individual
// modules directly. Deliberately has no dependency on the ai/ package —
// this is a pure "structured resume data in, PDF bytes out" renderer.
export { generateResumePdf } from "./generate.js";
export type { ResumeDocumentData, ResumeEntry, ResumeSection } from "./types.js";
