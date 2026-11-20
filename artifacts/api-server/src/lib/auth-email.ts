import { ReplitConnectors } from '@replit/connectors-sdk';
import { APIError } from 'better-auth/api';
import { logger } from './logger';
import { AsyncLocalStorage } from 'node:async_hooks';

const connectors = new ReplitConnectors();
export const emailDeliveryScope = new AsyncLocalStorage<{ failed: boolean }>();
export const authEmailFrom = process.env.SWATCH_AUTH_EMAIL_FROM?.trim() || 'Swatch <onboarding@resend.dev>';
export const testEmailMode = /@resend\.dev>?$/i.test(authEmailFrom);

export function emailDeliveryError() {
  return new APIError('SERVICE_UNAVAILABLE', {
    code: 'EMAIL_DELIVERY_UNAVAILABLE',
    message: testEmailMode
      ? 'Email could not be sent. Resend test emails only work for the connected Resend account email. A verified sender domain is required for other recipients.'
      : 'Account email could not be sent. Please retry or contact the app owner.',
  });
}

export async function sendAuthEmail(to: string, url: string, kind: 'verify' | 'reset') {
  const subject = kind === 'verify' ? 'Verify your Swatch email' : 'Set your Swatch password';
  const action = kind === 'verify' ? 'verify your email address' : 'set a new password';
  try {
    const response = await connectors.proxy('resend', '/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: authEmailFrom,
        to: [to],
        subject,
        text: `Welcome to Swatch.\n\nUse this link to ${action}:\n${url}\n\nIf you did not request this, ignore this email. This link expires in one hour.`,
        ...(process.env.SWATCH_AUTH_EMAIL_REPLY_TO ? { reply_to: process.env.SWATCH_AUTH_EMAIL_REPLY_TO } : {}),
      }),
    });
    if (!response.ok) throw new Error('Email delivery rejected');
    // Do not log recipients, URLs, tokens, provider responses, or credentials.
  } catch {
    logger.error('Account email could not be sent; check Resend sender configuration and delivery limits');
    throw emailDeliveryError();
  }
}
