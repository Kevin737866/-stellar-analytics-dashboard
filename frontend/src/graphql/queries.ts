/**
 * GraphQL query documents (issue #49)
 */
import { gql } from "@apollo/client";

export const STATS_QUERY = gql`
  query GetStats {
    stats {
      totalLedgers
      totalTransactions
      totalOperations
      totalAccounts
      totalAssets
      activeAccounts24h
      volume24h
      averageFee24h
      successRate24h
      latestLedger
      latestLedgerTime
    }
  }
`;

// Issue #210: pushed over the WebSocket link whenever the indexer commits a
// new ledger (see api/src/pg-listener.ts). Consumed by useLedgerAddedSubscription
// to trigger a live refresh of ledgers/transactions/stats instead of relying
// solely on polling.
export const LEDGER_ADDED_SUBSCRIPTION = gql`
  subscription OnLedgerAdded {
    ledgerAdded {
      sequence
      transactionCount
      closeTime
    }
  }
`;

export const LEDGERS_QUERY = gql`
  query GetLedgers($first: Int, $after: String, $timeRange: TimeRangeInput) {
    ledgers(pagination: { first: $first, after: $after }, timeRange: $timeRange) {
      edges {
        cursor
        node {
          id
          sequence
          successfulTransactionCount
          failedTransactionCount
          operationCount
          closedAt
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      totalCount
    }
  }
`;

export const TRANSACTIONS_QUERY = gql`
  query GetTransactions(
    $first: Int
    $after: String
    $timeRange: TimeRangeInput
    $filter: TransactionFilterInput
  ) {
    transactions(
      pagination: { first: $first, after: $after }
      timeRange: $timeRange
      filter: $filter
    ) {
      edges {
        cursor
        node {
          id
          hash
          successful
          ledger
          createdAt
          sourceAccount
          feeCharged
          operationCount
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      totalCount
    }
  }
`;

export const NETWORK_METRICS_QUERY = gql`
  query GetNetworkMetrics($timeRange: TimeRangeInput) {
    networkMetrics(timeRange: $timeRange) {
      timestamp
      transactionCount
      operationCount
      activeAccounts
      totalVolume
      averageFee
      successRate
    }
  }
`;

export const DATA_FRESHNESS_QUERY = gql`
  query GetDataFreshness {
    dataFreshness {
      ledgersLastUpdated
      transactionsLastUpdated
      operationsLastUpdated
      dashboardLastUpdated
    }
  }
`;

export const SERVICE_STATUS_QUERY = gql`
  query GetServiceStatus {
    serviceStatus {
      api
      indexer
      dataSource
    }
  }
`;

export const ACCOUNT_METRICS_QUERY = gql`
  query GetAccountMetrics($accountId: String!, $timeRange: TimeRangeInput) {
    accountMetrics(accountId: $accountId, timeRange: $timeRange) {
      edges {
        node {
          accountId
          balanceNative
          totalBalanceUsd
          transactionCount24h
          transactionCount7d
          transactionCount30d
          firstTransaction
          lastTransaction
          isActive
          trustlines
          signers
        }
      }
    }
  }
`;

export const ACCOUNT_QUERY = gql`
  query GetAccount($accountId: String!) {
    account(accountId: $accountId) {
      accountId
      balance
      assetType
      assetCode
      assetIssuer
      buyingLiabilities
      sellingLiabilities
      lastModifiedLedger
      isAuthorized
      isClawbackEnabled
      sequenceNumber
      numSubentries
      signers
      sponsor
      numSponsored
      numSponsoring
      createdAt
      updatedAt
    }
  }
`;

export const ACCOUNT_TRUSTLINES_QUERY = gql`
  query GetAccountTrustlines($accountId: String!) {
    accountTrustlines(accountId: $accountId) {
      assetType
      assetCode
      assetIssuer
      balance
      limit
      buyingLiabilities
      sellingLiabilities
      isAuthorized
      lastModifiedLedger
      sponsor
    }
  }
`;

export const ACCOUNT_OPERATION_STATS_QUERY = gql`
  query GetAccountOperationStats($accountId: String!) {
    accountOperationStats(accountId: $accountId) {
      accountId
      total
      last24h
      last7d
      last30d
    }
  }
`;

export const ACCOUNT_SUGGESTIONS_QUERY = gql`
  query GetAccountSuggestions($filter: AccountFilterInput) {
    accounts(pagination: { first: 6 }, filter: $filter) {
      edges {
        node {
          accountId
          balance
          assetType
          createdAt
        }
      }
      totalCount
    }
  }
`;

export const TRANSACTION_DETAIL_QUERY = gql`
  query GetTransactionDetail($hash: String!) {
    transaction(hash: $hash) {
      id
      hash
      successful
      ledger
      createdAt
      sourceAccount
      feeAccount
      feeCharged
      maxFee
      operationCount
      memoType
      memo
      operations {
        id
        type
        sourceAccount
        operationIndex
        createdAt
        details
      }
    }
  }
`;
