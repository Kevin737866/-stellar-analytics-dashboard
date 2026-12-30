function toStroops(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toOptionalStroops(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.toLowerCase() === 'true' || value === '1';
  return Boolean(value);
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function mapTransaction(tx: Record<string, unknown>) {
  const feeCharged = toStroops(tx.fee_charged ?? tx.feeCharged);
  const maxFee = toStroops(tx.max_fee ?? tx.maxFee);
  const baseFee = toOptionalStroops(tx.base_fee ?? tx.base_fee_in_stroops ?? tx.baseFee);
  const isFeeBump = toBoolean(tx.fee_bump_transaction ?? tx.feeBumpTransaction);
  const innerTransactionHash =
    typeof (tx.inner_transaction_hash ?? tx.innerTransactionHash) === 'string'
      ? String(tx.inner_transaction_hash ?? tx.innerTransactionHash)
      : null;
  const innerTransactionSignatures = toStringArray(
    tx.inner_transaction_signatures ?? tx.innerTransactionSignatures
  );
  const feeBump = isFeeBump
    ? {
        feeAccount:
          typeof tx.fee_account === 'string' ? tx.fee_account : null,
        feeCharged,
        maxFee,
        innerTransactionHash,
        innerTransactionSignatures,
      }
    : null;

  return {
    ...tx,
    pagingToken: tx.paging_token ?? tx.pagingToken,
    ledger: tx.ledger_sequence ?? tx.ledger,
    createdAt: tx.created_at ?? tx.createdAt,
    sourceAccount: tx.source_account ?? tx.sourceAccount,
    sourceAccountSequence: tx.source_account_sequence ?? tx.sourceAccountSequence,
    feeAccount: tx.fee_account ?? tx.feeAccount,
    feeCharged,
    maxFee,
    baseFee,
    feeBreakdown:
      baseFee === undefined
        ? undefined
        : {
            baseFee,
            feeCharged,
            maxFee,
            feeBumped: isFeeBump,
            feeBump,
          },
    feeBumpDetails: feeBump,
    operationCount: tx.operation_count ?? tx.operationCount,
    envelopeXdr: tx.envelope_xdr ?? tx.envelopeXdr,
    resultXdr: tx.result_xdr ?? tx.resultXdr,
    resultMetaXdr: tx.result_meta_xdr ?? tx.resultMetaXdr,
    feeMetaXdr: tx.fee_meta_xdr ?? tx.feeMetaXdr,
    memoType: tx.memo_type ?? tx.memoType,
    signatures: toStringArray(tx.signatures),
    validAfter: tx.valid_after ?? tx.validAfter,
    validBefore: tx.valid_before ?? tx.validBefore,
    feeBumpTransaction: isFeeBump,
    innerTransactionHash,
    innerTransactionSignatures,
    updatedAt: tx.updated_at ?? tx.updatedAt,
  };
}

export function mapOperation(op: Record<string, unknown>) {
  return {
    ...op,
    createdAt: op.created_at,
    transactionHash: op.transaction_hash,
    transactionSuccessful: op.transaction_successful,
    sourceAccount: op.source_account,
    ledgerSequence: op.ledger_sequence,
    operationIndex: op.operation_index,
  };
}

export function mapLedger(ledger: Record<string, unknown>) {
  return {
    ...ledger,
    closedAt: ledger.closed_at,
    successfulTransactionCount: ledger.successful_transaction_count,
    failedTransactionCount: ledger.failed_transaction_count,
    operationCount: ledger.operation_count,
    txSetOperationCount: ledger.tx_set_operation_count,
    totalCoins: ledger.total_coins,
    feePool: ledger.fee_pool,
    baseFeeInStroops: ledger.base_fee_in_stroops,
    baseReserveInStroops: ledger.base_reserve_in_stroops,
    maxTxSetSize: ledger.max_tx_set_size,
    protocolVersion: ledger.protocol_version,
    headerXdr: ledger.header_xdr,
    createdAt: ledger.created_at,
    updatedAt: ledger.updated_at,
  };
}
