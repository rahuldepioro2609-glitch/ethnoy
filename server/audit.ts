// A-11 / A-12 / A-13: the single writer and reader for the platform audit trail (`audit_events`,
// server/auditEventsMigration.sql). Design: docs/architecture/audit-infrastructure-proposal.md.
//
// Rules enforced here:
// - Every action has a contract: its category, resource type, retention class and an allow-list of
//   metadata keys with types. Unknown keys, wrong types and secret-like keys are refused, so a
//   password, one-time code, token, cookie, answer or file content can never be recorded by mistake.
// - A successful action is recorded on the SAME transaction client as the action itself (A-11): the
//   caller passes its transaction client, and a failed audit insert throws, which rolls the action
//   back. Passing the shared pool is refused.
// - Actor names and contact details are never copied into a row; the viewer looks names up at read
//   time (data minimisation, proposal OD-4).
// - Nothing here exposes a read path: the viewer routes (server/auditRoutes.ts) are Super Admin only
//   (A-12).
//
// This module imports no database pool, so database-free stores (authVerificationStore) can use it.
import type { Request } from 'express';
import type { Pool, PoolClient } from 'pg';
import type { AuthenticatedRequest } from './auth.js';

type MetadataType = 'string' | 'integer' | 'boolean' | 'string[]';

interface AuditContract {
  readonly category: 'auth' | 'account' | 'organization' | 'permission' | 'application' | 'review' | 'publishing'
    | 'document' | 'exam' | 'finance' | 'payment' | 'admin' | 'security' | 'audit' | 'operations';
  readonly resourceType: string;
  readonly retention: 'security' | 'financial' | 'governance' | 'access' | 'operational';
  readonly metadata: Readonly<Record<string, MetadataType>>;
  /** Metadata keys that must be present. */
  readonly required?: readonly string[];
}

/** Free text typed by a person (for example a rejection reason): optional and length-limited. */
const REASON_TEXT_MAX = 500;
const STRING_MAX = 200;
const LIST_MAX = 50;

