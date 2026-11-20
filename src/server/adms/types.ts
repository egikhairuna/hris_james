// Core ADMS Protocol Types & Interfaces
// Governing Rule: R-02 (no em dashes)

export interface RawDeviceRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  rawBody: string | null;
  sourceIp: string;
  receivedAt: Date;
}

export interface AdmsHandshakeOptions {
  sn: string;
  stamp?: string;
  opStamp?: string;
  photoStamp?: string;
  errorDelaySeconds?: number;
  delaySeconds?: number;
  transIntervalMinutes?: number;
  transFlag?: string;
  realtime?: number;
  encrypt?: number;
  timezoneHours?: number;
}

export interface AdmsResponse {
  statusCode: number;
  contentType: string;
  body: string;
}

export interface AdmsCommandItem {
  id: string;
  command: string;
}

export interface IAdmsProtocolService {
  handleHandshake(sn: string, options?: Partial<AdmsHandshakeOptions>): AdmsResponse;
  handleDataUpload(sn: string, table: string, rawBody: string | null): AdmsResponse;
  handleGetRequest(sn: string, pendingCommand?: AdmsCommandItem | null): AdmsResponse;
  handleDeviceCmd(sn: string, rawBody: string | null): AdmsResponse;
}
