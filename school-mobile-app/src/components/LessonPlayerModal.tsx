import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { THEME } from '../theme';
import type { LessonItem, SchoolAppRole } from '../types';

interface Props {
  lesson: LessonItem | null;
  allLessons?: LessonItem[];
  role: SchoolAppRole;
  onClose: () => void;
  onSelectLesson?: (lesson: LessonItem) => void;
  onProgressSaved?: (lessonId: string, progressPct: number) => void;
}

export function LessonPlayerModal({
  lesson,
  allLessons = [],
  role,
  onClose,
  onSelectLesson,
  onProgressSaved,
}: Props) {
  const [tab, setTab] = useState<'overview' | 'notes'>('overview');
  const [progressPct, setProgressPct] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lesson) return;
    setProgressPct(lesson.progressPct || 0);
    setTab('overview');
  }, [lesson]);

  if (!lesson) return null;

  const isCompleted = progressPct >= 100;

  async function handleMarkProgress(nextPct: number) {
    if (!lesson || role !== 'student') return;
    setSaving(true);
    try {
      const res = await schoolApi.saveLessonProgress(lesson.id, nextPct);
      setProgressPct(res.progress.progressPct);
      onProgressSaved?.(lesson.id, res.progress.progressPct);
    } catch (err) {
      Alert.alert('Could not update progress', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSaving(false);
    }
  }

  async function openExternalUrl(url: string, label: string) {
    const trimmed = url.trim();
    if (!trimmed) {
      Alert.alert('Not linked yet', `${label} has not been attached to this lesson yet.`);
      return;
    }
    try {
      const supported = await Linking.canOpenURL(trimmed);
      if (!supported) {
        Alert.alert('Cannot open link', trimmed);
        return;
      }
      await Linking.openURL(trimmed);
      if (role === 'student' && progressPct < 50) {
        handleMarkProgress(50);
      }
    } catch {
      Alert.alert('Unable to open link', trimmed);
    }
  }

  return (
    <Modal visible={Boolean(lesson)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Pressable style={styles.iconBtn} onPress={onClose}>
            <Ionicons name="arrow-back" size={20} color={THEME.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerSub}>{lesson.subjectName}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {lesson.title}
            </Text>
          </View>
          {lesson.durationLabel ? (
            <View style={styles.durationBadge}>
              <Ionicons name="time-outline" size={13} color={THEME.primary} />
              <Text style={styles.durationText}>{lesson.durationLabel}</Text>
            </View>
          ) : null}
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.videoCard}>
            <View style={styles.videoStage}>
              <Pressable
                style={styles.playCircle}
                onPress={() => openExternalUrl(lesson.videoUrl, 'Lesson video')}
              >
                <Ionicons name="play" size={30} color={THEME.white} style={{ marginLeft: 3 }} />
              </Pressable>
              <Text style={styles.videoStageTitle} numberOfLines={2}>
                {lesson.title}
              </Text>
              <Text style={styles.videoStageSub}>
                {lesson.videoUrl
                  ? 'Tap play to open the hosted lesson stream'
                  : 'Video stream URL not yet published by teacher'}
              </Text>
            </View>

            <View style={styles.progressBarWrap}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.min(100, progressPct)}%` }]} />
              </View>
              <Text style={styles.progressText}>{progressPct}% watched</Text>
            </View>
          </View>

          <View style={styles.teacherCard}>
            <View style={styles.teacherAvatar}>
              <Ionicons name="person" size={20} color={THEME.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.teacherName}>{lesson.teacherName || 'Subject Teacher'}</Text>
              <Text style={styles.teacherSub}>
                {lesson.classLabel ? `${lesson.classLabel} · ` : ''}Chapter {lesson.chapterOrder}
              </Text>
            </View>
            {role === 'student' ? (
              <Pressable
                style={[styles.completeBtn, isCompleted && styles.completeBtnDone]}
                disabled={saving}
                onPress={() => handleMarkProgress(isCompleted ? 50 : 100)}
              >
                <Ionicons
                  name={isCompleted ? 'checkmark-circle' : 'checkmark-circle-outline'}
                  size={16}
                  color={isCompleted ? THEME.emerald : THEME.white}
                />
                <Text style={[styles.completeBtnText, isCompleted && { color: THEME.emerald }]}>
                  {saving ? 'Saving...' : isCompleted ? 'Completed' : 'Mark Complete'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.segmentRow}>
            {(['overview', 'notes'] as const).map((key) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setTab(key)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {key === 'overview' ? 'Overview & Chapters' : 'Study Notes'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {tab === 'overview' ? (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Lesson Overview</Text>
              <Text style={styles.summaryText}>
                {lesson.summary || 'No written lesson summary was added by the teacher.'}
              </Text>

              {allLessons.length > 0 ? (
                <>
                  <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Chapters in this Class</Text>
                  {allLessons.map((item) => {
                    const current = item.id === lesson.id;
                    const done = item.progressPct >= 100;
                    const locked = item.status === 'locked';
                    return (
                      <Pressable
                        key={item.id}
                        style={[styles.chapterRow, current && styles.chapterRowActive]}
                        disabled={locked}
                        onPress={() => onSelectLesson?.(item)}
                      >
                        <Ionicons
                          name={
                            locked
                              ? 'lock-closed-outline'
                              : done
                                ? 'checkmark-circle'
                                : current
                                  ? 'play-circle'
                                  : 'ellipse-outline'
                          }
                          size={20}
                          color={
                            locked
                              ? THEME.textMuted
                              : done
                                ? THEME.emerald
                                : current
                                  ? THEME.primary
                                  : THEME.textMuted
                          }
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.chapterTitle, locked && { color: THEME.textMuted }]}>
                            {item.chapterOrder}. {item.title}
                          </Text>
                          <Text style={styles.chapterSub}>
                            {item.durationLabel || 'Recorded lesson'} · {item.progressPct}% done
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </>
              ) : null}
            </View>
          ) : (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Attached Study Note</Text>
              {lesson.notesUrl ? (
                <Pressable
                  style={styles.noteRow}
                  onPress={() => openExternalUrl(lesson.notesUrl, 'Study Note PDF')}
                >
                  <View style={styles.noteIcon}>
                    <Ionicons name="document-text-outline" size={22} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noteTitle}>{lesson.title} — Study Note</Text>
                    <Text style={styles.noteSub} numberOfLines={1}>
                      {lesson.notesUrl}
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={THEME.primary} />
                </Pressable>
              ) : (
                <Text style={styles.summaryText}>
                  No PDF study note has been attached to this lesson yet.
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSub: { fontSize: 11, fontWeight: '700', color: THEME.primary },
  headerTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  durationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  durationText: { fontSize: 11, fontWeight: '700', color: THEME.primary },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  videoCard: {
    backgroundColor: '#0F172A',
    borderRadius: 22,
    overflow: 'hidden',
  },
  videoStage: {
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
  },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoStageTitle: {
    color: THEME.white,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  videoStageSub: { color: '#94A3B8', fontSize: 12, textAlign: 'center' },
  progressBarWrap: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#334155',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: THEME.primary, borderRadius: 999 },
  progressText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  teacherCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  teacherAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teacherName: { fontSize: 15, fontWeight: '800', color: THEME.text },
  teacherSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  completeBtnDone: { backgroundColor: THEME.emeraldBg, borderWidth: 1, borderColor: '#A7F3D0' },
  completeBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: THEME.primary },
  segmentText: { fontSize: 13, fontWeight: '700', color: THEME.textMuted },
  segmentTextActive: { color: THEME.white },
  sectionCard: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: THEME.text, marginBottom: 8 },
  summaryText: { fontSize: 14, color: THEME.textMuted, lineHeight: 20 },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginTop: 6,
    backgroundColor: THEME.bg,
  },
  chapterRowActive: { backgroundColor: THEME.primarySoft, borderWidth: 1, borderColor: '#BFDBFE' },
  chapterTitle: { fontSize: 14, fontWeight: '700', color: THEME.text },
  chapterSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.bg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  noteIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteTitle: { fontSize: 14, fontWeight: '800', color: THEME.text },
  noteSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
});
