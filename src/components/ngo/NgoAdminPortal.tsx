// Institute Admin NGO Management — integrated inside the existing Institute (`center`) dashboard.
// Strictly tenant-isolated by authenticated `institute_id` on `/api/ngo/admin/*`.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  HeartHandshake,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface NgoOverview {
  totalStudents: number;
  totalVolunteers: number;
  totalMembers: number;
  scholarshipApplications: number;
  freeEducationApplications: number;
  jobApplications: number;
  contactEnquiries: number;
  pendingApprovals: number;
}

interface AdminApplication {
  id: string;
  application_code: string;
  user_id: string;
  applicant_name: string;
  contact_email: string;
  program_type: 'scholarship' | 'free_education' | 'job';
  sub_category: string;
  status: string;
  review_notes: string;
  fee_paise: number;
  created_at: string;
}

interface AdminStudent {
  user_id: string;
  student_code: string;
  display_name: string;
  contact_email: string;
  education_level: string;
  class_or_course: string;
  city: string;
  state: string;
  profile_completion_pct: number;
  verification_status: string;
  created_at: string;
}

interface AdminVolunteer {
  user_id: string;
  volunteer_code: string;
  display_name: string;
  contact_email: string;
  qualification: string;
  occupation: string;
  skills: string[];
  preferred_location: string;
  availability: string;
  verification_status: string;
  created_at: string;
}

interface AdminEnquiry {
  id: string;
  full_name: string;
  mobile: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

type AdminNgoTab = 'overview' | 'applications' | 'students' | 'volunteers' | 'enquiries' | 'actions';

export const NgoAdminPortal: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminNgoTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<NgoOverview | null>(null);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [volunteers, setVolunteers] = useState<AdminVolunteer[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);

  const [programFilter, setProgramFilter] = useState<string>('all');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Volunteer assignment form
  const [assignVolId, setAssignVolId] = useState('');
  const [assignForm, setAssignForm] = useState({ projectTitle: '', roleTitle: 'Field Volunteer', location: '', hoursLogged: 0, activityNotes: '' });

