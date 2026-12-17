import { ledgerResolvers } from './ledgers';
import { transactionResolvers } from './transactions';
import { analyticsResolvers } from './analytics';
import { cohortResolvers } from './cohorts';
import { freshnessResolvers } from './freshness';
import { pubsub, EVENTS } from '../pubsub';
import { authService } from '../services/auth';
import { db } from '../database/connection';
import { ValidationService } from '../services/validation';
import { withResolverLogging, AuthError } from '../utils/resolver-error';

export const resolvers = {
  Query: {
    ...ledgerResolvers.Query,
    ...transactionResolvers.Query,
    ...analyticsResolvers.Query,
    ...cohortResolvers.Query,
    ...freshnessResolvers.Query,
    me: async (_: any, __: any, context: any) => {
      if (!context.user) {
        return null;
      }
    ),
  },
  Mutation: {
    register: withResolverLogging(
      'Mutation.register',
      async (_: any, args: { input: unknown }) => {
        const { email, password, name } = ValidationService.validateRegisterInput(args.input);

        const existing = await db.queryOne('SELECT id FROM users WHERE email = $1', [email]);
        if (existing) {
          throw new Error('User with this email already exists');
        }

        const hashedPassword = await authService.hashPassword(password);
        const apiKey = authService.generateApiKey();

        const user = await db.queryOne(
          `INSERT INTO users (email, password_hash, name, role, api_key, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())
           RETURNING id, email, name, role, api_key, created_at`,
          [email, hashedPassword, name, 'viewer', apiKey]
        );

        const token = authService.generateToken({
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.created_at,
        });

        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            createdAt: user.created_at,
          },
          token,
        };
      }
    ),
    login: withResolverLogging(
      'Mutation.login',
      async (_: any, args: { input: { email: string; password: string } }, context: any) => {
        const { email, password } = args.input;

        const user = await db.queryOne(
          'SELECT id, email, password_hash, name, role, api_key, created_at FROM users WHERE email = $1',
          [email]
        );

        if (!user) {
          throw new AuthError('Invalid email or password');
        }

        const valid = await authService.verifyPassword(password, user.password_hash);
        if (!valid) {
          throw new AuthError('Invalid email or password');
        }

        const token = authService.generateToken({
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.created_at,
        });

        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            createdAt: user.created_at,
          },
          token,
        };
      }
    ),
    generateApiKey: withResolverLogging(
      'Mutation.generateApiKey',
      async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new AuthError();
        }

        const apiKey = authService.generateApiKey();
        await db.query('UPDATE users SET api_key = $1 WHERE id = $2', [apiKey, context.user.id]);

        return {
          apiKey,
          user: context.user,
        };
      }
    ),
    revokeApiKey: withResolverLogging(
      'Mutation.revokeApiKey',
      async (_: any, __: any, context: any) => {
        if (!context.user) {
          throw new AuthError();
        }

        await db.query('UPDATE users SET api_key = NULL WHERE id = $1', [context.user.id]);
        return true;
      }
    ),
  },
  Subscription: {
    ledgerAdded: {
      subscribe: () => pubsub.asyncIterator([EVENTS.LEDGER_ADDED]),
      resolve: (payload: any) => {
        const ledger = payload?.ledgerAdded;
        if (!ledger) return null;
        // Publishers may send either the full ledger row or an already
        // projected event; normalise both to the LedgerAddedEvent shape.
        if (ledger.transactionCount !== undefined && ledger.closeTime !== undefined) {
          return ledger;
        }
        return {
          sequence: ledger.sequence,
          transactionCount:
            (ledger.successfulTransactionCount ?? 0) + (ledger.failedTransactionCount ?? 0),
          closeTime: ledger.closedAt ?? ledger.close_time,
        };
      },
    },
    transactionAdded: {
      subscribe: () => pubsub.asyncIterator([EVENTS.TRANSACTION_ADDED]),
      resolve: (payload: any) => payload.transactionAdded,
    },
    operationAdded: {
      subscribe: () => pubsub.asyncIterator([EVENTS.OPERATION_ADDED]),
      resolve: (payload: any) => payload.operationAdded,
    },
    networkMetricsUpdated: {
      subscribe: () => pubsub.asyncIterator([EVENTS.NETWORK_METRICS_UPDATED]),
      resolve: (payload: any) => payload.networkMetricsUpdated,
    },
    transactionsForAccount: {
      subscribe: (_: any, { accountId }: { accountId: string }) =>
        pubsub.asyncIterator([`${EVENTS.TRANSACTION_ADDED}.${accountId}`]),
      resolve: (payload: any) => payload.transactionAdded,
    },
    operationsForAccount: {
      subscribe: (_: any, { accountId }: { accountId: string }) =>
        pubsub.asyncIterator([`${EVENTS.OPERATION_ADDED}.account.${accountId}`]),
      resolve: (payload: any) => payload.operationAdded,
    },
    operationsForType: {
      subscribe: (_: any, { type }: { type: string }) =>
        pubsub.asyncIterator([`${EVENTS.OPERATION_ADDED}.type.${type}`]),
      resolve: (payload: any) => payload.operationAdded,
    },
  },
  Transaction: transactionResolvers.Transaction,
};
