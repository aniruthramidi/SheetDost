// Connector interface: sync engine depends only on these, never on Google/Zoho SDKs.
export interface SourceTable { id: string; name: string; tabs: string[] }
export interface SourceRow { rowIndex: number; values: Record<string, string> }
export interface SourceConnector {
  readonly provider: string; readonly isMock: boolean;
  listTables(): Promise<SourceTable[]>;
  listColumns(tableId: string, tab: string): Promise<string[]>;
  readRows(tableId: string, tab: string): Promise<SourceRow[]>;
}
export interface DestField { apiName: string; label: string; type: string; required: boolean }
export interface UpsertResult { uniqueKey: string; destRecordId: string; ok: boolean; error?: string }
export interface DestinationConnector {
  readonly provider: string; readonly isMock: boolean;
  listModules(): Promise<{ apiName: string; label: string }[]>;
  listFields(module: string): Promise<DestField[]>;
  // Batch upsert by unique key; must be idempotent, never deletes.
  upsertBatch(module: string, uniqueKeyField: string,
    records: { uniqueKey: string; fields: Record<string, string>; destRecordId?: string }[],
  ): Promise<UpsertResult[]>;
}
