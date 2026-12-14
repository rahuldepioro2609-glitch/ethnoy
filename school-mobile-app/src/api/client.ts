import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { DEFAULT_API_BASE_URL } from '../config';
import type {
  AttendanceRecord,
  AttendanceRosterItem,
  AuthSession,
  DashboardResponse,
  FeeItem,
  HomeworkItem,
  LiveClassItem,
  NoticeItem,
  PdfMaterialItem,
  RecordedVideoItem,
  ReportCardItem,
  SchoolAccount,
  SchoolAppRole,
  SchoolBranding,
  TestItem,
} from '../types';

const TOKEN_KEY = 'eltnoy_school_mobile_token_v1';
const BASE_URL_KEY = 'eltnoy_school_mobile_api_url_v1';

let memoryToken: string | null = null;
let memoryBaseUrl: string = DEFAULT_API_BASE_URL;

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(key, value);
  }
}

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  try {
    const val = await SecureStore.getItemAsync(key);
    if (val !== null) return val;
  } catch {
    // Fallback below
  }
  return AsyncStorage.getItem(key);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore
  }
  await AsyncStorage.removeItem(key);
}

export async function loadApiBaseUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(BASE_URL_KEY);
  memoryBaseUrl = (saved || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  return memoryBaseUrl;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const clean = url.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
  memoryBaseUrl = clean;
  await AsyncStorage.setItem(BASE_URL_KEY, clean);
  return clean;
}

export function getCurrentApiBaseUrl(): string {
  return memoryBaseUrl;
}

export async function loadStoredToken(): Promise<string | null> {
  memoryToken = await secureGet(TOKEN_KEY);
  return memoryToken;
}

export async function saveStoredToken(token: string): Promise<void> {
  memoryToken = token;
  await secureSet(TOKEN_KEY, token);
}

export async function clearStoredToken(): Promise<void> {
  memoryToken = null;
  await secureDelete(TOKEN_KEY);
}

async function requestJson<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const baseUrl = memoryBaseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    Accept: 'application/json',
    // ELTNOY institution surface requires matching Origin header on mutating requests
    Origin: baseUrl,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.auth !== false && memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const schoolApi = {
  lookupInstitute(code: string) {
    return requestJson<{ institute: SchoolBranding }>(
      `/api/mobile/v1/school/institutes?code=${encodeURIComponent(code.trim())}`,
      { auth: false },
    );
  },

  listInstitutes() {
    return requestJson<{ institutes: SchoolBranding[] }>(
      '/api/mobile/v1/school/institutes',
      { auth: false },
    );
  },

  async login(payload: {
    instituteCode: string;
    role: SchoolAppRole;
    loginId: string;
    password: string;
    deviceName?: string;
  }): Promise<AuthSession> {
    const data = await requestJson<AuthSession>('/api/mobile/v1/school/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    });
    await saveStoredToken(data.token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await requestJson('/api/mobile/v1/school/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless of network failure
    }
    await clearStoredToken();
  },

  me() {
    return requestJson<{
      account: SchoolAccount;
      institute: SchoolBranding;
      linkedStudent: SchoolAccount | null;
    }>('/api/mobile/v1/school/me');
  },

  dashboard() {
    return requestJson<DashboardResponse>('/api/mobile/v1/school/dashboard');
  },

  lms() {
    return requestJson<{
      liveClasses: LiveClassItem[];
      recordedVideos: RecordedVideoItem[];
      pdfMaterials: PdfMaterialItem[];
      tests: TestItem[];
    }>('/api/mobile/v1/school/lms');
  },

  createLiveClass(payload: {
    title: string;
    subject: string;
    batchName: string;
    provider: 'youtube_live' | 'zoom' | 'obs' | 'eltnoy';
    scheduleLabel: string;
    joinUrl?: string;
  }) {
    return requestJson<{ liveClass: LiveClassItem }>('/api/mobile/v1/school/lms/live-classes', {
      method: 'POST',
      body: payload,
    });
  },

  attendance(date?: string) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return requestJson<{
      records?: AttendanceRecord[];
      summary?: { total: number; present: number; absent: number; late: number; percent: number };
      date?: string;
      roster?: AttendanceRosterItem[];
    }>(`/api/mobile/v1/school/attendance${query}`);
  },

  markAttendance(payload: {
    attendanceDate?: string;
    batchName?: string;
    entries: Array<{ studentAccountId: string; status: 'present' | 'absent' | 'late'; remarks?: string }>;
  }) {
    return requestJson<{ saved: boolean; date: string; count: number }>(
      '/api/mobile/v1/school/attendance/mark',
      { method: 'POST', body: payload },
    );
  },

  homework() {
    return requestJson<{ homework: HomeworkItem[] }>('/api/mobile/v1/school/homework');
  },

  createHomework(payload: {
    batchName: string;
    subject: string;
    title: string;
    description?: string;
    dueDate?: string;
    attachmentUrl?: string;
  }) {
    return requestJson<{ homework: HomeworkItem }>('/api/mobile/v1/school/homework', {
      method: 'POST',
      body: payload,
    });
  },

  fees() {
    return requestJson<{
      fees: FeeItem[];
      summary: { totalPaidInr: number; totalPendingInr: number };
    }>('/api/mobile/v1/school/fees');
  },

  createFee(payload: {
    studentAccountId: string;
    feeTitle: string;
    termLabel?: string;
    amountInr: number;
    dueDate?: string;
    status?: 'pending' | 'paid' | 'overdue';
    paymentMode?: string;
  }) {
    return requestJson('/api/mobile/v1/school/fees', {
      method: 'POST',
      body: payload,
    });
  },

  updateFeeStatus(
    feeId: string,
    payload: { status: 'pending' | 'paid' | 'overdue'; paymentMode?: string; receiptRef?: string },
  ) {
    return requestJson(`/api/mobile/v1/school/fees/${feeId}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  notices() {
    return requestJson<{ notices: NoticeItem[] }>('/api/mobile/v1/school/notices');
  },

  createNotice(payload: {
    title: string;
    body?: string;
    audience: 'all' | 'students' | 'parents' | 'teachers';
    priority: 'normal' | 'important' | 'urgent';
  }) {
    return requestJson<{ notice: NoticeItem }>('/api/mobile/v1/school/notices', {
      method: 'POST',
      body: payload,
    });
  },

  reportCards() {
    return requestJson<{ reportCards: ReportCardItem[] }>('/api/mobile/v1/school/report-cards');
  },

  createReportCard(payload: {
    studentAccountId: string;
    examTitle: string;
    subject: string;
    marksObtained: number;
    maxMarks: number;
    grade?: string;
    remarks?: string;
  }) {
    return requestJson('/api/mobile/v1/school/report-cards', {
      method: 'POST',
      body: payload,
    });
  },

  directory() {
    return requestJson<{ accounts: SchoolAccount[] }>('/api/mobile/v1/school/directory');
  },

  createAccount(payload: {
    role: SchoolAppRole;
    fullName: string;
    loginId: string;
    password: string;
    mobile?: string;
    email?: string;
    classOrBatch?: string;
    rollOrEmpCode?: string;
    linkedStudentAccountId?: string | null;
  }) {
    return requestJson<{ account: SchoolAccount }>('/api/mobile/v1/school/accounts', {
      method: 'POST',
      body: payload,
    });
  },
};
