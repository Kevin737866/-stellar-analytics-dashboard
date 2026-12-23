/**
 * GraphQL contract tests (issue #325)
 *
 * These tests treat the public schema and the frontend's GraphQL documents as
 * two sides of a contract:
 *
 *  1. The SDL in `schema/typeDefs.ts` must be valid, buildable GraphQL.
 *  2. Every operation the frontend sends (`frontend/src/graphql/queries.ts`)
 *     must validate against that schema, so a removed/renamed field or a
 *     changed argument breaks the build instead of the dashboard.
 *  3. The documented public fields must keep their documented types.
 *
 * The last block proves the checks actually catch breaking changes rather
 * than passing vacuously.
 */
import fs from 'fs';
import path from 'path';
import { buildSchema, parse, validate, GraphQLSchema } from 'graphql';

const TYPE_DEFS_PATH = path.join(__dirname, '..', 'schema', 'typeDefs.ts');
const FRONTEND_QUERIES_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'frontend',
  'src',
  'graphql',
  'queries.ts'
);

function readSdl(): string {
  const source = fs.readFileSync(TYPE_DEFS_PATH, 'utf8');
  const match = source.match(/gql`([\s\S]*?)`;/);
  if (!match) {
    throw new Error('Could not extract GraphQL SDL from schema/typeDefs.ts');
  }
  return match[1];
}

function buildApiSchema(sdl = readSdl()): GraphQLSchema {
  return buildSchema(sdl);
}

interface FrontendOperation {
  name: string;
  document: string;
}

function readFrontendOperations(): FrontendOperation[] {
  const source = fs.readFileSync(FRONTEND_QUERIES_PATH, 'utf8');
  return [...source.matchAll(/gql`([\s\S]*?)`/g)].map((match) => {
    const document = match[1];
    const header = document.match(/(?:query|subscription|mutation)\s+(\w+)/);
    return { name: header?.[1] ?? '<anonymous>', document };
  });
}

/**
 * The public contract consumed by the dashboard. Values are the exact GraphQL
 * type a field must keep; changing one is a breaking change for the frontend.
 */
const DOCUMENTED_CONTRACT: Record<string, Record<string, string>> = {
  Query: {
    ledgers: 'LedgerConnection!',
    ledger: 'Ledger',
    transactions: 'TransactionConnection!',
    transaction: 'Transaction',
    operations: 'OperationConnection!',
    operation: 'Operation',
    accounts: 'AccountConnection!',
    account: 'Account',
    assets: 'AssetConnection!',
    asset: 'Asset',
    networkMetrics: '[NetworkMetrics!]!',
    networkMetricsSummary: 'NetworkMetricsSummary!',
    assetMetrics: '[AssetMetrics!]!',
    accountMetrics: 'AccountMetricsConnection!',
    accountTrustlines: '[AccountTrustline!]!',
    accountOperationStats: 'AccountOperationStats!',
    accountCohorts: '[AccountCohort!]!',
    stats: 'NetworkStats!',
    dataFreshness: 'DataFreshness!',
    serviceStatus: 'ServiceStatus!',
    exportData: 'String',
  },
  Subscription: {
    ledgerAdded: 'LedgerAddedEvent!',
    transactionAdded: 'Transaction!',
    operationAdded: 'Operation!',
    networkMetricsUpdated: 'NetworkMetrics!',
    transactionsForAccount: 'Transaction!',
    operationsForAccount: 'Operation!',
    operationsForType: 'Operation!',
  },
  NetworkStats: {
    totalLedgers: 'Int!',
    totalTransactions: 'Int!',
    totalOperations: 'Int!',
    totalAccounts: 'Int!',
    totalAssets: 'Int!',
    activeAccounts24h: 'Int!',
    activeAccounts7d: 'Int!',
    activeAccounts30d: 'Int!',
    volume24h: 'String!',
    volume7d: 'String!',
    volume30d: 'String!',
    averageFee24h: 'Float!',
    successRate24h: 'Float!',
    latestLedger: 'Int!',
    latestLedgerTime: 'DateTime!',
  },
  DataFreshness: {
    ledgersLastUpdated: 'DateTime',
    transactionsLastUpdated: 'DateTime',
    operationsLastUpdated: 'DateTime',
    dashboardLastUpdated: 'DateTime',
  },
  LedgerAddedEvent: {
    sequence: 'Int!',
    transactionCount: 'Int!',
    closeTime: 'DateTime!',
  },
  Ledger: {
    id: 'String!',
    sequence: 'Int!',
    successfulTransactionCount: 'Int!',
    failedTransactionCount: 'Int!',
    operationCount: 'Int!',
    closedAt: 'DateTime!',
  },
  Transaction: {
    id: 'String!',
    hash: 'String!',
    successful: 'Boolean!',
    ledger: 'Int!',
    createdAt: 'DateTime!',
    sourceAccount: 'String!',
    feeCharged: 'Int!',
    baseFee: 'Int!',
    feeBreakdown: 'TransactionFeeBreakdown!',
    feeBumpDetails: 'FeeBumpDetails',
    operationCount: 'Int!',
  },
  TransactionFeeBreakdown: {
    baseFee: 'Int!',
    feeCharged: 'Int!',
    maxFee: 'Int!',
    feeBumped: 'Boolean!',
    feeBump: 'FeeBumpDetails',
  },
  FeeBumpDetails: {
    feeAccount: 'String',
    feeCharged: 'Int!',
    maxFee: 'Int!',
    innerTransactionHash: 'String',
    innerTransactionSignatures: '[String!]!',
  },
  Operation: {
    id: 'String!',
    transactionHash: 'String!',
    type: 'String!',
    createdAt: 'DateTime!',
    sourceAccount: 'String!',
    ledger: 'Int!',
  },
  NetworkMetrics: {
    timestamp: 'DateTime!',
    transactionCount: 'Int!',
    operationCount: 'Int!',
    activeAccounts: 'Int!',
    totalVolume: 'String!',
    averageFee: 'Float!',
    successRate: 'Float!',
  },
  AccountMetrics: {
    accountId: 'String!',
    balanceNative: 'String!',
    totalBalanceUsd: 'String!',
    transactionCount24h: 'Int!',
    transactionCount7d: 'Int!',
    transactionCount30d: 'Int!',
    firstTransaction: 'DateTime',
    lastTransaction: 'DateTime!',
    isActive: 'Boolean!',
    trustlines: 'Int!',
    signers: 'Int!',
  },
  Account: {
    accountId: 'String!',
    balance: 'String!',
    assetType: 'String!',
    assetCode: 'String',
    assetIssuer: 'String',
    buyingLiabilities: 'String!',
    sellingLiabilities: 'String!',
    lastModifiedLedger: 'Int!',
    isAuthorized: 'Boolean!',
    isClawbackEnabled: 'Boolean!',
    sequenceNumber: 'String!',
    numSubentries: 'Int!',
  },
};

