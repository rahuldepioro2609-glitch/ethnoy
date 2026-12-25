import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_UPLOAD_BYTES,
  validateUploadFile,
  validateUploadFiles,
} from './ngoUploadValidation';
import {
  NGO_LANG_STORAGE_KEY,
  getStoredNgoLang,
  setStoredNgoLang,
  tNgo,
} from './ngoI18n';
import { mapHrefToPage } from '../components/site/NgoSiteTemplate';

function makeFakeFile(name: string, type: string, size: number): File {
  return { name, type, size } as unknown as File;
}

test('BUG-003: validateUploadFile rejects 0-byte files in EN and HI', () => {
  const emptyPdf = makeFakeFile('empty.pdf', 'application/pdf', 0);
  const resEn = validateUploadFile(emptyPdf, { lang: 'en' });
  assert.equal(resEn.valid, false);
  assert.ok(resEn.error && resEn.error.toLowerCase().includes('empty'));

  const resHi = validateUploadFile(emptyPdf, { lang: 'hi' });
  assert.equal(resHi.valid, false);
  assert.ok(resHi.error && resHi.error.length > 0);
});

test('BUG-003: validateUploadFile enforces 5 MB boundary accurately', () => {
  const exact5Mb = makeFakeFile('exact5mb.pdf', 'application/pdf', DEFAULT_MAX_UPLOAD_BYTES);
  assert.equal(validateUploadFile(exact5Mb).valid, true);

  const over5Mb = makeFakeFile('scan.pdf', 'application/pdf', DEFAULT_MAX_UPLOAD_BYTES + 1);
  const res = validateUploadFile(over5Mb);
  assert.equal(res.valid, false);
  assert.ok(res.error && res.error.includes('5'));
});

test('BUG-003: validateUploadFile rejects unsupported extensions and spoofed MIME types', () => {
  const exe = makeFakeFile('payload.exe', 'application/x-msdownload', 2048);
  assert.equal(validateUploadFile(exe).valid, false);

  const spoofedExt = makeFakeFile('script.html', 'application/pdf', 2048);
  assert.equal(validateUploadFile(spoofedExt).valid, false);

  const spoofedMime = makeFakeFile('doc.pdf', 'text/javascript', 2048);
  assert.equal(validateUploadFile(spoofedMime).valid, false);
});

test('BUG-003: validateUploadFile accepts valid PDF, JPEG, PNG, WEBP and filters mixed batches', () => {
  const validFiles = [
    makeFakeFile('receipt.pdf', 'application/pdf', 1024 * 120),
    makeFakeFile('photo.jpg', 'image/jpeg', 1024 * 80),
    makeFakeFile('id.png', 'image/png', 1024 * 90),
    makeFakeFile('doc.webp', 'image/webp', 1024 * 60),
    makeFakeFile('no-mime.pdf', '', 1024 * 40),
  ];
  for (const file of validFiles) {
    const res = validateUploadFile(file);
    assert.equal(res.valid, true, `Expected ${file.name} to be valid`);
  }
  const batch = validateUploadFiles(validFiles);
  assert.equal(batch.errors.length, 0);
  assert.equal(batch.validFiles.length, validFiles.length);

  const mixed = validateUploadFiles([
    validFiles[0],
    makeFakeFile('bad.exe', 'application/octet-stream', 500),
    makeFakeFile('zero.png', 'image/png', 0),
  ]);
  assert.equal(mixed.validFiles.length, 1);
  assert.equal(mixed.errors.length, 2);
});

test('BUG-002: tNgo returns distinct EN and HI translations and falls back cleanly', () => {
  const keys = [
    'header.donateNow',
    'header.applyHub',
    'header.utilityTools',
    'header.noSearchResults',
    'hero.eduForAll',
    'hero.skillDev',
    'hero.womenEmp',
    'impact.liveCounter',
    'footer.quickLinks',
    'common.routeNotFound',
  ];
  for (const k of keys) {
    const enVal = tNgo('en', k);
    const hiVal = tNgo('hi', k);
    assert.ok(enVal.length > 0 && enVal !== k, `Missing EN for ${k}`);
    assert.ok(hiVal.length > 0 && hiVal !== k, `Missing HI for ${k}`);
    assert.notEqual(hiVal, enVal, `HI should differ from EN for ${k}`);
  }

  const fallback = tNgo('hi', 'nonexistent.key.test', 'Fallback Text');
  assert.equal(fallback, 'Fallback Text');
});

test('BUG-002: getStoredNgoLang and setStoredNgoLang persist across storage and update document lang', () => {
  assert.equal(NGO_LANG_STORAGE_KEY, 'growindia_ngo_lang');
  assert.equal(getStoredNgoLang(), 'en');

  const store = new Map<string, string>();
  const mockWindow = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    },
  };
  const mockDocument = { documentElement: { lang: 'en' } };
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  try {
    (globalThis as Record<string, unknown>).window = mockWindow;
    (globalThis as Record<string, unknown>).document = mockDocument;

    setStoredNgoLang('hi');
    assert.equal(store.get(NGO_LANG_STORAGE_KEY), 'hi');
    assert.equal(mockDocument.documentElement.lang, 'hi');
    assert.equal(getStoredNgoLang(), 'hi');

    setStoredNgoLang('en');
    assert.equal(store.get(NGO_LANG_STORAGE_KEY), 'en');
    assert.equal(mockDocument.documentElement.lang, 'en');
    assert.equal(getStoredNgoLang(), 'en');
  } finally {
    if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWin;
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDoc;
  }
});

test('BUG-005: mapHrefToPage maps all key NGO routes and returns null for empty or unknown queries', () => {
  assert.equal(mapHrefToPage('', ''), null);
  assert.equal(mapHrefToPage('   ', '   '), null);
  assert.equal(mapHrefToPage('apply hub', ''), 'apply-hub');
  assert.equal(mapHrefToPage('utility tools', ''), 'utility-tools');
  assert.equal(mapHrefToPage('photo resizer', ''), 'utility-tools');
  assert.equal(mapHrefToPage('cgpa calculator', ''), 'utility-tools');
  assert.equal(mapHrefToPage('80g receipt', ''), 'donate');
  assert.equal(mapHrefToPage('skill development', ''), 'skill-development');
  assert.equal(mapHrefToPage('women empowerment', ''), 'women-empowerment');
  assert.equal(mapHrefToPage('downloads', ''), 'downloads');
  assert.equal(mapHrefToPage('policies', ''), 'policies');
  assert.equal(mapHrefToPage('internship', ''), 'internship');
  assert.equal(mapHrefToPage('health camp', ''), 'health-camps');
  assert.equal(mapHrefToPage('completely-unknown-xyz-123', ''), null);
});
