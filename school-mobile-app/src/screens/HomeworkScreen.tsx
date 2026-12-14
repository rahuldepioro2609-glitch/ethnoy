import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { THEME } from '../theme';
import type { AuthSession, HomeworkItem, HomeworkSubmissionItem } from '../types';

interface Props {
  session: AuthSession;
  selectedChildId?: string | null;
}

export function HomeworkScreen({ session, selectedChildId }: Props) {
  const role = session.account.role;
  const canCreate = role === 'teacher' || role === 'school_admin';
  const isStudent = role === 'student';

  const [tab, setTab] = useState<'todo' | 'submitted' | 'reviewed'>('todo');
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Student submit modal
  const [submitTarget, setSubmitTarget] = useState<HomeworkItem | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Teacher review modal
  const [reviewTarget, setReviewTarget] = useState<HomeworkSubmissionItem | null>(null);
  const [reviewMarks, setReviewMarks] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewStatus, setReviewStatus] = useState<'reviewed' | 'needs_revision'>('reviewed');
  const [reviewing, setReviewing] = useState(false);

  // Teacher create homework modal
  const [createOpen, setCreateOpen] = useState(false);
  const [batchName, setBatchName] = useState(session.account.classOrBatch || '');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const childParam = role === 'parent' ? selectedChildId : undefined;
      const [hwRes, subRes] = await Promise.all([
        schoolApi.homework(),
        schoolApi.homeworkSubmissions(undefined, childParam).catch(() => ({ submissions: [] })),
      ]);
      setHomework(hwRes.homework || []);
      setSubmissions(subRes.submissions || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role, selectedChildId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const submissionByHomeworkId = useMemo(() => {
    const map = new Map<string, HomeworkSubmissionItem>();
    for (const s of submissions) {
      if (!map.has(s.homeworkId)) map.set(s.homeworkId, s);
    }
    return map;
  }, [submissions]);

  const todoList = useMemo(
    () =>
      canCreate
        ? homework
        : homework.filter((h) => !submissionByHomeworkId.has(h.id)),
    [homework, submissionByHomeworkId, canCreate],
  );

  const submittedList = useMemo(
    () => submissions.filter((s) => s.status === 'submitted' || s.status === 'needs_revision'),
    [submissions],
  );

  const reviewedList = useMemo(
    () => submissions.filter((s) => s.status === 'reviewed'),
    [submissions],
  );

  async function handleSubmitWork() {
    if (!submitTarget || !submissionText.trim()) {
      Alert.alert('Work required', 'Please enter your answer or notes before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      await schoolApi.submitHomework(submitTarget.id, {
        submissionText: submissionText.trim(),
        attachmentUrl: attachmentUrl.trim(),
      });
      setSubmitTarget(null);
      setSubmissionText('');
      setAttachmentUrl('');
      await load();
      setTab('submitted');
    } catch (err) {
      Alert.alert('Submission failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveReview() {
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      const parsedMarks = reviewMarks.trim() ? Number(reviewMarks.trim()) : null;
      await schoolApi.reviewHomeworkSubmission(reviewTarget.id, {
        status: reviewStatus,
        marksAwarded: Number.isFinite(parsedMarks) ? parsedMarks : null,
        teacherFeedback: reviewFeedback.trim(),
      });
      setReviewTarget(null);
      setReviewMarks('');
      setReviewFeedback('');
      await load();
    } catch (err) {
      Alert.alert('Review failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setReviewing(false);
    }
  }

  async function handleCreateHomework() {
    if (!subject.trim() || !title.trim()) {
      Alert.alert('Missing fields', 'Subject and title are required.');
      return;
    }
    setCreating(true);
    try {
      await schoolApi.createHomework({
        batchName: batchName.trim() || 'All Classes',
        subject: subject.trim(),
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate.trim(),
      });
      setCreateOpen(false);
      setSubject('');
      setTitle('');
      setDescription('');
      setDueDate('');
      await load();
    } catch (err) {
      Alert.alert('Failed to post', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setCreating(false);
    }
  }

  const completedCount = submissions.length;
  const totalCount = homework.length;
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="school" size={16} color={THEME.white} />
          </View>
          <Text style={styles.brandText}>ELTNOY School</Text>
          {canCreate ? (
            <Pressable style={styles.addBtn} onPress={() => setCreateOpen(true)}>
              <Ionicons name="add" size={16} color={THEME.white} />
              <Text style={styles.addBtnText}>Assign</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.title}>Homework & Submissions</Text>
        <Text style={styles.subtitle}>
          {canCreate
            ? 'Assign class homework and review student submissions.'
            : 'Track pending assignments, submit work, and read teacher feedback.'}
        </Text>

        <View style={styles.segmentBar}>
          {(
            [
              ['todo', canCreate ? `Assigned (${todoList.length})` : `To do (${todoList.length})`],
              ['submitted', `Submitted (${submittedList.length})`],
              ['reviewed', `Reviewed (${reviewedList.length})`],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          {!canCreate ? (
            <View style={styles.progressSummary}>
              <View style={{ flex: 1 }}>
                <Text style={styles.progressTitle}>Homework Progress</Text>
                <Text style={styles.progressSub}>
                  {completedCount} of {totalCount} assignments submitted
                </Text>
              </View>
              <Text style={styles.progressPct}>{progressPct}%</Text>
            </View>
          ) : null}

          {tab === 'todo' ? (
            todoList.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="checkmark-done-circle-outline" size={38} color={THEME.emerald} />
                <Text style={styles.emptyTitle}>All caught up!</Text>
                <Text style={styles.emptySub}>No pending homework right now.</Text>
              </View>
            ) : (
              todoList.map((hw) => (
                <View key={hw.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.subjectTag}>
                      <Text style={styles.subjectTagText}>{hw.subject}</Text>
                    </View>
                    {hw.dueDate ? (
                      <Text style={styles.dueText}>Due: {hw.dueDate}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.cardTitle}>{hw.title}</Text>
                  {hw.description ? <Text style={styles.cardDesc}>{hw.description}</Text> : null}
                  <Text style={styles.cardMeta}>
                    {hw.batchName} · Posted by {hw.createdByName || 'Teacher'}
                  </Text>
                  {isStudent ? (
                    <Pressable style={styles.primaryBtn} onPress={() => setSubmitTarget(hw)}>
                      <Ionicons name="cloud-upload-outline" size={16} color={THEME.white} />
                      <Text style={styles.primaryBtnText}>Submit Work</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )
          ) : tab === 'submitted' ? (
            submittedList.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No pending submissions</Text>
                <Text style={styles.emptySub}>Submitted assignments awaiting review appear here.</Text>
              </View>
            ) : (
              submittedList.map((sub) => (
                <View key={sub.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.subjectTag}>
                      <Text style={styles.subjectTagText}>{sub.subject || 'Homework'}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: THEME.amberBg }]}>
                      <Text style={[styles.statusBadgeText, { color: THEME.amber }]}>
                        {sub.status === 'needs_revision' ? 'Needs Revision' : 'Submitted'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardTitle}>{sub.homeworkTitle}</Text>
                  <Text style={styles.cardMeta}>
                    Student: {sub.studentName} ({sub.classOrBatch})
                  </Text>
                  <Text style={styles.cardDesc}>{sub.submissionText}</Text>
                  {canCreate ? (
                    <Pressable
                      style={styles.primaryBtn}
                      onPress={() => {
                        setReviewTarget(sub);
                        setReviewMarks(sub.marksAwarded !== null ? String(sub.marksAwarded) : '');
                        setReviewFeedback(sub.teacherFeedback || '');
                      }}
                    >
                      <Ionicons name="create-outline" size={16} color={THEME.white} />
                      <Text style={styles.primaryBtnText}>Review & Grade</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )
          ) : reviewedList.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No reviewed work yet</Text>
              <Text style={styles.emptySub}>Teacher feedback and marks will appear here once graded.</Text>
            </View>
          ) : (
            reviewedList.map((sub) => (
              <View key={sub.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.subjectTag}>
                    <Text style={styles.subjectTagText}>{sub.subject || 'Homework'}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: THEME.emeraldBg }]}>
                    <Text style={[styles.statusBadgeText, { color: THEME.emerald }]}>
                      Reviewed{sub.marksAwarded !== null ? ` · ${sub.marksAwarded} pts` : ''}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardTitle}>{sub.homeworkTitle}</Text>
                <Text style={styles.cardMeta}>{sub.studentName}</Text>
                {sub.teacherFeedback ? (
                  <View style={styles.feedbackBox}>
                    <Text style={styles.feedbackLabel}>Teacher Feedback</Text>
                    <Text style={styles.feedbackText}>{sub.teacherFeedback}</Text>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Student Submit Modal */}
      <Modal
        visible={Boolean(submitTarget)}
        animationType="slide"
        transparent
        onRequestClose={() => setSubmitTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Submit: {submitTarget?.title}</Text>
              <Pressable onPress={() => setSubmitTarget(null)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            <TextInput
              style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
              multiline
              placeholder="Write your answers or submission summary *"
              value={submissionText}
              onChangeText={setSubmissionText}
            />
            <TextInput
              style={styles.input}
              placeholder="Attachment URL (optional, https://...)"
              value={attachmentUrl}
              onChangeText={setAttachmentUrl}
              autoCapitalize="none"
            />
            <Pressable style={styles.primaryBtn} disabled={submitting} onPress={handleSubmitWork}>
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Submitting...' : 'Confirm Submission'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Teacher Review Modal */}
      <Modal
        visible={Boolean(reviewTarget)}
        animationType="slide"
        transparent
        onRequestClose={() => setReviewTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Review {reviewTarget?.studentName}</Text>
              <Pressable onPress={() => setReviewTarget(null)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            <View style={styles.segmentBar}>
              {(['reviewed', 'needs_revision'] as const).map((st) => (
                <Pressable
                  key={st}
                  style={[styles.segmentBtn, reviewStatus === st && styles.segmentBtnActive]}
                  onPress={() => setReviewStatus(st)}
                >
                  <Text style={[styles.segmentText, reviewStatus === st && styles.segmentTextActive]}>
                    {st === 'reviewed' ? 'Approved' : 'Needs Revision'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Marks Awarded (e.g. 9)"
              keyboardType="numeric"
              value={reviewMarks}
              onChangeText={setReviewMarks}
            />
            <TextInput
              style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
              multiline
              placeholder="Teacher feedback"
              value={reviewFeedback}
              onChangeText={setReviewFeedback}
            />
            <Pressable style={styles.primaryBtn} disabled={reviewing} onPress={handleSaveReview}>
              <Text style={styles.primaryBtnText}>
                {reviewing ? 'Saving...' : 'Save Review'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Teacher Create Homework Modal */}
      <Modal
        visible={createOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Homework</Text>
              <Pressable onPress={() => setCreateOpen(false)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            <TextInput style={styles.input} placeholder="Class / Section (e.g. Class 8-A)" value={batchName} onChangeText={setBatchName} />
            <TextInput style={styles.input} placeholder="Subject *" value={subject} onChangeText={setSubject} />
            <TextInput style={styles.input} placeholder="Homework Title *" value={title} onChangeText={setTitle} />
            <TextInput style={styles.input} placeholder="Due Date (e.g. 2026-12-20)" value={dueDate} onChangeText={setDueDate} />
            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
              multiline
              placeholder="Instructions"
              value={description}
              onChangeText={setDescription}
            />
            <Pressable style={styles.primaryBtn} disabled={creating} onPress={handleCreateHomework}>
              <Text style={styles.primaryBtnText}>{creating ? 'Posting...' : 'Post Homework'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  header: {
    backgroundColor: THEME.skyBg,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  brandIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 15, fontWeight: '800', color: THEME.text, flex: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  addBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  title: { fontSize: 23, fontWeight: '900', color: THEME.text },
  subtitle: { fontSize: 13, color: THEME.textMuted, marginTop: 2 },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.border,
    marginTop: 14,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: THEME.primary },
  segmentText: { fontSize: 12, fontWeight: '700', color: THEME.textMuted },
  segmentTextActive: { color: THEME.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12, paddingBottom: 28 },
  progressSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  progressTitle: { fontSize: 15, fontWeight: '800', color: THEME.text },
  progressSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  progressPct: { fontSize: 20, fontWeight: '900', color: THEME.primary },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subjectTag: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  subjectTagText: { fontSize: 11, fontWeight: '800', color: THEME.primary },
  dueText: { fontSize: 12, fontWeight: '700', color: THEME.amber },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  cardDesc: { fontSize: 13, color: THEME.text, lineHeight: 19 },
  cardMeta: { fontSize: 12, color: THEME.textMuted },
  feedbackBox: {
    backgroundColor: THEME.emeraldBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  feedbackLabel: { fontSize: 11, fontWeight: '800', color: THEME.emerald },
  feedbackText: { fontSize: 13, color: THEME.text, marginTop: 2 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 4,
  },
  primaryBtnText: { color: THEME.white, fontSize: 13, fontWeight: '800' },
  emptyCard: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  emptySub: { fontSize: 13, color: THEME.textMuted, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: THEME.text, flex: 1 },
  input: {
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.text,
  },
});
