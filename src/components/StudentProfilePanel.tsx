import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';

interface StudentProfileData {
  student_code?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  address?: string | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  pin_code?: string | null;
  education_level?: string | null;
  class_or_course?: string | null;
  institution_name?: string | null;
  board_or_university?: string | null;
  academic_year?: string | null;
  previous_qualification?: string | null;
  academic_score?: string | null;
  profile_completion_pct?: number | null;
  verification_status?: string | null;
}

interface StudentDocumentItem {
  id: string;
  doc_type: string;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
  verified?: boolean | null;
  uploaded_at?: string | null;
}

type DocTypeOption = 'photo' | 'id_proof' | 'marksheet' | 'bonafide' | 'resume' | 'other';

const DOC_TYPE_LABELS: Record<DocTypeOption, string> = {
  photo: 'Passport Photo',
  id_proof: 'Government ID Proof',
  marksheet: 'Marksheet / Certificate',
  bonafide: 'Bonafide Certificate',
  resume: 'Resume / CV',
  other: 'Other Exam Document',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function formatDateInput(value?: string | null): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDocType(docType: string): string {
  if (docType in DOC_TYPE_LABELS) {
    return DOC_TYPE_LABELS[docType as DocTypeOption];
  }
  return docType.replace(/_/g, ' ');
}

export function StudentProfilePanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docMessage, setDocMessage] = useState<string | null>(null);

  const [studentCode, setStudentCode] = useState('');
  const [completionPct, setCompletionPct] = useState(0);
  const [verificationStatus, setVerificationStatus] = useState('pending');

  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');

  const [educationLevel, setEducationLevel] = useState('');
  const [classOrCourse, setClassOrCourse] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [boardOrUniversity, setBoardOrUniversity] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [previousQualification, setPreviousQualification] = useState('');
  const [academicScore, setAcademicScore] = useState('');

  const [documents, setDocuments] = useState<StudentDocumentItem[]>([]);
  const [docType, setDocType] = useState<DocTypeOption>('photo');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  const applyProfile = useCallback((profile: StudentProfileData | null | undefined) => {
    if (!profile) return;
    setStudentCode(profile.student_code ?? '');
    setCompletionPct(Number(profile.profile_completion_pct ?? 0));
    setVerificationStatus(profile.verification_status ?? 'pending');
    setDateOfBirth(formatDateInput(profile.date_of_birth));
    setGender(profile.gender ?? '');
    setFatherName(profile.father_name ?? '');
    setMotherName(profile.mother_name ?? '');
    setPinCode(profile.pin_code ?? '');
    setAddress(profile.address ?? '');
    setCity(profile.city ?? '');
    setDistrict(profile.district ?? '');
    setStateName(profile.state ?? '');
    setEducationLevel(profile.education_level ?? '');
    setClassOrCourse(profile.class_or_course ?? '');
    setInstitutionName(profile.institution_name ?? '');
    setBoardOrUniversity(profile.board_or_university ?? '');
    setAcademicYear(profile.academic_year ?? '');
    setPreviousQualification(profile.previous_qualification ?? '');
    setAcademicScore(profile.academic_score ?? '');
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, docsRes] = await Promise.all([
        fetch('/api/ngo/student/profile', { credentials: 'include' }),
        fetch('/api/ngo/student/documents', { credentials: 'include' }),
      ]);

      if (!profileRes.ok) {
        const body = await profileRes.json().catch(() => ({}));
        throw new Error(body.error || 'Could not load your student profile.');
      }
      const profileJson = await profileRes.json().catch(() => ({}));
      if (profileJson?.profile) applyProfile(profileJson.profile);

      if (docsRes.ok) {
        const docsJson = await docsRes.json().catch(() => ({}));
        setDocuments(Array.isArray(docsJson.documents) ? docsJson.documents : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile details.');
    } finally {
      setLoading(false);
    }
  }, [applyProfile]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const res = await fetch('/api/ngo/student/profile', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateOfBirth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
          gender: gender.trim(),
          fatherName: fatherName.trim(),
          motherName: motherName.trim(),
          address: address.trim(),
          state: stateName.trim(),
          district: district.trim(),
          city: city.trim(),
          pinCode: pinCode.trim(),
          educationLevel: educationLevel.trim(),
          classOrCourse: classOrCourse.trim(),
          institutionName: institutionName.trim(),
          boardOrUniversity: boardOrUniversity.trim(),
          academicYear: academicYear.trim(),
          previousQualification: previousQualification.trim(),
          academicScore: academicScore.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not save profile changes.');
      }
      applyProfile(body.profile);
      setSaveMessage('Profile details saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile details.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    setDocError(null);
    setDocMessage(null);

    if (!selectedFile) {
      setDocError('Please choose a PDF, JPG, or PNG file to upload.');
      return;
    }
    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setDocError('File size must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const buffer = await selectedFile.arrayBuffer();
      const params = new URLSearchParams({
        docType,
        filename: selectedFile.name,
      });
      const res = await fetch(`/api/ngo/student/documents?${params.toString()}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: buffer,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Document upload failed.');
      }
      if (body.document) {
        setDocuments((prev) => [body.document, ...prev]);
      } else {
        await loadAll();
      }
      setSelectedFile(null);
      setFileInputKey((prev) => prev + 1);
      setDocMessage(`${formatDocType(docType)} uploaded successfully.`);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not upload document.');
    } finally {
      setUploading(false);
    }
  };

  const normalizedPct = Math.max(0, Math.min(100, Math.round(completionPct)));
  const isVerified = verificationStatus.toLowerCase() === 'verified';

  if (loading) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
        Loading your personal, academic, and document details…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Profile completeness</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Keep your personal, academic, and document records ready for upcoming exam applications.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {studentCode && (
              <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-bold text-slate-700">
                ID: {studentCode}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                isVerified
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isVerified ? 'Profile Verified' : 'Verification: Pending'}
            </span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Completed</span>
            <span className="text-emerald-700">{normalizedPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-700 to-emerald-600 transition-all duration-300"
              style={{ width: `${normalizedPct}%` }}
            />
          </div>
        </div>
      </article>

      <form onSubmit={handleSaveProfile} className="space-y-5">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}
        {saveMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {saveMessage}
          </div>
        )}

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-blue-100 text-blue-800">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Personal & Contact Details</h2>
              <p className="text-xs text-slate-500">Used to pre-verify identity details across your exam forms.</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Date of Birth</span>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Gender</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">PIN Code (6 digits)</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 462001"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Father&apos;s Name</span>
              <input
                type="text"
                placeholder="Father's full name"
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Mother&apos;s Name</span>
              <input
                type="text"
                placeholder="Mother's full name"
                value={motherName}
                onChange={(e) => setMotherName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">City</span>
              <input
                type="text"
                placeholder="City / Town"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm sm:col-span-2 lg:col-span-3">
              <span className="font-semibold text-slate-700">Address</span>
              <input
                type="text"
                placeholder="House number, street, locality"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">District</span>
              <input
                type="text"
                placeholder="District"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">State</span>
              <input
                type="text"
                placeholder="State"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-800">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Academic Details</h2>
              <p className="text-xs text-slate-500">Your current school, college, and qualification record for examinations.</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Education Level</span>
              <input
                type="text"
                placeholder="e.g. 12th, Undergraduate, Diploma"
                value={educationLevel}
                onChange={(e) => setEducationLevel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Class / Course</span>
              <input
                type="text"
                placeholder="e.g. Class 12, B.Sc, B.Tech"
                value={classOrCourse}
                onChange={(e) => setClassOrCourse(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Academic Year</span>
              <input
                type="text"
                placeholder="e.g. 2025-26"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="font-semibold text-slate-700">School / College / Organisation Name</span>
              <input
                type="text"
                placeholder="Current school or college name"
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Board / University</span>
              <input
                type="text"
                placeholder="e.g. CBSE, MP Board, RGPV"
                value={boardOrUniversity}
                onChange={(e) => setBoardOrUniversity(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="font-semibold text-slate-700">Previous Qualification</span>
              <input
                type="text"
                placeholder="e.g. Class 10th / Class 12th"
                value={previousQualification}
                onChange={(e) => setPreviousQualification(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="font-semibold text-slate-700">Score / Percentage</span>
              <input
                type="text"
                placeholder="e.g. 84% or 8.2 CGPA"
                value={academicScore}
                onChange={(e) => setAcademicScore(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save Profile Details'}
            </button>
          </div>
        </article>
      </form>

      <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-800">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Exam Documents</h2>
            <p className="text-xs text-slate-500">
              Upload your photo, ID proof, and marksheets (PDF, JPG, or PNG up to 5 MB).
            </p>
          </div>
        </div>

        <form onSubmit={handleUploadDocument} className="mt-5 grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <label className="block text-sm">
            <span className="font-semibold text-slate-700">Document Type</span>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocTypeOption)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {(Object.keys(DOC_TYPE_LABELS) as DocTypeOption[]).map((key) => (
                <option key={key} value={key}>
                  {DOC_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="font-semibold text-slate-700">Select File</span>
            <input
              key={fileInputKey}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-bold file:text-slate-700 hover:file:bg-slate-200"
            />
          </label>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </form>

        {docError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {docError}
          </p>
        )}
        {docMessage && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {docMessage}
          </p>
        )}

        <div className="mt-5">
          {documents.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
              No exam documents uploaded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{doc.file_name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDocType(doc.doc_type)} · {formatFileSize(doc.size_bytes)}
                      {doc.uploaded_at ? ` · ${new Date(doc.uploaded_at).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.verified && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        Verified
                      </span>
                    )}
                    <a
                      href={`/api/ngo/student/documents/${encodeURIComponent(doc.id)}/content`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50"
                    >
                      View
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
