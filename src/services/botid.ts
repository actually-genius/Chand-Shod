import { checkBotId } from 'botid/server';
import type { LoggerService } from './logger';

export interface BotIdVerification {
  enabled: boolean;
  isHuman: boolean;
  isBot: boolean;
  isVerifiedBot: boolean;
  verifiedBotName?: string;
  verifiedBotCategory?: string;
  bypassed: boolean;
}

export type BotIdVerifier = () => Promise<BotIdVerification>;

const VERCEL_REQUEST_CONTEXT_SYMBOL = Symbol.for('@vercel/request-context');

function hasVercelRequestContext(): boolean {
  const store = (globalThis as Record<symbol, { get?: () => unknown } | undefined>)[
    VERCEL_REQUEST_CONTEXT_SYMBOL
  ];
  const ctx = store?.get?.();
  return Boolean(ctx && typeof ctx === 'object');
}

export function isBotIdServerEnabled(): boolean {
  if (!process.env.VERCEL) return false;
  const flag = process.env.BOTID_ENABLED?.trim().toLowerCase();
  if (flag === '0' || flag === 'false' || flag === 'off') return false;
  return true;
}

const BYPASSED_RESULT: BotIdVerification = {
  enabled: false,
  isHuman: true,
  isBot: false,
  isVerifiedBot: false,
  bypassed: true,
};

export function createBotIdVerifier(logger?: LoggerService): BotIdVerifier {
  let loggedMissingContext = false;

  return async () => {
    if (!isBotIdServerEnabled()) {
      return BYPASSED_RESULT;
    }

    if (!hasVercelRequestContext()) {
      if (!loggedMissingContext) {
        loggedMissingContext = true;
        logger?.warn('Vercel BotID skipped: Vercel request context is unavailable in this runtime.');
      }
      return BYPASSED_RESULT;
    }

    try {
      const result = await checkBotId({
        advancedOptions: {
          checkLevel: 'basic',
        },
      });

      return {
        enabled: true,
        isHuman: result.isHuman,
        isBot: result.isBot,
        isVerifiedBot: result.isVerifiedBot,
        verifiedBotName: result.verifiedBotName,
        verifiedBotCategory: result.verifiedBotCategory,
        bypassed: result.bypassed,
      };
    } catch (err) {
      logger?.warn(
        `Vercel BotID verification failed open: ${err instanceof Error ? err.message : String(err)}`,
      );
      return BYPASSED_RESULT;
    }
  };
}
