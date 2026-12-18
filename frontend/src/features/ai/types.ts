import type { Database, Incident, Memory } from "../../domain/models";
export interface Inputs {
  text?: string;
  transcript?: string;
  language?: string;
  log?: string;
  image?: string;
  scenario?: string;
}
export const causeStates = [
  "Hypothesis",
  "Under investigation",
  "Confirmed",
  "Rejected",
  "Resolved",
] as const;
export interface Review {
  state: (typeof causeStates)[number];
  by: string;
  date: string;
  note: string;
  incidents: string[];
}
export interface Intelligence {
  dependencies: Record<string, string[]>;
  reviews: Record<string, Review[]>;
  transfers: {
    memory: string;
    incident: string;
    date: string;
    action: string;
  }[];
}
export interface Context {
  db: Database;
  memory: boolean;
  uid: string;
}
export interface AnalysisRequest extends Context {
  eq: string;
  inputs: Inputs;
}
export interface Analysis {
  title: string;
  symptom: string;
  category: string;
  severity: string;
  reason: string;
  specialization: string;
  hypotheses: string;
  checks: string[];
  duplicates: Incident[];
  evidence: Memory[];
  lines: string[];
  observed: string;
  equipment: string;
}
export interface ReportFilter {
  lab: string;
  eq: string;
  category: string;
  severity: string;
  start: string;
  end: string;
  type: string;
}
export interface Answer {
  summary: string;
  action: string;
  equipment: string[];
  incidents: string[];
  memories: string[];
}
export interface Action {
  title: string;
  reason: string;
  expected: string;
  warning: string;
  description: string;
  sources: Memory[];
  instructions: string;
  outcome: string;
}
