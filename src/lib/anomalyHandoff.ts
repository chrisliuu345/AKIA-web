export type AnomalySourceModule = 'spc' | 'capability' | 'data_explorer';

export interface AnomalyHandoffPayload {
  source: AnomalySourceModule;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  containmentZh: string;
  containmentEn: string;
  evidenceZh: string;
  evidenceEn: string;
  branchHint?: 'man' | 'machine' | 'material' | 'method' | 'measurement' | 'environment';
  timestamp: string;
}
