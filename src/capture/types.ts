export type RequestTypeFilter = 'all' | 'fetch';
export type RequestSummary = {
  id: string;
  url: string;
  method: string;
  type?: string;
  timestamp: number;
  status?: number;
  mimeType?: string;
  bodyState: 'pending' | 'ready' | 'unavailable' | 'error';
  error?: string;
};
export type MonitoringState = { isMonitoring: boolean; requestTypeFilter: RequestTypeFilter };
export type CaptureMessage =
  | { type: 'START_MONITORING'; tabId: number; requestTypeFilter: RequestTypeFilter }
  | { type: 'STOP_MONITORING' | 'GET_MONITORING_STATE' | 'GET_REQUESTS' | 'CLEAR_REQUESTS'; tabId: number }
  | { type: 'GET_RESPONSE'; tabId: number; requestId: string };
export type WorkspaceMessage =
  | { type: 'GET_WORKSPACE'; tabId: number }
  | { type: 'SAVE_WORKSPACE'; tabId: number; update: WorkspaceUpdate };

export type CaptureClient = {
  mode: 'extension' | 'replay';
  initialize: () => Promise<MonitoringState>;
  loadWorkspace: () => Promise<Workspace | undefined>;
  saveWorkspace: (workspace: Workspace) => Promise<void>;
  state: () => Promise<MonitoringState>;
  start: (filter: RequestTypeFilter) => Promise<void>;
  stop: () => Promise<void>;
  list: () => Promise<RequestSummary[]>;
  response: (id: string) => Promise<string>;
  clear: () => Promise<void>;
};
import type { Workspace, WorkspaceUpdate } from '../workspace/types';