  // Certificate & Notification forms
  const [certForm, setCertForm] = useState({
    userId: '',
    recipientRole: 'candidate' as 'candidate' | 'volunteer' | 'member',
    certificateType: 'scholarship' as 'membership' | 'scholarship' | 'free_education' | 'volunteer' | 'appreciation',
    title: '',
  });
  const [notifForm, setNotifForm] = useState({
    userId: '',
    title: '',
    body: '',
    category: 'general',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, appRes, stuRes, volRes, enqRes] = await Promise.all([
        apiRequest<{ overview: NgoOverview }>('/api/ngo/admin/overview'),
        apiRequest<{ applications: AdminApplication[] }>('/api/ngo/admin/applications'),
        apiRequest<{ students: AdminStudent[] }>('/api/ngo/admin/students'),
        apiRequest<{ volunteers: AdminVolunteer[] }>('/api/ngo/admin/volunteers'),
        apiRequest<{ enquiries: AdminEnquiry[] }>('/api/ngo/admin/enquiries'),
      ]);
      setOverview(ovRes.overview);
      setApplications(appRes.applications ?? []);
      setStudents(stuRes.students ?? []);
      setVolunteers(volRes.volunteers ?? []);
      setEnquiries(enqRes.enquiries ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load NGO admin portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateApplicationStatus = async (id: string, status: 'under_review' | 'approved' | 'rejected') => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/applications/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reviewNotes: reviewNotes[id] ?? '' }),
      });
      setNotice(`Application marked as ${status.replace(/_/g, ' ')}.`);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update application status.');
    }
  };

  const updateVerification = async (kind: 'students' | 'volunteers', userId: string, verificationStatus: 'verified' | 'rejected') => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/${kind}/${encodeURIComponent(userId)}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      });
      setNotice(`${kind === 'students' ? 'Student' : 'Volunteer'} marked as ${verificationStatus}.`);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update verification status.');
    }
  };

  const handleAssignVolunteer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignVolId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/volunteers/${encodeURIComponent(assignVolId)}/assignments`, {
        method: 'POST',
        body: JSON.stringify({
          projectTitle: assignForm.projectTitle.trim(),
          roleTitle: assignForm.roleTitle.trim(),
          location: assignForm.location.trim(),
          status: 'assigned',
          hoursLogged: Number(assignForm.hoursLogged) || 0,
          activityNotes: assignForm.activityNotes.trim(),
        }),
      });
      setNotice('Volunteer project assignment created.');
      setAssignForm({ projectTitle: '', roleTitle: 'Field Volunteer', location: '', hoursLogged: 0, activityNotes: '' });
      setAssignVolId('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not assign volunteer project.');
    }
  };

  const handleIssueCertificate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ certificate: { certificate_code: string } }>('/api/ngo/admin/certificates', {
        method: 'POST',
        body: JSON.stringify({
          userId: certForm.userId.trim(),
          recipientRole: certForm.recipientRole,
          certificateType: certForm.certificateType,
          title: certForm.title.trim(),
        }),
      });
      setNotice(`Certificate issued! Verification Code: ${res.certificate.certificate_code}`);
      setCertForm((prev) => ({ ...prev, title: '' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not issue certificate.');
    }
  };

  const handleSendNotification = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          userId: notifForm.userId.trim(),
          title: notifForm.title.trim(),
          body: notifForm.body.trim(),
          category: notifForm.category.trim() || 'general',
        }),
      });
      setNotice('Notification sent successfully.');
      setNotifForm((prev) => ({ ...prev, title: '', body: '' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send notification.');
    }
  };

  const filteredApps = programFilter === 'all'
    ? applications
    : applications.filter((a) => a.program_type === programFilter);

  const recipientOptions = [
    ...students.map((s) => ({ id: s.user_id, label: `Student: ${s.display_name} (${s.student_code})` })),
    ...volunteers.map((v) => ({ id: v.user_id, label: `Volunteer: ${v.display_name} (${v.volunteer_code})` })),
  ];

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-200 bg-gradient-to-r from-[#240B52] via-[#3B1E8C] to-[#15803D] p-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/15">
            <HeartHandshake className="h-6 w-6 text-emerald-300" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-purple-200">Tenant-Scoped NGO Operations</p>
            <h2 className="text-xl font-black">NGO Applications, Volunteers &amp; Enquiries</h2>
            <p className="mt-0.5 text-xs text-purple-100">Manage only your organization&apos;s students, volunteers, scholarship/free-education/job applications, certificates, and enquiries.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-700" />{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {([
          { id: 'overview', label: 'Overview', icon: ShieldCheck },
          { id: 'applications', label: `Applications (${applications.length})`, icon: ClipboardList },
          { id: 'students', label: `Students (${students.length})`, icon: GraduationCap },
          { id: 'volunteers', label: `Volunteers (${volunteers.length})`, icon: Users },
          { id: 'enquiries', label: `Enquiries (${enquiries.length})`, icon: Mail },
          { id: 'actions', label: 'Certificates & Alerts', icon: Award },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                activeTab === t.id ? 'bg-[#2E1065] text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Registered Students', value: overview?.totalStudents ?? 0, tone: 'text-[#240B52]' },
            { label: 'Volunteers', value: overview?.totalVolunteers ?? 0, tone: 'text-[#15803D]' },
            { label: 'Pending Approvals', value: overview?.pendingApprovals ?? 0, tone: 'text-amber-700' },
            { label: 'Contact Enquiries', value: overview?.contactEnquiries ?? 0, tone: 'text-sky-700' },
            { label: 'Scholarship Applications', value: overview?.scholarshipApplications ?? 0, tone: 'text-[#5B21B6]' },
            { label: 'Free Education Apps', value: overview?.freeEducationApplications ?? 0, tone: 'text-emerald-700' },
            { label: 'Job Applications', value: overview?.jobApplications ?? 0, tone: 'text-blue-700' },
            { label: 'Memberships', value: overview?.totalMembers ?? 0, tone: 'text-purple-700' },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-bold text-slate-500">{card.label}</p>
              <p className={`mt-2 text-2xl font-black ${card.tone}`}>{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Program Applications Review Queue</h3>
            <select
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">All Programs</option>
              <option value="scholarship">Scholarship</option>
              <option value="free_education">Free Education</option>
              <option value="job">Job Applications</option>
            </select>
          </div>
          {filteredApps.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No applications found.</p>
          ) : (
            <div className="space-y-3">
              {filteredApps.map((app) => (
                <article key={app.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase text-[#5B21B6]">{app.program_type.replace(/_/g, ' ')} · {app.application_code}</p>
                      <h4 className="text-sm font-extrabold text-[#1E1B4B]">{app.applicant_name}</h4>
                      <p className="text-xs text-slate-500">{app.contact_email || 'No email'} · {new Date(app.created_at).toLocaleDateString('en-IN')}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize text-slate-700">{app.status.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      value={reviewNotes[app.id] ?? app.review_notes ?? ''}
                      onChange={(e) => setReviewNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                      placeholder="Optional review note…"
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button type="button" onClick={() => void updateApplicationStatus(app.id, 'under_review')} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">Under Review</button>
                    <button type="button" onClick={() => void updateApplicationStatus(app.id, 'approved')} className="rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#166534]">Approve</button>
                    <button type="button" onClick={() => void updateApplicationStatus(app.id, 'rejected')} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100">Reject</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STUDENTS */}
      {activeTab === 'students' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-extrabold text-[#1E1B4B]">Registered Organization Students</h3>
          {students.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No students linked to your organization yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Education</th>
                    <th className="p-3">Profile</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <tr key={s.user_id}>
                      <td className="p-3">
                        <p className="font-bold text-[#1E1B4B]">{s.display_name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{s.student_code} · {s.contact_email || '—'}</p>
                      </td>
                      <td className="p-3 text-slate-600">{s.education_level || '—'}{s.class_or_course ? ` · ${s.class_or_course}` : ''}</td>
                      <td className="p-3 font-bold text-[#15803D]">{s.profile_completion_pct}%</td>
                      <td className="p-3 font-bold capitalize">{s.verification_status}</td>
                      <td className="space-x-2 p-3 text-right">
                        <button type="button" onClick={() => void updateVerification('students', s.user_id, 'verified')} className="rounded-lg bg-[#15803D] px-2.5 py-1 text-[11px] font-bold text-white">Verify</button>
                        <button type="button" onClick={() => void updateVerification('students', s.user_id, 'rejected')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-bold text-rose-700">Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VOLUNTEERS */}
      {activeTab === 'volunteers' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Organization Volunteers</h3>
            {volunteers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No volunteers registered for your organization yet.</p>
            ) : (
              <div className="space-y-3">
                {volunteers.map((v) => (
                  <article key={v.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                    <div>
                      <p className="text-sm font-extrabold text-[#1E1B4B]">{v.display_name} <span className="font-mono text-xs text-slate-500">({v.volunteer_code})</span></p>
                      <p className="text-xs text-slate-600">{v.qualification || '—'} · {v.availability || 'Flexible'} · Skills: {(v.skills ?? []).join(', ') || '—'}</p>
                      <p className="mt-0.5 text-[11px] font-bold capitalize text-emerald-700">Status: {v.verification_status}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void updateVerification('volunteers', v.user_id, 'verified')} className="rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-bold text-white">Verify</button>
                      <button type="button" onClick={() => void updateVerification('volunteers', v.user_id, 'rejected')} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700">Reject</button>
                      <button type="button" onClick={() => setAssignVolId(v.user_id)} className="rounded-lg bg-[#2E1065] px-3 py-1.5 text-xs font-bold text-white">Assign Project</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {assignVolId && (
            <form onSubmit={(e) => void handleAssignVolunteer(e)} className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/40 p-5 shadow-xs">
              <h4 className="text-sm font-extrabold text-[#240B52]">Assign Field Project to Volunteer</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <input required value={assignForm.projectTitle} onChange={(e) => setAssignForm((f) => ({ ...f, projectTitle: e.target.value }))} placeholder="Project Title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input required value={assignForm.roleTitle} onChange={(e) => setAssignForm((f) => ({ ...f, roleTitle: e.target.value }))} placeholder="Role Title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input value={assignForm.location} onChange={(e) => setAssignForm((f) => ({ ...f, location: e.target.value }))} placeholder="Location" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input type="number" min={0} value={assignForm.hoursLogged} onChange={(e) => setAssignForm((f) => ({ ...f, hoursLogged: Number(e.target.value) }))} placeholder="Hours Logged" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <textarea rows={2} value={assignForm.activityNotes} onChange={(e) => setAssignForm((f) => ({ ...f, activityNotes: e.target.value }))} placeholder="Activity notes…" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              <div className="flex gap-2">
                <button type="submit" className="rounded-lg bg-[#2E1065] px-4 py-2 text-xs font-bold text-white">Save Assignment</button>
                <button type="button" onClick={() => setAssignVolId('')} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-extrabold text-[#1E1B4B]">Website Contact Enquiries</h3>
          {enquiries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No contact enquiries submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {enquiries.map((e) => (
                <article key={e.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#1E1B4B]">{e.subject}</p>
                      <p className="text-xs text-slate-500">{e.full_name} · {e.mobile} · {e.email}</p>
                    </div>
                    <span className="text-xs text-slate-500">{new Date(e.created_at).toLocaleString('en-IN')}</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-700">{e.message}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CERTIFICATES & NOTIFICATIONS */}
      {activeTab === 'actions' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(e) => void handleIssueCertificate(e)} className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]"><Award className="h-5 w-5 text-[#15803D]" /> Issue Verifiable Certificate</h3>
            <label className="block text-xs font-bold text-slate-700">
              Recipient
              <select required value={certForm.userId} onChange={(e) => setCertForm((f) => ({ ...f, userId: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">Select student or volunteer</option>
                {recipientOptions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Recipient Role
                <select value={certForm.recipientRole} onChange={(e) => setCertForm((f) => ({ ...f, recipientRole: e.target.value as typeof certForm.recipientRole }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                  <option value="candidate">Student</option>
                  <option value="volunteer">Volunteer</option>
                  <option value="member">Member</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Certificate Type
                <select value={certForm.certificateType} onChange={(e) => setCertForm((f) => ({ ...f, certificateType: e.target.value as typeof certForm.certificateType }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                  <option value="scholarship">Scholarship</option>
                  <option value="free_education">Free Education</option>
                  <option value="volunteer">Volunteer</option>
                  <option value="membership">Membership</option>
                  <option value="appreciation">Appreciation</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Certificate Title *
              <input required minLength={3} value={certForm.title} onChange={(e) => setCertForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Certificate of Volunteer Appreciation 2026" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#166534]">
              <Award className="h-4 w-4" /> Issue Certificate
            </button>
          </form>

          <form onSubmit={(e) => void handleSendNotification(e)} className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]"><Bell className="h-5 w-5 text-[#5B21B6]" /> Send Portal Notification</h3>
            <label className="block text-xs font-bold text-slate-700">
              Recipient
              <select required value={notifForm.userId} onChange={(e) => setNotifForm((f) => ({ ...f, userId: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">Select student or volunteer</option>
                {recipientOptions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Notification Title *
              <input required minLength={2} value={notifForm.title} onChange={(e) => setNotifForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Scholarship Verification Update" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Message *
              <textarea required minLength={2} rows={3} value={notifForm.body} onChange={(e) => setNotifForm((f) => ({ ...f, body: e.target.value }))} placeholder="Write the update to display in the recipient's dashboard…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#2E1065] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#3B1E8C]">
              <Send className="h-4 w-4" /> Send Notification
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
