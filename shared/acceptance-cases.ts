/** A confirmed, completed hardware engineering project archived into the sidebar's 验收案例 list. */
export interface AcceptanceCaseArtifact {
  label: string;
  path?: string;
  note?: string;
}

export interface AcceptanceCaseRecord {
  id: string;
  name: string;
  kind: string;
  summary: string;
  eprjPath?: string;
  artifacts: AcceptanceCaseArtifact[];
  details?: string;
  confirmedBy: string;
  botId?: string;
  threadId?: string;
  confirmedAt: number;
}

export interface AcceptanceCaseInput {
  id?: string;
  name: string;
  kind?: string;
  summary: string;
  eprjPath?: string;
  artifacts?: AcceptanceCaseArtifact[];
  details?: string;
  confirmedBy?: string;
  botId?: string;
  threadId?: string;
}