const EXPECTED_FRONTEND_OPERATIONS = [
  'GetStats',
  'OnLedgerAdded',
  'GetLedgers',
  'GetTransactions',
  'GetNetworkMetrics',
  'GetDataFreshness',
  'GetServiceStatus',
  'GetAccountMetrics',
  'GetAccount',
  'GetAccountTrustlines',
  'GetAccountOperationStats',
  'GetAccountSuggestions',
];

describe('GraphQL contract', () => {
  const schema = buildApiSchema();

  describe('schema validity', () => {
    it('builds a schema from the committed SDL', () => {
      expect(schema.getQueryType()).not.toBeNull();
      expect(schema.getSubscriptionType()).not.toBeNull();
    });

    it('resolves every referenced type', () => {
      const typeMap = schema.getTypeMap();
      for (const [name, type] of Object.entries(typeMap)) {
        if (name.startsWith('__')) continue;
        const fields = (type as any).getFields?.() ?? {};
        for (const [fieldName, field] of Object.entries<any>(fields)) {
          expect({ name, fieldName, type: String(field.type) }).toEqual({
            name,
            fieldName,
            type: expect.any(String),
          });
          expect(String(field.type)).not.toContain('undefined');
        }
      }
    });
  });

  describe('frontend operations', () => {
    const operations = readFrontendOperations();

    it('finds every frontend operation', () => {
      expect(operations.map((operation) => operation.name).sort()).toEqual(
        [...EXPECTED_FRONTEND_OPERATIONS].sort()
      );
    });

    it.each(operations.map((operation) => [operation.name, operation]))(
      '%s validates against the API schema',
      (_name, operation) => {
        const document = parse(operation.document);
        const errors = validate(schema, document);
        expect(errors.map((error) => error.message)).toEqual([]);
      }
    );
  });

  describe('documented fields', () => {
    it.each(Object.entries(DOCUMENTED_CONTRACT))(
      '%s exposes its documented fields with unchanged types',
      (typeName, expectedFields) => {
        const type = schema.getType(typeName) as any;
        expect(type).toBeDefined();
        const fields = type.getFields();

        for (const [fieldName, expectedType] of Object.entries(expectedFields)) {
          const field = fields[fieldName];
          expect({ typeName, fieldName, present: Boolean(field) }).toEqual({
            typeName,
            fieldName,
            present: true,
          });
          expect({ typeName, fieldName, type: String(field.type) }).toEqual({
            typeName,
            fieldName,
            type: expectedType,
          });
        }
      }
    );
  });

  describe('breaking change detection', () => {
    const statsOperation = readFrontendOperations().find(
      (operation) => operation.name === 'GetStats'
    )!;
    const freshnessOperation = readFrontendOperations().find(
      (operation) => operation.name === 'GetDataFreshness'
    )!;

    it('rejects a removed field on a documented type', () => {
      const brokenSdl = readSdl().replace(
        '    "Total payment volume in the last 24 hours"\n    volume24h: String!\n',
        ''
      );
      const brokenSchema = buildApiSchema(brokenSdl);

      const errors = validate(brokenSchema, parse(statsOperation.document));
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('Cannot query field "volume24h" on type "NetworkStats"');
    });

    it('rejects a removed root query field', () => {
      const brokenSdl = readSdl().replace(
        '    "Retrieve data freshness timestamps for each dashboard section"\n    dataFreshness: DataFreshness!\n\n',
        ''
      );
      const brokenSchema = buildApiSchema(brokenSdl);

      const errors = validate(brokenSchema, parse(freshnessOperation.document));
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('Cannot query field "dataFreshness" on type "Query"');
    });

    it('rejects an object field that no longer has subfields', () => {
      const brokenSdl = readSdl().replace(
        '    "Retrieve aggregated network statistics summary"\n    stats: NetworkStats!\n',
        '    "Retrieve aggregated network statistics summary"\n    stats: String!\n'
      );
      const brokenSchema = buildApiSchema(brokenSdl);

      const errors = validate(brokenSchema, parse(statsOperation.document));
      expect(errors.map((error) => error.message)).toContain(
        'Field "stats" must not have a selection since type "String!" has no subfields.'
      );
    });
  });
});
