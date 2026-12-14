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
import { LessonPlayerModal } from '../components/LessonPlayerModal';
import { TestRunnerModal } from '../components/TestRunnerModal';
import { THEME } from '../theme';
import type {
  AuthSession,
  LessonItem,
  PdfMaterialItem,
  SubjectItem,
  TestItem,
} from '../types';
import type { LmsTab } from './LmsScreen';

interface Props {
  session: AuthSession;
  selectedChildId?: string | null;
  onNavigateTab: (tab: string, lmsTab?: LmsTab) => void;
}

export function BatchesScreen({ session, selectedChildId }: Props) {
  const canManage = session.account.role === 'teacher' || session.account.role === 'school_admin';

  const [segment, setSegment] = useState<'current' | 'completed'>('current');
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [materials, setMaterials] = useState<PdfMaterialItem[]>([]);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedSubject, setSelectedSubject] = useState<SubjectItem | null>(null);
  const [detailTab, setDetailTab] = useState<'lessons' | 'materials' | 'tests'>('lessons');
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [activeTest, setActiveTest] = useState<TestItem | null>(null);

  const [addLessonOpen, setAddLessonOpen] = useState(false);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonNotesUrl, setLessonNotesUrl] = useState('');
  const [lessonDuration, setLessonDuration] = useState('25 mins');
  const [savingLesson, setSavingLesson] = useState(false);

  const load = useCallback(async () => {
    try {
      const childParam = session.account.role === 'parent' ? selectedChildId : undefined;
      const [subjRes, lessonsRes, lmsRes] = await Promise.all([
        schoolApi.subjects(childParam).catch(() => ({ subjects: [] })),
        schoolApi.lessons(undefined, childParam).catch(() => ({ lessons: [] })),
        schoolApi.lms().catch(() => ({ liveClasses: [], recordedVideos: [], pdfMaterials: [], tests: [] })),
      ]);
      setSubjects(subjRes.subjects || []);
      setLessons(lessonsRes.lessons || []);
      setMaterials(lmsRes.pdfMaterials || []);
      setTests(lmsRes.tests || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.account.role, selectedChildId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const filteredSubjects = useMemo(
    () =>
      subjects.filter((s) =>
        segment === 'completed' ? s.status === 'completed' || s.progressPct >= 100 : s.status !== 'completed',
      ),
    [subjects, segment],
  );

  const subjectLessons = useMemo(() => {
    if (!selectedSubject) return [];
    return lessons.filter(
      (l) =>
        l.subjectId === selectedSubject.id ||
        l.subjectName.toLowerCase() === selectedSubject.name.toLowerCase(),
    );
  }, [lessons, selectedSubject]);

  const subjectMaterials = useMemo(() => {
    if (!selectedSubject) return [];
    return materials.filter(
      (m) => m.subject.toLowerCase() === selectedSubject.name.toLowerCase(),
    );
  }, [materials, selectedSubject]);

  const subjectTests = useMemo(() => {
    if (!selectedSubject) return [];
    return tests.filter(
      (t) => t.subject.toLowerCase() === selectedSubject.name.toLowerCase(),
    );
  }, [tests, selectedSubject]);

  async function handleAddLesson() {
    if (!selectedSubject || !lessonTitle.trim()) {
      Alert.alert('Lesson title required', 'Please enter a lesson title.');
      return;
    }
    setSavingLesson(true);
    try {
      await schoolApi.createLesson({
        subjectId: selectedSubject.id,
        subjectName: selectedSubject.name,
        classLabel: selectedSubject.classLabel,
        title: lessonTitle.trim(),
        summary: lessonSummary.trim(),
        chapterOrder: subjectLessons.length + 1,
        videoUrl: lessonVideoUrl.trim(),
        notesUrl: lessonNotesUrl.trim(),
        durationLabel: lessonDuration.trim(),
      });
      setAddLessonOpen(false);
      setLessonTitle('');
      setLessonSummary('');
      setLessonVideoUrl('');
      setLessonNotesUrl('');
      await load();
    } catch (err) {
      Alert.alert('Could not save lesson', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSavingLesson(false);
    }
  }

  /* CLASS DETAIL VIEW (el-s3.png) */
  if (selectedSubject) {
    const nextLesson =
      subjectLessons.find((l) => l.status !== 'locked' && l.progressPct < 100) ||
      subjectLessons[0] ||
      null;

    return (
      <View style={styles.root}>
        <View style={styles.detailHeader}>
          <Pressable style={styles.backBtn} onPress={() => setSelectedSubject(null)}>
            <Ionicons name="arrow-back" size={20} color={THEME.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailTitle}>{selectedSubject.name}</Text>
            <Text style={styles.detailSub}>
              {selectedSubject.classLabel}
              {selectedSubject.teacherName ? ` · ${selectedSubject.teacherName}` : ''}
            </Text>
          </View>
          {canManage ? (
            <Pressable style={styles.addBtn} onPress={() => setAddLessonOpen(true)}>
              <Ionicons name="add" size={16} color={THEME.white} />
              <Text style={styles.addBtnText}>Lesson</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.bannerCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.bannerHeading}>{selectedSubject.name}</Text>
              <Text style={styles.bannerPct}>{selectedSubject.progressPct}%</Text>
            </View>
            <Text style={styles.bannerSub}>
              {subjectLessons.length} Lessons · {subjectMaterials.length} Materials · {subjectTests.length} Tests
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${selectedSubject.progressPct}%` }]} />
            </View>
            {nextLesson ? (
              <Pressable style={styles.continueBtn} onPress={() => setActiveLesson(nextLesson)}>
                <Ionicons name="play-circle-outline" size={18} color={THEME.white} />
                <Text style={styles.continueBtnText}>Continue Learning</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.segmentBar}>
            {(['lessons', 'materials', 'tests'] as const).map((tabKey) => {
              const active = detailTab === tabKey;
              return (
                <Pressable
                  key={tabKey}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setDetailTab(tabKey)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {tabKey.charAt(0).toUpperCase() + tabKey.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {detailTab === 'lessons' ? (
            subjectLessons.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="videocam-outline" size={34} color={THEME.primary} />
                <Text style={styles.emptyTitle}>No lessons yet</Text>
                <Text style={styles.emptySub}>
                  {canManage
                    ? 'Tap "+ Lesson" above to add chapters and study notes.'
                    : 'Your teacher has not published lessons for this subject yet.'}
                </Text>
              </View>
            ) : (
              subjectLessons.map((lesson) => {
                const locked = lesson.status === 'locked';
                const done = lesson.progressPct >= 100;
                return (
                  <Pressable
                    key={lesson.id}
                    style={[styles.itemCard, locked && { opacity: 0.6 }]}
                    disabled={locked}
                    onPress={() => setActiveLesson(lesson)}
                  >
                    <View
                      style={[
                        styles.lessonBadge,
                        done && { backgroundColor: THEME.emeraldBg },
                        locked && { backgroundColor: THEME.bg },
                      ]}
                    >
                      <Ionicons
                        name={locked ? 'lock-closed' : done ? 'checkmark-circle' : 'play'}
                        size={18}
                        color={locked ? THEME.textMuted : done ? THEME.emerald : THEME.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>
                        {lesson.chapterOrder}. {lesson.title}
                      </Text>
                      <Text style={styles.itemSub}>
                        {lesson.durationLabel || 'Recorded lesson'} · {lesson.progressPct}% completed
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={THEME.textMuted} />
                  </Pressable>
                );
              })
            )
          ) : detailTab === 'materials' ? (
            subjectMaterials.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No study materials yet</Text>
                <Text style={styles.emptySub}>PDF notes uploaded for {selectedSubject.name} will appear here.</Text>
              </View>
            ) : (
              subjectMaterials.map((mat) => (
                <View key={mat.id} style={styles.itemCard}>
                  <View style={styles.lessonBadge}>
                    <Ionicons name="document-text-outline" size={18} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{mat.title}</Text>
                    <Text style={styles.itemSub}>{mat.category || 'Study Note'} · {mat.fileName || 'PDF'}</Text>
                  </View>
                </View>
              ))
            )
          ) : subjectTests.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No tests published yet</Text>
              <Text style={styles.emptySub}>Online assessments for {selectedSubject.name} will appear here.</Text>
            </View>
          ) : (
            subjectTests.map((t) => (
              <Pressable key={t.id} style={styles.itemCard} onPress={() => setActiveTest(t)}>
                <View style={styles.lessonBadge}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={THEME.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{t.title}</Text>
                  <Text style={styles.itemSub}>
                    {t.durationMinutes ?? 20} mins · {t.totalMarks ?? 20} marks
                  </Text>
                </View>
                <View style={styles.viewBtn}>
                  <Text style={styles.viewBtnText}>Start</Text>
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>

        <LessonPlayerModal
          lesson={activeLesson}
          allLessons={subjectLessons}
          role={session.account.role}
          onClose={() => setActiveLesson(null)}
          onSelectLesson={(next) => setActiveLesson(next)}
          onProgressSaved={() => void load()}
        />

        <TestRunnerModal
          test={activeTest}
          onClose={() => setActiveTest(null)}
        />

        <Modal
          visible={addLessonOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setAddLessonOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Add Lesson to {selectedSubject.name}</Text>
                <Pressable onPress={() => setAddLessonOpen(false)}>
                  <Ionicons name="close" size={22} color={THEME.text} />
                </Pressable>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Lesson Title *"
                value={lessonTitle}
                onChangeText={setLessonTitle}
              />
              <TextInput
                style={styles.input}
                placeholder="Summary / Key topics"
                value={lessonSummary}
                onChangeText={setLessonSummary}
              />
              <TextInput
                style={styles.input}
                placeholder="Duration (e.g. 25 mins)"
                value={lessonDuration}
                onChangeText={setLessonDuration}
              />
              <TextInput
                style={styles.input}
                placeholder="Video URL (https://...)"
                value={lessonVideoUrl}
                onChangeText={setLessonVideoUrl}
                autoCapitalize="none"
              />
              <TextInput
                style={styles.input}
                placeholder="Study Note PDF URL (https://...)"
                value={lessonNotesUrl}
                onChangeText={setLessonNotesUrl}
                autoCapitalize="none"
              />
              <Pressable style={styles.saveBtn} disabled={savingLesson} onPress={handleAddLesson}>
                <Text style={styles.saveBtnText}>{savingLesson ? 'Saving...' : 'Publish Lesson'}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  /* MY CLASSES LIST VIEW (el-s2.png) */
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="school" size={16} color={THEME.white} />
          </View>
          <Text style={styles.brandText}>ELTNOY School</Text>
        </View>
        <Text style={styles.title}>My Classes</Text>
        <Text style={styles.subtitle}>
          Access enrolled subjects, track progress, and open your next lesson.
        </Text>

        <View style={[styles.segmentBar, { marginTop: 14 }]}>
          {(['current', 'completed'] as const).map((key) => {
            const active = segment === key;
            return (
              <Pressable
                key={key}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => setSegment(key)}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {key === 'current' ? 'Current' : 'Completed'}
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
          {filteredSubjects.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="book-outline" size={38} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No subjects in this tab</Text>
              <Text style={styles.emptySub}>
                School Admins can create Class Sections and Subjects from the Admin Hub.
              </Text>
            </View>
          ) : (
            filteredSubjects.map((subject) => (
              <View key={subject.id} style={styles.subjectCard}>
                <View style={styles.subjectTop}>
                  <View style={styles.subjectIconBox}>
                    <Ionicons name="book-outline" size={22} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subjectName}>{subject.name}</Text>
                    <Text style={styles.subjectMeta}>{subject.classLabel}</Text>
                    {subject.teacherName ? (
                      <Text style={styles.subjectTeacher}>{subject.teacherName}</Text>
                    ) : null}
                  </View>
                  <Pressable
                    style={styles.viewBtn}
                    onPress={() => {
                      setSelectedSubject(subject);
                      setDetailTab('lessons');
                    }}
                  >
                    <Text style={styles.viewBtnText}>View Class</Text>
                    <Ionicons name="arrow-forward" size={13} color={THEME.white} />
                  </Pressable>
                </View>

                <View style={styles.progressRow}>
                  <Text style={styles.progressLbl}>
                    Progress · {subject.lessonCount} lessons
                  </Text>
                  <Text style={styles.progressVal}>{subject.progressPct}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: `${Math.min(100, subject.progressPct)}%` }]}
                  />
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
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
  brandText: { fontSize: 15, fontWeight: '800', color: THEME.text },
  title: { fontSize: 24, fontWeight: '900', color: THEME.text },
  subtitle: { fontSize: 13, color: THEME.textMuted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12, paddingBottom: 28 },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: THEME.primary },
  segmentText: { fontSize: 13, fontWeight: '700', color: THEME.textMuted },
  segmentTextActive: { color: THEME.white },
  subjectCard: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  subjectTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  subjectIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectName: { fontSize: 17, fontWeight: '800', color: THEME.text },
  subjectMeta: { fontSize: 12, color: THEME.textMuted, fontWeight: '600', marginTop: 1 },
  subjectTeacher: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  viewBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLbl: { fontSize: 12, color: THEME.textMuted, fontWeight: '600' },
  progressVal: { fontSize: 12, color: THEME.text, fontWeight: '800' },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: THEME.primarySoft,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: THEME.primary, borderRadius: 999 },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: { fontSize: 17, fontWeight: '800', color: THEME.text },
  detailSub: { fontSize: 12, color: THEME.textMuted },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  addBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  bannerCard: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  bannerHeading: { fontSize: 19, fontWeight: '900', color: THEME.text },
  bannerPct: { fontSize: 16, fontWeight: '900', color: THEME.primary },
  bannerSub: { fontSize: 12, color: THEME.textMuted },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  continueBtnText: { color: THEME.white, fontSize: 14, fontWeight: '800' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  lessonBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: 14, fontWeight: '800', color: THEME.text },
  itemSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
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
  modalTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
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
  saveBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: THEME.white, fontSize: 14, fontWeight: '800' },
});
