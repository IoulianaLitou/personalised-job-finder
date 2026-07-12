export interface ResumeEntry {
  title: string;
  organization: string;
  location: string;
  dates: string;
  bullets: string[];
}

export interface ResumeSection {
  heading: string;
  entries: ResumeEntry[];
  bullets: string[];
}

export interface ResumeDocumentData {
  name: string;
  contactLine?: string;
  sections: ResumeSection[];
}
