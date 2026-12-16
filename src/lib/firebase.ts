import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AuditReportResult, PublicSavedReport, SpendBand } from '../shared/types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function generateSafeId(prefix: string): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 14);
  return `${prefix}_${token}`;
}

/**
 * Persists a strictly PII-free optimization snapshot under /reports/{reportId}.
 */
export async function savePublicReport(report: AuditReportResult): Promise<string> {
  const reportId = generateSafeId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      schemaVersion: report.schemaVersion,
      lines: report.lines,
      summary: report.summary,
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadPublicReport(reportId: string): Promise<PublicSavedReport | null> {
  const path = `reports/${reportId}`;
  try {
    const snap = await getDoc(doc(db, 'reports', reportId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      reportId: String(data.reportId ?? reportId),
      schemaVersion: 1,
      lines: data.lines ?? [],
      summary: data.summary,
      createdAt:
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface LeadSubmissionPayload {
  reportId: string;
  email: string;
  companyName?: string;
  role?: string;
  monthlySpendBand: SpendBand;
  estimatedAnnualSavings: number;
  wantsPriceAlerts: boolean;
  wantsMeterlineCall: boolean;
}

/**
 * Persists lead PII strictly in isolated write-only /leads/{leadId}.
 */
export async function saveLeadCapture(payload: LeadSubmissionPayload): Promise<string> {
  const leadId = generateSafeId('lead');
  const path = `leads/${leadId}`;
  const docBody: Record<string, unknown> = {
    leadId,
    reportId: payload.reportId,
    email: payload.email.trim().slice(0, 254),
    monthlySpendBand: payload.monthlySpendBand,
    estimatedAnnualSavings: Math.max(0, Number(payload.estimatedAnnualSavings) || 0),
    wantsPriceAlerts: Boolean(payload.wantsPriceAlerts),
    wantsMeterlineCall: Boolean(payload.wantsMeterlineCall),
    createdAt: serverTimestamp(),
  };
  if (payload.companyName && payload.companyName.trim().length > 0) {
    docBody.companyName = payload.companyName.trim().slice(0, 120);
  }
  if (payload.role && payload.role.trim().length > 0) {
    docBody.role = payload.role.trim().slice(0, 80);
  }

  try {
    await setDoc(doc(db, 'leads', leadId), docBody);
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
