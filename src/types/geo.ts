export type AuditGoal =
  | 'Local Dominance'
  | 'Global SaaS Authority'
  | 'E-Commerce Product Citations';

export interface AuditInput {
  brandName: string;
  websiteUrl: string;
  industry: string;
  targetRegion: string;
  primaryOffer: string;
  competitorOne: string;
  competitorTwo: string;
  goal: AuditGoal;
}

export interface SubScoreItem {
  score: number;
  label: string;
  verdict: string;
}

export interface BlindspotItem {
  id: string;
  title: string;
  severity: 'Critical' | 'High' | 'Medium';
  affectedEngines: string[];
  whySkipped: string;
  exactFixSteps: string[];
  expectedLift: string;
}

export interface RewritePair {
  beforeVague: string;
  afterOptimized: string;
  whyItWorks: string;
}

export interface FaqItem {
  question: string;
  answer: string;
  intentType: string;
}

export interface PromptSimulationItem {
  prompt: string;
  buyerIntent: string;
  targetPlatform: string;
  citationLikelihood: 'Low' | 'Moderate' | 'High';
  predictedBehavior: string;
  winningMove: string;
}

export interface ChecklistTask {
  id: string;
  week: string;
  dayWindow: string;
  task: string;
  impactArea: string;
}

export interface GroundingSource {
  title: string;
  url: string;
  domain?: string;
}

export interface ApiSettings {
  liveWebSearch: boolean;
  proPaidMode: boolean;
}

export interface GeoAuditResult {
  overallScore: number;
  grade: string;
  executiveSummary: string;
  groundingSummary?: string;
  groundingNotice?: string;
  freeTierMode?: boolean;
  modelUsed?: string;
  groundingSources: GroundingSource[];
  searchQueries: string[];
  subScores: {
    entityClarity: SubScoreItem;
    schemaReadiness: SubScoreItem;
    quotableAuthority: SubScoreItem;
    competitorEdge: SubScoreItem;
  };
  blindspots: BlindspotItem[];
  rewrites: {
    heroHeadline: RewritePair;
    authorityBio: RewritePair;
    faqs: FaqItem[];
  };
  jsonLdSchema: string;
  promptSimulations: PromptSimulationItem[];
  checklist: ChecklistTask[];
  generatedAt?: string;
  source?: 'byok' | 'server';
}
