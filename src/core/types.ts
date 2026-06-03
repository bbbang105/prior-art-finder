export interface Doc {
  path: string;          // vault-relative path, e.g. "00.Inbox/ProjectA/PR/PR-66 ....md"
  title: string;
  domain: string | null;
  kind: string | null;   // pr | plan | spec | doc | note | moc
  body: string;
}

export interface Hit {
  path: string;
  title: string;
  domain: string | null;
  kind: string | null;
  score: number;
  snippet: string;
}

export interface Filters {
  excludeDomain?: string;
  includeDomain?: string;
  includeKind?: string;
  limit?: number;        // default 8
}