export const AUDIT_CONTRACTS = Object.freeze({
  // Publishing (A-04, A-05, A-06, A-17)
  'notice.created': { category: 'publishing', resourceType: 'notice', retention: 'governance', metadata: { category: 'string', reference_number: 'string', is_published: 'boolean' } },
  'notice.publication_changed': { category: 'publishing', resourceType: 'notice', retention: 'governance', metadata: { is_published: 'boolean' }, required: ['is_published'] },
  'admit_cards.imported': { category: 'publishing', resourceType: 'admit_card_batch', retention: 'governance', metadata: { row_count: 'integer', exam_codes: 'string[]' }, required: ['row_count'] },
  'admit_card.assigned': { category: 'publishing', resourceType: 'application', retention: 'governance', metadata: { exam_code: 'string', center_code: 'string' } },
  'answer_keys.imported': { category: 'publishing', resourceType: 'answer_key_batch', retention: 'governance', metadata: { row_count: 'integer', exam_codes: 'string[]', returned_to_draft: 'integer' }, required: ['row_count'] },
  'answer_key.publication_changed': { category: 'publishing', resourceType: 'answer_key', retention: 'governance', metadata: { is_published: 'boolean', question_count: 'integer' }, required: ['is_published'] },
  'online_exams.imported': { category: 'publishing', resourceType: 'online_exam_batch', retention: 'governance', metadata: { row_count: 'integer', exam_codes: 'string[]', returned_to_draft: 'integer' }, required: ['row_count'] },
  'online_exam.publication_changed': { category: 'publishing', resourceType: 'online_exam', retention: 'governance', metadata: { is_published: 'boolean', question_count: 'integer' }, required: ['is_published'] },
  'results.imported': { category: 'publishing', resourceType: 'result_batch', retention: 'governance', metadata: { row_count: 'integer', exam_codes: 'string[]', returned_to_draft: 'integer' }, required: ['row_count'] },
  'result.written': { category: 'publishing', resourceType: 'result', retention: 'governance', metadata: { exam_code: 'string', returned_to_draft: 'boolean' } },
  'result.publication_changed': { category: 'publishing', resourceType: 'result', retention: 'governance', metadata: { is_published: 'boolean', exam_code: 'string' }, required: ['is_published'] },
  // Exams (A-18: any Official may create; publishing is recorded as a field change)
  'exam.created': { category: 'exam', resourceType: 'exam', retention: 'governance', metadata: { exam_code: 'string', is_published: 'boolean' } },
  'exam.updated': { category: 'exam', resourceType: 'exam', retention: 'governance', metadata: { exam_code: 'string', is_published: 'boolean' } },
  'checkin.recorded': { category: 'exam', resourceType: 'center_checkin', retention: 'governance', metadata: { status: 'string', exam_code: 'string' } },
  // Institutions (A-01 and the Institute workspace)
  'institution.status_changed': { category: 'organization', resourceType: 'institution', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string', reason_text: 'string' }, required: ['new_status'] },
  'institution.changes_requested': { category: 'review', resourceType: 'institution', retention: 'governance', metadata: { affected_count: 'integer' }, required: ['affected_count'] },
  'institution.resubmitted': { category: 'organization', resourceType: 'institution', retention: 'governance', metadata: {} },
  'institution.form_submitted': { category: 'organization', resourceType: 'institute_form', retention: 'governance', metadata: { form_type: 'string' } },
  'institution.form_decided': { category: 'review', resourceType: 'institute_form', retention: 'governance', metadata: { decision: 'string' }, required: ['decision'] },
  'institution.profile_change_requested': { category: 'organization', resourceType: 'profile_change', retention: 'governance', metadata: { changed_fields: 'string[]', request_number: 'string' } },
  'institution.profile_change_decided': { category: 'review', resourceType: 'profile_change', retention: 'governance', metadata: { decision: 'string', changed_fields: 'string[]', request_number: 'string' }, required: ['decision'] },
  'institution.profile_change_status_changed': { category: 'review', resourceType: 'profile_change', retention: 'governance', metadata: { request_number: 'string', previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'institution.profile_change_document_added': { category: 'document', resourceType: 'profile_change', retention: 'governance', metadata: { request_number: 'string', media_type: 'string', size_bytes: 'integer' }, required: ['request_number'] },
  'institute_website.updated': { category: 'organization', resourceType: 'institute_website', retention: 'governance', metadata: { changed_fields: 'string[]' }, required: ['changed_fields'] },
  'institute_website.status_changed': { category: 'review', resourceType: 'institute_website', retention: 'governance', metadata: { slug: 'string', previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'institute_website.media_changed': { category: 'document', resourceType: 'institute_website', retention: 'governance', metadata: { kind: 'string', change: 'string' }, required: ['kind', 'change'] },
  'institute_website.notice_changed': { category: 'publishing', resourceType: 'institute_website_notice', retention: 'governance', metadata: { change: 'string', is_published: 'boolean' }, required: ['change'] },
  'institution.verification_decided': { category: 'review', resourceType: 'institution', retention: 'governance', metadata: { decision: 'string', previous_status: 'string', reason_text: 'string' }, required: ['decision'] },
  // Applications (A-08 keeps contact details out; only statuses are recorded)
  'application.status_changed': { category: 'application', resourceType: 'application', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'application.ownership_linked': { category: 'application', resourceType: 'application', retention: 'governance', metadata: { verification_method: 'string' } },
  // Merit List Engine foundation: draft versions and exports (no publication route exists, ML-6).
  'merit_list.snapshot_created': { category: 'publishing', resourceType: 'merit_list_snapshot', retention: 'governance', metadata: { exam_code: 'string', version: 'integer', entry_count: 'integer', excluded_count: 'integer', tie_group_count: 'integer', issue_count: 'integer' }, required: ['exam_code', 'version'] },
  'merit_list.exported': { category: 'publishing', resourceType: 'merit_list_snapshot', retention: 'access', metadata: { exam_code: 'string', version: 'integer', row_count: 'integer' }, required: ['exam_code', 'version'] },
  // Finance (A-02, A-03). The ledger stays authoritative; these rows are never summed.
  'wallet.credited': { category: 'finance', resourceType: 'wallet_entry', retention: 'financial', metadata: { amount_paise: 'integer', payment_reference: 'string' }, required: ['amount_paise'] },
  'withdrawal.requested': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: { amount_paise: 'integer' }, required: ['amount_paise'] },
  'withdrawal.approved': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: { amount_paise: 'integer', previous_status: 'string' } },
  'withdrawal.rejected': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: { amount_paise: 'integer', previous_status: 'string' } },
  // AL-4.8: a refused payment (maker-checker and related rules), recorded outside the rolled-back transaction.
  'withdrawal.payment_refused': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: { amount_paise: 'integer', approver_user_id: 'string' } },
  // Proposal §7 failure contracts: recorded after the rollback through recordRefusedAuditEvent.
  'wallet.credit_failed': { category: 'finance', resourceType: 'wallet_entry', retention: 'financial', metadata: { amount_paise: 'integer', payment_reference: 'string' } },
  'withdrawal.payment_failed': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: {} },
  'withdrawal.paid': { category: 'finance', resourceType: 'withdrawal', retention: 'financial', metadata: { amount_paise: 'integer', approver_user_id: 'string', transfer_reference: 'string' }, required: ['approver_user_id'] },
  // Administration
  'helpdesk.ticket_updated': { category: 'admin', resourceType: 'feedback', retention: 'operational', metadata: { new_status: 'string' } },
  'data_export.generated': { category: 'admin', resourceType: 'data_export', retention: 'access', metadata: { sheet_count: 'integer', row_count: 'integer' }, required: ['row_count'] },
  // Documents (A-09)
  'document.review_recorded': { category: 'document', resourceType: 'document_version', retention: 'governance', metadata: { decision_code: 'string', document_id: 'string' } },
  // Sessions (sign-in events live in auth_verification_events; sign-out is recorded here)
  'session.logged_out': { category: 'auth', resourceType: 'session', retention: 'security', metadata: {} },
  // The viewer records its own use (no recursion: reads never trigger reads)
  'audit.searched': { category: 'audit', resourceType: 'audit_log', retention: 'access', metadata: { result_count: 'integer', filter_keys: 'string[]' }, required: ['result_count'] },
  // Institute Workspace (D-02; documentation/WORKSPACE_STATUS.md). organizationId is the Institute. Codes,
  // counts, statuses and reasons only: never candidate names, contact details, scores with names, or
  // question content.
  'workspace_exam.created': { category: 'exam', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', new_status: 'string', exam_type: 'string' }, required: ['exam_code'] },
  // Edits to a draft or returned examination: the names of the changed columns ('exam_config' for the wizard
  // configuration), never their values.
  'workspace_exam.updated': { category: 'exam', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', changed_fields: 'string[]', previous_status: 'string', new_status: 'string', exam_type: 'string' }, required: ['changed_fields', 'new_status'] },
  'workspace_exam.status_changed': { category: 'exam', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', previous_status: 'string', new_status: 'string', reason_text: 'string' }, required: ['new_status'] },
  'workspace_exam.approved': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', previous_status: 'string', new_status: 'string' }, required: ['exam_code'] },
  'workspace_exam.changes_requested': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', previous_status: 'string', new_status: 'string', reason_text: 'string' }, required: ['exam_code'] },
  'workspace_exam.published': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', previous_status: 'string', new_status: 'string' }, required: ['exam_code'] },
  'workspace_results.written': { category: 'exam', resourceType: 'institute_result', retention: 'governance', metadata: { exam_code: 'string', roll_number: 'string', version: 'integer', corrected: 'boolean' }, required: ['roll_number'] },
  'workspace_results.marked_ready': { category: 'exam', resourceType: 'institute_result', retention: 'governance', metadata: { roll_number: 'string', previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'workspace_results.approved': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['exam_code'] },
  'workspace_results.published': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['exam_code'] },
  'workspace_results.returned': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['exam_code'] },
  'workspace_admit_cards.generated': { category: 'exam', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['row_count'] },
  'workspace_admit_cards.released': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['exam_code'] },
  'workspace_admit_cards.revoked': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { exam_code: 'string', row_count: 'integer' }, required: ['exam_code'] },
  // D-02 refusals of an Institute's attempt to approve, publish or release (recorded with outcome 'denied').
  'workspace_publication.refused': { category: 'publishing', resourceType: 'institute_exam', retention: 'governance', metadata: { target: 'string', requested_status: 'string' }, required: ['target'] },
  'workspace_application.created': { category: 'application', resourceType: 'institute_application', retention: 'governance', metadata: { application_number: 'string', new_status: 'string' }, required: ['application_number'] },
  'workspace_application.reviewed': { category: 'review', resourceType: 'institute_application', retention: 'governance', metadata: { application_number: 'string', previous_status: 'string', new_status: 'string', reason_text: 'string' }, required: ['new_status'] },
  'workspace_question.created': { category: 'exam', resourceType: 'institute_question', retention: 'governance', metadata: { question_type: 'string', new_status: 'string' }, required: ['new_status'] },
  'workspace_question.bulk_moderated': { category: 'exam', resourceType: 'institute_question', retention: 'governance', metadata: { new_status: 'string', row_count: 'integer' }, required: ['new_status', 'row_count'] },
  // Question Bank stage 2: one event per saved import (imported or refused for row problems). Counts only.
  'workspace_question.imported': { category: 'exam', resourceType: 'institute_question_import', retention: 'governance', metadata: { source: 'string', status: 'string', row_count: 'integer', error_count: 'integer', new_status: 'string' }, required: ['status', 'row_count'] },
  // Question Bank stage 3: question sets (names stay out of the trail; counts and statuses only).
  'workspace_question_set.created': { category: 'exam', resourceType: 'institute_question_set', retention: 'governance', metadata: {} },
  'workspace_question_set.updated': { category: 'exam', resourceType: 'institute_question_set', retention: 'governance', metadata: { version: 'integer' }, required: ['version'] },
  'workspace_question_set.questions_changed': { category: 'exam', resourceType: 'institute_question_set', retention: 'governance', metadata: { change: 'string', row_count: 'integer', question_count: 'integer' }, required: ['change', 'row_count'] },
  'workspace_question_set.status_changed': { category: 'exam', resourceType: 'institute_question_set', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  // Question Bank stage 4: section-based papers (counts, versions and statuses only; never titles or content).
  'workspace_section_paper.created': { category: 'exam', resourceType: 'institute_section_paper', retention: 'governance', metadata: { section_count: 'integer' }, required: ['section_count'] },
  'workspace_section_paper.updated': { category: 'exam', resourceType: 'institute_section_paper', retention: 'governance', metadata: { version: 'integer', section_count: 'integer' }, required: ['version'] },
  'workspace_section_paper.build_generated': { category: 'exam', resourceType: 'institute_section_paper', retention: 'governance', metadata: { build_number: 'integer', question_count: 'integer' }, required: ['build_number', 'question_count'] },
  'workspace_section_paper.build_finalized': { category: 'exam', resourceType: 'institute_section_paper', retention: 'governance', metadata: { build_number: 'integer' }, required: ['build_number'] },
  'workspace_section_paper.answer_key_viewed': { category: 'exam', resourceType: 'institute_section_paper', retention: 'governance', metadata: { build_number: 'integer' }, required: ['build_number'] },
  // Results & Records: counts, types and statuses only (no candidate names, IDs, marks or amounts).
  'workspace_record_list.created': { category: 'exam', resourceType: 'institute_record_list', retention: 'governance', metadata: { record_type: 'string' }, required: ['record_type'] },
  'workspace_record_list.edited': { category: 'exam', resourceType: 'institute_record_list', retention: 'governance', metadata: { version: 'integer' }, required: ['version'] },
  'workspace_record_list.records_changed': { category: 'exam', resourceType: 'institute_record_list', retention: 'governance', metadata: { change: 'string', row_count: 'integer', skipped_count: 'integer' }, required: ['change', 'row_count'] },
  'workspace_record_list.merit_generated': { category: 'exam', resourceType: 'institute_record_list', retention: 'governance', metadata: { version: 'integer', row_count: 'integer', criterion: 'string' }, required: ['version'] },
  'workspace_record_list.status_changed': { category: 'review', resourceType: 'institute_record_list', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string', row_count: 'integer' }, required: ['new_status'] },
  'workspace_record_list.exported': { category: 'exam', resourceType: 'institute_record_list', retention: 'governance', metadata: { row_count: 'integer' }, required: ['row_count'] },
  'record_review.decided': { category: 'review', resourceType: 'institute_record_list', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string', row_count: 'integer', reason_text: 'string' }, required: ['new_status'] },
  'workspace_attendance.exported': { category: 'exam', resourceType: 'institute_attendance', retention: 'governance', metadata: { row_count: 'integer', exam_code: 'string' }, required: ['row_count'] },
  // Institute Settings & Support (2026-11-29). Codes, categories, statuses and dates only; never ticket text,
  // review remarks, document contents, contacts or file names.
  'document.uploaded': { category: 'document', resourceType: 'document_version', retention: 'governance', metadata: { category: 'string', version: 'integer', replaced: 'boolean' }, required: ['category'] },
  'document.decision_recorded': { category: 'review', resourceType: 'document_version', retention: 'governance', metadata: { decision: 'string', category: 'string', version: 'integer' }, required: ['decision'] },
  'institute_certificate.issued': { category: 'review', resourceType: 'institute_certificate', retention: 'governance', metadata: { certificate_code: 'string', valid_till: 'string' }, required: ['certificate_code'] },
  'institute_certificate.revoked': { category: 'review', resourceType: 'institute_certificate', retention: 'governance', metadata: { certificate_code: 'string' }, required: ['certificate_code'] },
  'institute_compliance.recorded': { category: 'review', resourceType: 'institute_compliance', retention: 'governance', metadata: { compliance_category: 'string', status: 'string', valid_till: 'string' }, required: ['compliance_category', 'status'] },
  'support_ticket.created': { category: 'organization', resourceType: 'support_ticket', retention: 'operational', metadata: { ticket_code: 'string', ticket_category: 'string', priority: 'string' }, required: ['ticket_code'] },
  'support_ticket.replied': { category: 'organization', resourceType: 'support_ticket', retention: 'operational', metadata: { ticket_code: 'string', side: 'string', new_status: 'string' }, required: ['ticket_code', 'side'] },
  'support_ticket.status_changed': { category: 'admin', resourceType: 'support_ticket', retention: 'operational', metadata: { ticket_code: 'string', previous_status: 'string', new_status: 'string', priority: 'string' }, required: ['ticket_code', 'new_status'] },
  'support_ticket.attachment_added': { category: 'document', resourceType: 'support_ticket', retention: 'operational', metadata: { ticket_code: 'string', side: 'string', media_type: 'string', size_bytes: 'integer' }, required: ['ticket_code'] },
  'support_settings.updated': { category: 'admin', resourceType: 'support_settings', retention: 'governance', metadata: { changed_fields: 'string[]' }, required: ['changed_fields'] },
  'workspace_question.edited': { category: 'exam', resourceType: 'institute_question', retention: 'governance', metadata: { previous_status: 'string', version: 'integer' }, required: ['version'] },
  // ELTNOY Super Admin review of Institute questions (Product Owner decision 2026-11-29). Counts and reason only.
  'question_review.decided': { category: 'review', resourceType: 'institute_question', retention: 'governance', metadata: { new_status: 'string', row_count: 'integer', institute_count: 'integer', reason_text: 'string' }, required: ['new_status', 'row_count'] },
  'workspace_question.moderated': { category: 'review', resourceType: 'institute_question', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'workspace_paper.locked': { category: 'exam', resourceType: 'institute_paper', retention: 'governance', metadata: { question_count: 'integer' } },
  'workspace_attendance.marked': { category: 'exam', resourceType: 'institute_attendance_mark', retention: 'governance', metadata: { exam_code: 'string', status: 'string', reason_text: 'string' }, required: ['status'] },
  'workspace_interview.scheduled': { category: 'review', resourceType: 'institute_interview', retention: 'governance', metadata: { scheduled_date: 'string' }, required: ['scheduled_date'] },
  'workspace_interview.cancelled': { category: 'review', resourceType: 'institute_interview', retention: 'governance', metadata: { previous_date: 'string', reason_text: 'string' }, required: ['reason_text'] },
  'workspace_interview.rescheduled': { category: 'review', resourceType: 'institute_interview', retention: 'governance', metadata: { previous_date: 'string', new_date: 'string', reason_text: 'string' }, required: ['new_date', 'reason_text'] },
  'workspace_scorecard.submitted': { category: 'review', resourceType: 'institute_interview', retention: 'governance', metadata: {} },
  'workspace_training.course_created': { category: 'operations', resourceType: 'institute_training_course', retention: 'operational', metadata: { module_count: 'integer' } },
  'workspace_training.learner_enrolled': { category: 'operations', resourceType: 'institute_training_course', retention: 'operational', metadata: {} },
  'workspace_training.session_scheduled': { category: 'operations', resourceType: 'institute_training_session', retention: 'operational', metadata: { scheduled_date: 'string' }, required: ['scheduled_date'] },
  'workspace_cbt_incident.reviewed': { category: 'review', resourceType: 'institute_cbt_incident', retention: 'governance', metadata: { review_status: 'string', reason_text: 'string' }, required: ['review_status'] },
  'workspace_refund.withdrawn': { category: 'finance', resourceType: 'institute_refund', retention: 'financial', metadata: {} },
  'workspace_refund.requested': { category: 'finance', resourceType: 'institute_refund', retention: 'financial', metadata: { amount_paise: 'integer' }, required: ['amount_paise'] },
  // Coordinator names and contact details stay in the branch row; the event records the code and what changed.
  'workspace_branch.created': { category: 'organization', resourceType: 'institute_branch', retention: 'governance', metadata: { branch_code: 'string' }, required: ['branch_code'] },
  'workspace_branch.updated': { category: 'organization', resourceType: 'institute_branch', retention: 'governance', metadata: { branch_code: 'string', changed_fields: 'string[]', new_status: 'string' }, required: ['changed_fields'] },
  'workspace_app_form.created': { category: 'application', resourceType: 'institute_app_form', retention: 'governance', metadata: { version: 'integer', new_status: 'string', field_count: 'integer' }, required: ['new_status'] },
  'workspace_app_form.status_changed': { category: 'application', resourceType: 'institute_app_form', retention: 'governance', metadata: { version: 'integer', new_status: 'string' }, required: ['new_status'] },
  'workspace_admit_card_template.created': { category: 'exam', resourceType: 'institute_admit_card_template', retention: 'governance', metadata: { show_photo: 'boolean', show_qr: 'boolean' } },
  // Tender to Question Paper (2026-11-29): codes, counts and statuses only; never question text or answers.
  'workspace_tender.created': { category: 'exam', resourceType: 'institute_tender', retention: 'governance', metadata: { tender_code: 'string', question_type: 'string', required_count: 'integer' }, required: ['tender_code'] },
  'workspace_tender.updated': { category: 'exam', resourceType: 'institute_tender', retention: 'governance', metadata: { tender_code: 'string', changed_fields: 'string[]' }, required: ['changed_fields'] },
  'workspace_tender.status_changed': { category: 'exam', resourceType: 'institute_tender', retention: 'governance', metadata: { tender_code: 'string', previous_status: 'string', new_status: 'string', reason_text: 'string' }, required: ['new_status'] },
  'workspace_tender.question_submitted': { category: 'exam', resourceType: 'institute_question', retention: 'governance', metadata: { tender_code: 'string', question_type: 'string', difficulty: 'string' }, required: ['tender_code'] },
  'workspace_tender.questions_reviewed': { category: 'review', resourceType: 'institute_tender', retention: 'governance', metadata: { tender_code: 'string', new_status: 'string', row_count: 'integer', reason_text: 'string' }, required: ['new_status', 'row_count'] },
  'workspace_paper.version_generated': { category: 'exam', resourceType: 'institute_paper', retention: 'governance', metadata: { tender_code: 'string', version: 'integer', question_count: 'integer' }, required: ['version', 'question_count'] },
  'workspace_paper.version_finalized': { category: 'exam', resourceType: 'institute_paper', retention: 'governance', metadata: { tender_code: 'string', version: 'integer' }, required: ['version'] },
  'workspace_paper.answer_key_viewed': { category: 'exam', resourceType: 'institute_paper', retention: 'governance', metadata: { tender_code: 'string', version: 'integer' }, required: ['version'] },
  'workspace_paper.created': { category: 'exam', resourceType: 'institute_paper', retention: 'governance', metadata: { question_count: 'integer', duration_minutes: 'integer' }, required: ['question_count'] },
  'workspace_report.saved': { category: 'operations', resourceType: 'institute_saved_report', retention: 'operational', metadata: { dataset: 'string', output_format: 'string' }, required: ['dataset'] },
  // Subscription & Payments module
  'subscription.payment_submitted': { category: 'payment', resourceType: 'subscription_payment', retention: 'financial', metadata: { payment_ref: 'string', package_code: 'string', amount_paise: 'integer', payment_type: 'string' }, required: ['payment_ref', 'package_code', 'amount_paise'] },
  'subscription.payment_verified': { category: 'payment', resourceType: 'subscription_payment', retention: 'financial', metadata: { payment_ref: 'string', package_code: 'string', amount_paise: 'integer', validity_years: 'integer' }, required: ['payment_ref', 'package_code', 'amount_paise'] },
  'subscription.payment_rejected': { category: 'payment', resourceType: 'subscription_payment', retention: 'financial', metadata: { payment_ref: 'string', reason_text: 'string' }, required: ['payment_ref', 'reason_text'] },
  'subscription.resubmission_requested': { category: 'payment', resourceType: 'subscription_payment', retention: 'financial', metadata: { payment_ref: 'string', reason_text: 'string' }, required: ['payment_ref', 'reason_text'] },
  'subscription.settings_updated': { category: 'admin', resourceType: 'subscription_settings', retention: 'governance', metadata: { changed_fields: 'string[]', gst_rate_bps: 'integer' }, required: ['changed_fields'] },
  'subscription.package_updated': { category: 'admin', resourceType: 'subscription_package', retention: 'governance', metadata: { package_code: 'string', base_fee_paise: 'integer', validity_years: 'integer' }, required: ['package_code'] },
  'subscription.service_pricing_updated': { category: 'admin', resourceType: 'service_pricing', retention: 'governance', metadata: { service_code: 'string', display_label: 'string' }, required: ['service_code'] },
  'subscription.homepage_listing_updated': { category: 'admin', resourceType: 'institute_homepage_listing', retention: 'governance', metadata: { is_approved: 'boolean', is_visible: 'boolean', display_order: 'integer' } },
  'subscription.domain_renewal_updated': { category: 'finance', resourceType: 'domain_renewal', retention: 'financial', metadata: { new_status: 'string', annual_fee_paise: 'integer' }, required: ['new_status'] },
  // Single-use Form-Fee Coupons & Website Custom Domain / White-Label
  'form_coupon.created': { category: 'finance', resourceType: 'form_fee_coupon', retention: 'financial', metadata: { quantity: 'integer', payment_channel: 'string', exam_code: 'string' }, required: ['quantity', 'payment_channel'] },
  'form_coupon.revoked': { category: 'finance', resourceType: 'form_fee_coupon', retention: 'financial', metadata: { coupon_code: 'string' }, required: ['coupon_code'] },
  'institute_website.domain_changed': { category: 'organization', resourceType: 'institute_website', retention: 'financial', metadata: { custom_domain: 'string', new_status: 'string' }, required: ['new_status'] },
  'institute_website.branding_changed': { category: 'finance', resourceType: 'institute_website', retention: 'financial', metadata: { branding_removed: 'boolean', new_status: 'string', fee_paise: 'integer' }, required: ['new_status'] },
  // NGO Portal Phase 1 (server/ngoPortal.ts): statuses, codes, and categories only — no PII.
  'ngo_application.status_changed': { category: 'review', resourceType: 'ngo_program_application', retention: 'governance', metadata: { application_code: 'string', program_type: 'string', previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'ngo_student.verification_changed': { category: 'review', resourceType: 'student_profile', retention: 'governance', metadata: { student_code: 'string', new_status: 'string', wallet_credited: 'boolean' }, required: ['new_status'] },
  'ngo_volunteer.verification_changed': { category: 'review', resourceType: 'volunteer_profile', retention: 'governance', metadata: { volunteer_code: 'string', new_status: 'string', wallet_credited: 'boolean' }, required: ['new_status'] },
  'ngo_partnership.payment_reviewed': { category: 'review', resourceType: 'ngo_contact_enquiry', retention: 'governance', metadata: { decision: 'string', wallet_credited: 'boolean', utr_number: 'string' }, required: ['decision'] },
  'ngo_volunteer.assignment_created': { category: 'operations', resourceType: 'ngo_volunteer_assignment', retention: 'operational', metadata: { volunteer_code: 'string', status: 'string' }, required: ['status'] },
  'ngo_certificate.issued': { category: 'review', resourceType: 'ngo_certificate', retention: 'governance', metadata: { certificate_code: 'string', certificate_type: 'string', recipient_role: 'string' }, required: ['certificate_code', 'certificate_type'] },
  'ngo_notification.sent': { category: 'operations', resourceType: 'ngo_notification', retention: 'operational', metadata: { category: 'string' }, required: ['category'] },
  'ngo_staff.created': { category: 'operations', resourceType: 'ngo_staff_member', retention: 'governance', metadata: { staff_code: 'string', role_label: 'string' }, required: ['staff_code'] },
  'ngo_staff.status_changed': { category: 'review', resourceType: 'ngo_staff_member', retention: 'governance', metadata: { new_status: 'string' }, required: ['new_status'] },
  'ngo_live_meet.created': { category: 'operations', resourceType: 'ngo_live_meeting', retention: 'operational', metadata: { room_code: 'string', status: 'string' }, required: ['room_code', 'status'] },
  'ngo_live_meet.status_changed': { category: 'operations', resourceType: 'ngo_live_meeting', retention: 'operational', metadata: { room_code: 'string', status: 'string' }, required: ['room_code', 'status'] },
  'ngo_campaign.created': { category: 'operations', resourceType: 'ngo_crowdfunding_campaign', retention: 'governance', metadata: { campaign_code: 'string', pillar: 'string', status: 'string' }, required: ['campaign_code', 'status'] },
  'ngo_campaign.updated': { category: 'operations', resourceType: 'ngo_crowdfunding_campaign', retention: 'governance', metadata: { campaign_code: 'string', status: 'string' }, required: ['campaign_code', 'status'] },
  // Document Utility Pack (5 free files trial, Credit Packs + 18% GST, Yearly Unlimited)
  'doc_utility.trial_activated': { category: 'operations', resourceType: 'doc_utility_pack', retention: 'operational', metadata: { free_files: 'integer' }, required: ['free_files'] },
  'doc_utility.activation_requested': { category: 'payment', resourceType: 'doc_utility_pack', retention: 'financial', metadata: { plan_id: 'string', utr_number: 'string', fee_paise: 'integer', gst_percent: 'integer', subtotal_inr: 'integer', gst_inr: 'integer', total_inr: 'integer', credits: 'integer', validity_days: 'integer' }, required: ['utr_number', 'fee_paise'] },
  'doc_utility.approve': { category: 'payment', resourceType: 'doc_utility_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', credits_added: 'integer', credits_balance: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  'doc_utility.reject': { category: 'payment', resourceType: 'doc_utility_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', credits_added: 'integer', credits_balance: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  'doc_utility.revoke': { category: 'payment', resourceType: 'doc_utility_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', credits_added: 'integer', credits_balance: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  // 9-Step CSR Funding Application Portal
  'csr_funding.application_saved': { category: 'application', resourceType: 'csr_funding_application', retention: 'governance', metadata: { reference_code: 'string', status: 'string', csr_requested_inr: 'integer' }, required: ['reference_code', 'status'] },
  'csr_funding.status_updated': { category: 'review', resourceType: 'csr_funding_application', retention: 'governance', metadata: { reference_code: 'string', status: 'string', note: 'string' }, required: ['reference_code', 'status'] },
  // Launch Scholarship & Job Recruitment Portal
  'launch_portal.item_saved': { category: 'application', resourceType: 'launch_portal_item', retention: 'governance', metadata: { reference_code: 'string', kind: 'string', status: 'string', title: 'string' }, required: ['reference_code', 'kind', 'status'] },
  'launch_portal.test_columns_updated': { category: 'exam', resourceType: 'launch_portal_item', retention: 'governance', metadata: { reference_code: 'string', columns_count: 'integer' }, required: ['reference_code', 'columns_count'] },
  'launch_portal.pdf_unlocked': { category: 'payment', resourceType: 'launch_portal_item', retention: 'financial', metadata: { reference_code: 'string', method: 'string', amount_inr: 'integer' }, required: ['reference_code', 'method'] },
  'launch_portal.decision_recorded': { category: 'review', resourceType: 'launch_portal_item', retention: 'governance', metadata: { reference_code: 'string', kind: 'string', status: 'string', remarks: 'string', allow_pdf_download: 'boolean' }, required: ['reference_code', 'status'] },
  'launch_portal.download_access_updated': { category: 'review', resourceType: 'launch_portal_item', retention: 'governance', metadata: { reference_code: 'string', allow_pdf_download: 'boolean', updated_by: 'string' }, required: ['reference_code', 'allow_pdf_download'] },
  // LMS Cloud Storage Purchase Lifecycle (server-verified, idempotent)
  'lms_storage.purchase_initiated': { category: 'payment', resourceType: 'lms_storage_purchase', retention: 'financial', metadata: { order_id: 'string', plan_id: 'string', amount_paise: 'integer', currency: 'string', added_gb: 'integer', status: 'string', verification_source: 'string' }, required: ['order_id', 'plan_id', 'amount_paise', 'status'] },
  'lms_storage.payment_verified': { category: 'payment', resourceType: 'lms_storage_purchase', retention: 'financial', metadata: { order_id: 'string', plan_id: 'string', payment_id: 'string', amount_paise: 'integer', currency: 'string', status: 'string', verification_source: 'string', reason_text: 'string' }, required: ['order_id', 'plan_id', 'amount_paise'] },
  'lms_storage.purchase_fulfilled': { category: 'payment', resourceType: 'lms_storage_purchase', retention: 'financial', metadata: { order_id: 'string', plan_id: 'string', payment_id: 'string', added_gb: 'integer', amount_paise: 'integer', currency: 'string', status: 'string', verification_source: 'string' }, required: ['order_id', 'plan_id', 'added_gb'] },
  'lms_storage.purchase_failed': { category: 'payment', resourceType: 'lms_storage_purchase', retention: 'financial', metadata: { order_id: 'string', plan_id: 'string', payment_id: 'string', amount_paise: 'integer', currency: 'string', status: 'string', verification_source: 'string', reason_text: 'string' }, required: ['order_id', 'status'] },
  'lms_storage.purchase_refunded': { category: 'payment', resourceType: 'lms_storage_purchase', retention: 'financial', metadata: { order_id: 'string', plan_id: 'string', payment_id: 'string', added_gb: 'integer', amount_paise: 'integer', currency: 'string', status: 'string', verification_source: 'string', reason_text: 'string' }, required: ['order_id', 'plan_id', 'added_gb'] },
  // NGO Funding Engine (Proof-of-Impact Ledger, Peer-to-Peer Fundraisers, CSR Pitch PDF)
  'ngo_funding.ledger_created': { category: 'finance', resourceType: 'ngo_impact_ledger', retention: 'financial', metadata: { proof_code: 'string', category: 'string', amount_paise: 'integer' }, required: ['proof_code', 'amount_paise'] },
  'ngo_funding.ledger_updated': { category: 'finance', resourceType: 'ngo_impact_ledger', retention: 'financial', metadata: { proof_code: 'string', is_published: 'boolean', removed: 'boolean' }, required: ['proof_code'] },
  'ngo_funding.p2p_created': { category: 'operations', resourceType: 'ngo_peer_fundraiser', retention: 'governance', metadata: { fundraiser_code: 'string', goal_paise: 'integer' }, required: ['fundraiser_code', 'goal_paise'] },
  'ngo_funding.p2p_updated': { category: 'operations', resourceType: 'ngo_peer_fundraiser', retention: 'governance', metadata: { fundraiser_code: 'string', status: 'string', raised_paise: 'integer' }, required: ['fundraiser_code'] },
  'ngo_funding.csr_pitch_generated': { category: 'document', resourceType: 'ngo_csr_pitch', retention: 'operational', metadata: { target_company: 'string', ask_paise: 'integer' }, required: ['target_company'] },
  // NGO Paid Social Media Manager (Phase 4)
  'ngo_social.activation_requested': { category: 'payment', resourceType: 'ngo_social_pack', retention: 'financial', metadata: { plan_id: 'string', utr_number: 'string', fee_paise: 'integer' }, required: ['plan_id', 'utr_number', 'fee_paise'] },
  'ngo_social.approve': { category: 'payment', resourceType: 'ngo_social_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  'ngo_social.reject': { category: 'payment', resourceType: 'ngo_social_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  'ngo_social.revoke': { category: 'payment', resourceType: 'ngo_social_pack', retention: 'financial', metadata: { action: 'string', plan_id: 'string', note: 'string', expires_at: 'string' }, required: ['action'] },
  'ngo_social.channels_updated': { category: 'operations', resourceType: 'ngo_social_pack', retention: 'operational', metadata: { connected_count: 'integer' }, required: ['connected_count'] },
  'ngo_social.post_created': { category: 'publishing', resourceType: 'ngo_social_post', retention: 'operational', metadata: { post_code: 'string', status: 'string', platforms: 'string[]' }, required: ['post_code', 'status'] },
  'ngo_social.post_updated': { category: 'publishing', resourceType: 'ngo_social_post', retention: 'operational', metadata: { post_code: 'string', status: 'string', removed: 'boolean' }, required: ['post_code'] },
  // NGO E-Test Portal (Phase 5)
  'ngo_etest.exam_created': { category: 'exam', resourceType: 'ngo_etest', retention: 'governance', metadata: { exam_code: 'string', category: 'string', status: 'string', question_count: 'integer' }, required: ['exam_code', 'status'] },
  'ngo_etest.exam_updated': { category: 'exam', resourceType: 'ngo_etest', retention: 'governance', metadata: { exam_code: 'string', status: 'string', question_count: 'integer' }, required: ['exam_code', 'status'] },
  'ngo_etest.exam_deleted': { category: 'exam', resourceType: 'ngo_etest', retention: 'governance', metadata: { exam_code: 'string', removed: 'boolean' }, required: ['exam_code'] },
  // BalaTalent.ai Phase 004 foundation (ADR-002): learner profiles, consent ledger, and youth-safety gate.
  'balatalent.profile_updated': { category: 'account', resourceType: 'balatalent_profile', retention: 'governance', metadata: { age_band: 'string', profile_visibility: 'string', recruitment_enabled: 'boolean', changed_fields: 'string[]' }, required: ['age_band', 'profile_visibility'] },
  'balatalent.consent_recorded': { category: 'account', resourceType: 'balatalent_consent', retention: 'governance', metadata: { consent_type: 'string', decision: 'string', policy_version: 'string' }, required: ['consent_type', 'decision', 'policy_version'] },
  'balatalent.recruitment_gate_denied': { category: 'security', resourceType: 'balatalent_profile', retention: 'security', metadata: { age_band: 'string', target_capability: 'string' }, required: ['age_band', 'target_capability'] },
  // BalaTalent.ai Phase 006 learning paths & skill progress.
  'balatalent.path_enrolled': { category: 'operations', resourceType: 'balatalent_enrollment', retention: 'operational', metadata: { path_slug: 'string', track: 'string' }, required: ['path_slug'] },
  'balatalent.module_progress_updated': { category: 'operations', resourceType: 'balatalent_module_progress', retention: 'operational', metadata: { module_status: 'string', progress_pct: 'integer' }, required: ['module_status', 'progress_pct'] },
  // BalaTalent.ai Phase 008 authoring & publishing (Institution & Super Admin).
  'balatalent.skill_created': { category: 'operations', resourceType: 'balatalent_skill', retention: 'governance', metadata: { skill_slug: 'string', category: 'string', level: 'string' }, required: ['skill_slug'] },
  'balatalent.learning_path_created': { category: 'publishing', resourceType: 'balatalent_learning_path', retention: 'governance', metadata: { path_slug: 'string', track: 'string', scope: 'string' }, required: ['path_slug', 'scope'] },
  'balatalent.learning_path_updated': { category: 'publishing', resourceType: 'balatalent_learning_path', retention: 'governance', metadata: { path_slug: 'string', changed_fields: 'string[]' }, required: ['path_slug', 'changed_fields'] },
  'balatalent.learning_path_status_changed': { category: 'publishing', resourceType: 'balatalent_learning_path', retention: 'governance', metadata: { path_slug: 'string', previous_status: 'string', new_status: 'string' }, required: ['path_slug', 'new_status'] },
  'balatalent.learning_module_saved': { category: 'publishing', resourceType: 'balatalent_path_module', retention: 'governance', metadata: { module_type: 'string', action_kind: 'string', position: 'integer' }, required: ['action_kind'] },
  // BalaTalent.ai Phase 009 coding challenge bank & practice submissions (never records source code or test inputs).
  'balatalent.coding_challenge_created': { category: 'publishing', resourceType: 'balatalent_coding_challenge', retention: 'governance', metadata: { challenge_slug: 'string', difficulty: 'string', scope: 'string' }, required: ['challenge_slug', 'scope'] },
  'balatalent.coding_challenge_updated': { category: 'publishing', resourceType: 'balatalent_coding_challenge', retention: 'governance', metadata: { challenge_slug: 'string', changed_fields: 'string[]' }, required: ['challenge_slug', 'changed_fields'] },
  'balatalent.coding_challenge_status_changed': { category: 'publishing', resourceType: 'balatalent_coding_challenge', retention: 'governance', metadata: { challenge_slug: 'string', previous_status: 'string', new_status: 'string' }, required: ['challenge_slug', 'new_status'] },
  'balatalent.coding_test_case_added': { category: 'publishing', resourceType: 'balatalent_challenge_test_case', retention: 'governance', metadata: { position: 'integer', is_sample: 'boolean', weight: 'integer' }, required: ['position', 'is_sample'] },
  'balatalent.code_submission_queued': { category: 'operations', resourceType: 'balatalent_code_submission', retention: 'operational', metadata: { language: 'string', status: 'string', execution_backend: 'string' }, required: ['language', 'status'] },
  // BalaTalent.ai Phase 012 AI career mentor & study coach (never records prompt/reply content or credentials).
  'balatalent.mentor_session_created': { category: 'operations', resourceType: 'balatalent_mentor_session', retention: 'operational', metadata: { mode: 'string', age_band: 'string' }, required: ['mode', 'age_band'] },
  'balatalent.mentor_session_archived': { category: 'operations', resourceType: 'balatalent_mentor_session', retention: 'operational', metadata: { mode: 'string' }, required: ['mode'] },
  'balatalent.mentor_turn_completed': { category: 'operations', resourceType: 'balatalent_mentor_session', retention: 'operational', metadata: { mode: 'string', provider: 'string', model_name: 'string' }, required: ['mode', 'provider'] },
  'balatalent.mentor_turn_unavailable': { category: 'operations', resourceType: 'balatalent_mentor_session', retention: 'operational', metadata: { mode: 'string', provider: 'string', retryable: 'boolean' }, required: ['mode', 'provider'] },
  // BalaTalent.ai Phase 014 adult-only (18+) job & placement board (never records cover notes, PII, or compensation text).
  'balatalent.job_posting_created': { category: 'publishing', resourceType: 'balatalent_job_posting', retention: 'governance', metadata: { posting_slug: 'string', job_type: 'string', scope: 'string' }, required: ['posting_slug', 'job_type', 'scope'] },
  'balatalent.job_posting_updated': { category: 'publishing', resourceType: 'balatalent_job_posting', retention: 'governance', metadata: { posting_slug: 'string', changed_fields: 'string[]' }, required: ['posting_slug', 'changed_fields'] },
  'balatalent.job_posting_status_changed': { category: 'publishing', resourceType: 'balatalent_job_posting', retention: 'governance', metadata: { posting_slug: 'string', previous_status: 'string', new_status: 'string' }, required: ['posting_slug', 'new_status'] },
  'balatalent.job_application_submitted': { category: 'application', resourceType: 'balatalent_job_application', retention: 'governance', metadata: { posting_slug: 'string', age_band: 'string' }, required: ['posting_slug', 'age_band'] },
  'balatalent.job_application_status_changed': { category: 'review', resourceType: 'balatalent_job_application', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  // BalaTalent.ai Phase 016 CBT / MCQ skill assessment bridge (never records exam answers or raw responses).
  'balatalent.skill_assessment_created': { category: 'publishing', resourceType: 'balatalent_skill_assessment', retention: 'governance', metadata: { assessment_slug: 'string', exam_code: 'string', scope: 'string' }, required: ['assessment_slug', 'exam_code', 'scope'] },
  'balatalent.skill_assessment_updated': { category: 'publishing', resourceType: 'balatalent_skill_assessment', retention: 'governance', metadata: { assessment_slug: 'string', changed_fields: 'string[]' }, required: ['assessment_slug', 'changed_fields'] },
  'balatalent.skill_assessment_status_changed': { category: 'publishing', resourceType: 'balatalent_skill_assessment', retention: 'governance', metadata: { assessment_slug: 'string', previous_status: 'string', new_status: 'string' }, required: ['assessment_slug', 'new_status'] },
  'balatalent.skill_verification_claimed': { category: 'exam', resourceType: 'balatalent_skill_verification', retention: 'governance', metadata: { assessment_slug: 'string', exam_code: 'string', score_pct: 'integer', qualified: 'boolean' }, required: ['assessment_slug', 'exam_code', 'score_pct', 'qualified'] },
  // BalaTalent.ai Phase 018 verified skill portfolio & public credential verification (never records URLs, codes, or PII).
  'balatalent.portfolio_project_created': { category: 'operations', resourceType: 'balatalent_portfolio_project', retention: 'operational', metadata: { project_slug: 'string', is_featured: 'boolean' }, required: ['project_slug'] },
  'balatalent.portfolio_project_updated': { category: 'operations', resourceType: 'balatalent_portfolio_project', retention: 'operational', metadata: { project_slug: 'string', changed_fields: 'string[]' }, required: ['project_slug', 'changed_fields'] },
  'balatalent.portfolio_project_archived': { category: 'operations', resourceType: 'balatalent_portfolio_project', retention: 'operational', metadata: { project_slug: 'string' }, required: ['project_slug'] },
  'balatalent.credential_share_created': { category: 'publishing', resourceType: 'balatalent_credential_share', retention: 'governance', metadata: { age_band: 'string', include_projects: 'boolean', include_verifications: 'boolean' }, required: ['age_band'] },
  'balatalent.credential_share_revoked': { category: 'publishing', resourceType: 'balatalent_credential_share', retention: 'governance', metadata: { previous_status: 'string' }, required: ['previous_status'] },
  // BalaTalent.ai Phase 028 notifications foundation (never records notification text or PII).
  'balatalent.notification_read': { category: 'operations', resourceType: 'balatalent_notification', retention: 'operational', metadata: { category: 'string' }, required: ['category'] },
  'balatalent.notifications_marked_all_read': { category: 'operations', resourceType: 'balatalent_notification', retention: 'operational', metadata: { updated_count: 'integer' }, required: ['updated_count'] },
  // BalaTalent.ai Phase 031 notification preferences (never records message text or PII).
  'balatalent.notification_preferences_updated': { category: 'account', resourceType: 'balatalent_notification_preferences', retention: 'operational', metadata: { updated_categories: 'string[]', disabled_categories: 'string[]' }, required: ['updated_categories'] },
  // BalaTalent.ai Phase 036 admin notification broadcast drafts (never records message text or PII).
  'balatalent.notification_broadcast_created': { category: 'publishing', resourceType: 'balatalent_notification_broadcast', retention: 'governance', metadata: { scope: 'string', audience_role: 'string', notification_category: 'string', status: 'string' }, required: ['scope', 'audience_role', 'notification_category', 'status'] },
  'balatalent.notification_broadcast_status_changed': { category: 'publishing', resourceType: 'balatalent_notification_broadcast', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  // BalaTalent.ai Phase 051 structured resume builder & mock interview prep (never records raw text, names, or URLs).
  'balatalent.resume_updated': { category: 'account', resourceType: 'balatalent_resume', retention: 'operational', metadata: { target_role: 'string', changed_fields: 'string[]' }, required: ['changed_fields'] },
  'balatalent.interview_session_created': { category: 'operations', resourceType: 'balatalent_interview_session', retention: 'operational', metadata: { track: 'string', difficulty: 'string' }, required: ['track', 'difficulty'] },
  'balatalent.interview_session_completed': { category: 'operations', resourceType: 'balatalent_interview_session', retention: 'operational', metadata: { track: 'string', difficulty: 'string', overall_score_pct: 'integer' }, required: ['track', 'difficulty', 'overall_score_pct'] },
  'balatalent.interview_session_archived': { category: 'operations', resourceType: 'balatalent_interview_session', retention: 'operational', metadata: { track: 'string' }, required: ['track'] },
  // BalaTalent.ai Phase 054 placement-cell drives & interview slot scheduling (never records meeting URLs or PII).
  'balatalent.placement_drive_created': { category: 'publishing', resourceType: 'balatalent_placement_drive', retention: 'governance', metadata: { mode: 'string', status: 'string' }, required: ['mode', 'status'] },
  'balatalent.placement_drive_status_changed': { category: 'publishing', resourceType: 'balatalent_placement_drive', retention: 'governance', metadata: { previous_status: 'string', new_status: 'string' }, required: ['new_status'] },
  'balatalent.interview_slot_created': { category: 'operations', resourceType: 'balatalent_interview_slot', retention: 'operational', metadata: { drive_id: 'string' }, required: ['drive_id'] },
  'balatalent.interview_slot_booked': { category: 'operations', resourceType: 'balatalent_interview_slot', retention: 'operational', metadata: { drive_id: 'string' }, required: ['drive_id'] },
  'balatalent.interview_slot_cancelled': { category: 'operations', resourceType: 'balatalent_interview_slot', retention: 'operational', metadata: { drive_id: 'string', released_to_open: 'boolean' }, required: ['drive_id', 'released_to_open'] },
  'balatalent.learner_task_created': { category: 'operations', resourceType: 'balatalent_learner_task', retention: 'operational', metadata: { has_target_tab: 'boolean', has_due_date: 'boolean' } },
  'balatalent.learner_task_updated': { category: 'operations', resourceType: 'balatalent_learner_task', retention: 'operational', metadata: { completed: 'boolean' } },
  'balatalent.learner_task_archived': { category: 'operations', resourceType: 'balatalent_learner_task', retention: 'operational', metadata: { was_completed: 'boolean' } },
  // BalaTalent.ai Career Intelligence Phase 04 (zero PII: counts, steps, categories, and decisions only).
  'balatalent.onboarding_updated': { category: 'account', resourceType: 'balatalent_candidate_onboarding', retention: 'operational', metadata: { current_step: 'integer', candidate_category: 'string', completed: 'boolean' }, required: ['current_step', 'candidate_category'] },
  'balatalent.skill_profile_updated': { category: 'account', resourceType: 'balatalent_candidate_skill', retention: 'operational', metadata: { upserted_count: 'integer', archived: 'boolean' }, required: ['upserted_count'] },
  'balatalent.career_roles_generated': { category: 'operations', resourceType: 'balatalent_career_role_recommendation', retention: 'operational', metadata: { generated_count: 'integer', model_name: 'string' }, required: ['generated_count'] },
  'balatalent.career_role_decided': { category: 'operations', resourceType: 'balatalent_career_role_recommendation', retention: 'operational', metadata: { decision: 'string' }, required: ['decision'] },
  // BalaTalent.ai Career Intelligence Phase 05: private resume vault, AI extraction & LinkedIn import (zero PII).
  'balatalent.resume_file_uploaded': { category: 'document', resourceType: 'balatalent_resume_file', retention: 'operational', metadata: { media_type: 'string', file_size_bytes: 'integer', version_number: 'integer' }, required: ['media_type', 'version_number'] },
  'balatalent.resume_file_archived': { category: 'document', resourceType: 'balatalent_resume_file', retention: 'operational', metadata: { version_number: 'integer' }, required: ['version_number'] },
  'balatalent.resume_file_parsed': { category: 'operations', resourceType: 'balatalent_resume_file', retention: 'operational', metadata: { parse_status: 'string', extracted_skill_count: 'integer', model_name: 'string' }, required: ['parse_status', 'extracted_skill_count'] },
  'balatalent.linkedin_profile_imported': { category: 'account', resourceType: 'balatalent_profile', retention: 'operational', metadata: { skills_imported: 'integer', positions_imported: 'integer', educations_imported: 'integer' }, required: ['skills_imported'] },
  // BalaTalent.ai Career Intelligence Phase 07: external opportunity sync & 7-factor hybrid matching (zero PII).
  'balatalent.opportunity_sync_run': { category: 'operations', resourceType: 'balatalent_provider_sync_run', retention: 'operational', metadata: { provider: 'string', status: 'string', fetched_count: 'integer', upserted_count: 'integer' }, required: ['provider', 'status'] },
  'balatalent.opportunity_bookmark_saved': { category: 'operations', resourceType: 'balatalent_opportunity_bookmark', retention: 'operational', metadata: { source_type: 'string', stage: 'string' }, required: ['source_type', 'stage'] },
  'balatalent.opportunity_bookmark_archived': { category: 'operations', resourceType: 'balatalent_opportunity_bookmark', retention: 'operational', metadata: { source_type: 'string' }, required: ['source_type'] },
  // BalaTalent.ai Career Intelligence Phase 09: recruiter verification & adult-only talent discovery (zero PII).
  'balatalent.recruiter_profile_saved': { category: 'account', resourceType: 'balatalent_recruiter_profile', retention: 'governance', metadata: { company_name: 'string', verification_status: 'string' }, required: ['company_name', 'verification_status'] },
  'balatalent.recruiter_profile_reviewed': { category: 'review', resourceType: 'balatalent_recruiter_profile', retention: 'governance', metadata: { verification_status: 'string', allowed_posting_quota: 'integer' }, required: ['verification_status'] },
  // BalaTalent.ai Hybrid Job & Internship Search Engine (Source Registry & Discovery Queue — zero PII).
  'balatalent.opportunity_source_created': { category: 'admin', resourceType: 'balatalent_opportunity_source', retention: 'governance', metadata: { source_type: 'string', provider_key: 'string', permission_status: 'string', domain: 'string' }, required: ['source_type', 'provider_key', 'permission_status'] },
  'balatalent.opportunity_source_updated': { category: 'admin', resourceType: 'balatalent_opportunity_source', retention: 'governance', metadata: { provider_key: 'string', permission_status: 'string', enabled: 'boolean', changed_fields: 'string[]' }, required: ['changed_fields'] },
  'balatalent.opportunity_source_archived': { category: 'admin', resourceType: 'balatalent_opportunity_source', retention: 'governance', metadata: { provider_key: 'string', domain: 'string' }, required: ['provider_key'] },
  'balatalent.discovery_job_enqueued': { category: 'operations', resourceType: 'balatalent_discovery_job', retention: 'operational', metadata: { job_type: 'string', source_id: 'string' }, required: ['job_type'] },
} satisfies Record<string, AuditContract>);

export type AuditAction = keyof typeof AUDIT_CONTRACTS;

export type AuditActor =
  | { type: 'user'; userId: string; role: 'candidate' | 'center' | 'official' | 'super_admin' | 'staff' }
  | { type: 'system' }
  | { type: 'operator'; userId?: string };

export interface AuditEventInput {
  action: AuditAction;
  actor: AuditActor;
  outcome?: 'succeeded' | 'denied' | 'failed';
  reasonCode?: string;
  /** The institution the event belongs to (users.id of the institute). */
  organizationId?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}

export class AuditContractError extends Error {
  constructor(message: string) {
    super(`audit contract violation: ${message}`);
    this.name = 'AuditContractError';
  }
}

/** Key names that must never be recorded, whatever an action's contract says. */
const SECRET_KEY = /(pass(word)?|otp|code_hash|token|secret|cookie|api_?key|card|cvv|upi_?pin|session|answer|response|file_content|date_of_birth|dob|email|mobile|phone)/i;

function checkValue(action: string, key: string, type: MetadataType, value: unknown): unknown {
  const fail = () => { throw new AuditContractError(`${action}.${key} must be ${type}`); };
  switch (type) {
    case 'string': {
      if (typeof value !== 'string') return fail();
      const max = key === 'reason_text' ? REASON_TEXT_MAX : STRING_MAX;
      return value.length > max ? value.slice(0, max) : value;
    }
    case 'integer':
      if (typeof value !== 'number' || !Number.isSafeInteger(value)) return fail();
      return value;
    case 'boolean':
      if (typeof value !== 'boolean') return fail();
      return value;
    case 'string[]':
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) return fail();
      return (value as string[]).slice(0, LIST_MAX).map((item) => item.slice(0, STRING_MAX));
  }
}

export interface ValidatedAuditEvent {
  category: string;
  action: string;
  outcome: 'succeeded' | 'denied' | 'failed';
  reasonCode: string | null;
  actorType: 'user' | 'system' | 'operator';
  actorUserId: string | null;
  actorRole: string;
  organizationId: string | null;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  retentionClass: string;
}

/** Validates an event against its contract. Throws AuditContractError; never writes. */
export function validateAuditEvent(input: AuditEventInput): ValidatedAuditEvent {
  const contract = (AUDIT_CONTRACTS as Record<string, AuditContract>)[input.action];
  if (!contract) throw new AuditContractError(`unknown action ${String(input.action)}`);
  const outcome = input.outcome ?? 'succeeded';
  if (outcome !== 'succeeded' && !(input.reasonCode && /^[a-z][a-z0-9_]{0,63}$/.test(input.reasonCode))) {
    throw new AuditContractError(`${input.action}: a refused or failed event needs a reason code`);
  }
  const metadata: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input.metadata ?? {})) {
    if (value === undefined || value === null) continue;
    if (SECRET_KEY.test(key)) throw new AuditContractError(`${input.action}: key ${key} looks sensitive and is never recorded`);
    const type = contract.metadata[key];
    if (!type) throw new AuditContractError(`${input.action}: key ${key} is not in the contract`);
    metadata[key] = checkValue(input.action, key, type, value);
  }
  for (const key of contract.required ?? []) {
    if (!(key in metadata)) throw new AuditContractError(`${input.action}: ${key} is required`);
  }
  const actor = input.actor;
  if (actor.type === 'user' && !actor.userId) throw new AuditContractError(`${input.action}: user actor without an id`);
  return {
    category: contract.category,
    action: input.action,
    outcome,
    reasonCode: outcome === 'succeeded' ? null : input.reasonCode!,
    actorType: actor.type,
    actorUserId: actor.type === 'system' ? null : actor.userId ?? null,
    actorRole: actor.type === 'user' ? actor.role : actor.type,
    organizationId: input.organizationId ? String(input.organizationId).slice(0, 200) : null,
    resourceType: contract.resourceType,
    resourceId: input.resourceId ? String(input.resourceId).slice(0, 200) : null,
    metadata,
    retentionClass: contract.retention,
  };
}

export const AUDIT_INSERT_SQL = `INSERT INTO audit_events
  (category, action, outcome, reason_code, actor_type, actor_user_id, actor_role, organization_id,
   resource_type, resource_id, metadata, retention_class)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)`;

/** Anything with a text query method: a pg PoolClient, or the narrower clients some modules type. */
type QueryClient = { query(text: string, values?: unknown[]): Promise<unknown> };
/** Structural pool contract compatible with pg.Pool and narrower module pools (e.g. SubscriptionPool). */
type AuditPool = { connect(): Promise<QueryClient & { release(): void }> };

/**
 * Records an event on the caller's TRANSACTION client (A-11). Any failure throws, so the caller's
 * transaction (and with it the action) rolls back. The shared pool is refused: a write there would
 * commit separately from the action.
 */
export async function recordAuditEvent(client: QueryClient, input: AuditEventInput): Promise<void> {
  // A pg Pool exposes totalCount; a checked-out transaction client does not.
  if (typeof (client as { totalCount?: unknown }).totalCount === 'number') {
    throw new AuditContractError('recordAuditEvent needs the action\'s transaction client, not the pool');
  }
  const event = validateAuditEvent(input);
  await client.query(AUDIT_INSERT_SQL, [
    event.category, event.action, event.outcome, event.reasonCode, event.actorType, event.actorUserId,
    event.actorRole, event.organizationId, event.resourceType, event.resourceId,
    JSON.stringify(event.metadata), event.retentionClass,
  ]);
}

/**
 * Runs `work` in one transaction on its own connection and commits only if it returns normally.
 * Use it for actions that used a single pool.query before, so the action and its audit event commit
 * together.
 */
export async function runAuditedTransaction<T, C extends QueryClient & { release(): void } = PoolClient>(
  pool: { connect(): Promise<C> },
  work: (client: C) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * AL-4.8 (proposal §9.3): records a REFUSED or FAILED action. That action rolled back, so there is no
 * business transaction to join: the event gets its own short transaction. It never throws and never
 * changes the response: if the write fails, a structured log line with the same allow-listed fields
 * (never values such as amounts or IDs beyond the action and reason) is written instead. Successful
 * actions must use recordAuditEvent inside their own transaction.
 */
export async function recordRefusedAuditEvent(pool: AuditPool, input: AuditEventInput): Promise<boolean> {
  const outcome = input.outcome ?? 'succeeded';
  if (outcome === 'succeeded') throw new AuditContractError('recordRefusedAuditEvent is only for denied or failed actions');
  validateAuditEvent(input); // contract errors are programming errors: surface them
  try {
    await runAuditedTransaction(pool, (client) => recordAuditEvent(client, input));
    return true;
  } catch {
    console.error(JSON.stringify({ event: 'audit.write_failed', action: input.action, outcome, reason_code: input.reasonCode }));
    return false;
  }
}

/** The acting account of an authenticated request. Super Admin is recorded as its own role. */
export function auditActor(request: Request): AuditActor {
  const user = (request as AuthenticatedRequest).user;
  if (!user) throw new AuditContractError('audited action without an authenticated user');
  const role = user.role === 'official' && user.isSuperAdmin ? 'super_admin' : user.role;
  return { type: 'user', userId: user.id, role };
}
