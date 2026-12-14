import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import type { TestAttemptItem, TestItem } from '../types';

interface Props {
  test: TestItem | null;
  onClose: () => void;
  onAttemptSubmitted?: (attempt: TestAttemptItem) => void;
}

type OptionKey = 'A' | 'B' | 'C' | 'D';

export function TestRunnerModal({ test, onClose, onAttemptSubmitted }: Props) {
  const questions = test?.questions ?? [];
  const durationSeconds = Math.max(60, (test?.durationMinutes ?? 20) * 60);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds);
  const [submitting, setSubmitting] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState<TestAttemptItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!test) return;
    setCurrentIndex(0);
    setAnswers({});
    setSecondsLeft(Math.max(60, (test.durationMinutes ?? 20) * 60));
    setSubmitting(false);
    setSubmittedAttempt(null);
    setSubmitError(null);
  }, [test]);

  const handleSubmit = useCallback(async () => {
    if (!test || submitting || submittedAttempt) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await schoolApi.submitTestAttempt(test.id, answers);
      setSubmittedAttempt(res.attempt);
      onAttemptSubmitted?.(res.attempt);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to submit test attempt';
      setSubmitError(message);
      Alert.alert('Submission failed', message);
    } finally {
      setSubmitting(false);
    }
  }, [test, submitting, submittedAttempt, answers, onAttemptSubmitted]);

  useEffect(() => {
    if (!test || submittedAttempt || submitting || questions.length === 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [test, submittedAttempt, submitting, questions.length, handleSubmit]);

  if (!test) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const timeLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const currentQ = questions[currentIndex];
  const progressWidth = questions.length > 0 ? Math.round(((currentIndex + 1) / questions.length) * 100) : 0;

  return (
    <Modal visible={Boolean(test)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Pressable style={styles.iconBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color={THEME.text} />
          </Pressable>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <View style={styles.secureRow}>
              <View style={styles.secureBadge}>
                <Ionicons name="shield-checkmark" size={11} color={THEME.primary} />
                <Text style={styles.secureText}>Secure Test</Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                {test.subject}
              </Text>
            </View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {test.title}
            </Text>
          </View>
          {!submittedAttempt && questions.length > 0 ? (
            <View style={[styles.timerPill, secondsLeft < 60 && styles.timerPillWarn]}>
              <Ionicons name="time-outline" size={14} color={THEME.white} />
              <Text style={styles.timerText}>{timeLabel}</Text>
            </View>
          ) : null}
        </View>

        {questions.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={44} color={THEME.primary} />
            <Text style={styles.emptyTitle}>Questions Not Added Yet</Text>
            <Text style={styles.emptySub}>
              Ask your teacher to publish MCQ questions for this assessment.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={onClose}>
              <Text style={styles.primaryBtnText}>Back to Assessments</Text>
            </Pressable>
          </View>
        ) : submittedAttempt ? (
          <ScrollView contentContainerStyle={styles.resultWrap}>
            <View
              style={[
                styles.scoreHero,
                submittedAttempt.passed ? styles.scorePass : styles.scoreFail,
              ]}
            >
              <Ionicons
                name={submittedAttempt.passed ? 'trophy-outline' : 'school-outline'}
                size={38}
                color={THEME.white}
              />
              <Text style={styles.scoreTitle}>
                {submittedAttempt.passed ? 'Assessment Passed' : 'Assessment Recorded'}
              </Text>
              <Text style={styles.scoreBig}>
                {submittedAttempt.score} / {submittedAttempt.maxScore}
              </Text>
              <Text style={styles.scorePct}>
                {submittedAttempt.percentage}% · Verified by Server
              </Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={[styles.statVal, { color: THEME.emerald }]}>
                  {submittedAttempt.correctCount ?? 0}
                </Text>
                <Text style={styles.statLbl}>Correct</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statVal, { color: THEME.rose }]}>
                  {submittedAttempt.wrongCount ?? 0}
                </Text>
                <Text style={styles.statLbl}>Wrong</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statVal, { color: THEME.textMuted }]}>
                  {submittedAttempt.unansweredCount ?? 0}
                </Text>
                <Text style={styles.statLbl}>Skipped</Text>
              </View>
            </View>

            <Pressable style={styles.primaryBtn} onPress={onClose}>
              <Text style={styles.primaryBtnText}>Done</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>
            <View style={styles.progressSection}>
              <View style={styles.progressMeta}>
                <Text style={styles.progressCount}>
                  Question {currentIndex + 1} of {questions.length}
                </Text>
                <Text style={styles.progressMarks}>{currentQ.marks} Marks</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressWidth}%` }]} />
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.paletteBar}
              contentContainerStyle={styles.paletteContent}
            >
              {questions.map((q, idx) => {
                const answered = Boolean(answers[q.id]);
                const active = idx === currentIndex;
                return (
                  <Pressable
                    key={q.id}
                    style={[
                      styles.paletteDot,
                      answered && styles.paletteAnswered,
                      active && styles.paletteActive,
                    ]}
                    onPress={() => setCurrentIndex(idx)}
                  >
                    <Text
                      style={[
                        styles.paletteText,
                        (answered || active) && { color: THEME.white },
                      ]}
                    >
                      {idx + 1}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView contentContainerStyle={styles.qWrap}>
              {submitError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{submitError}</Text>
                </View>
              ) : null}

              <View style={styles.questionCard}>
                <Text style={styles.qPrompt}>{currentQ.prompt}</Text>
              </View>

              {(
                [
                  ['A', currentQ.optionA],
                  ['B', currentQ.optionB],
                  ['C', currentQ.optionC],
                  ['D', currentQ.optionD],
                ] as const
              ).map(([key, text]) => {
                const selected = answers[currentQ.id] === key;
                return (
                  <Pressable
                    key={key}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: key }))}
                  >
                    <View style={[styles.optionBadge, selected && styles.optionBadgeSelected]}>
                      <Text style={[styles.optionBadgeText, selected && { color: THEME.white }]}>
                        {key}
                      </Text>
                    </View>
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                      {text}
                    </Text>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? THEME.primary : THEME.border}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                style={[styles.navBtn, currentIndex === 0 && styles.navBtnDisabled]}
                disabled={currentIndex === 0 || submitting}
                onPress={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                <Text style={styles.navBtnText}>Previous</Text>
              </Pressable>
              {currentIndex < questions.length - 1 ? (
                <Pressable
                  style={styles.nextBtn}
                  disabled={submitting}
                  onPress={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                >
                  <Text style={styles.nextBtnText}>Save & Next</Text>
                </Pressable>
              ) : (
                <Pressable style={styles.submitBtn} disabled={submitting} onPress={() => void handleSubmit()}>
                  {submitting ? (
                    <ActivityIndicator size="small" color={THEME.white} />
                  ) : (
                    <Text style={styles.nextBtnText}>Submit Test</Text>
                  )}
                </Pressable>
              )}
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  header: {
    backgroundColor: THEME.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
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
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  secureText: { fontSize: 10, fontWeight: '800', color: THEME.primary },
  headerSub: { color: THEME.textMuted, fontSize: 11, fontWeight: '600', flex: 1 },
  headerTitle: { color: THEME.text, fontSize: 15, fontWeight: '800', marginTop: 2 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  timerPillWarn: { backgroundColor: THEME.rose },
  timerText: { color: THEME.white, fontWeight: '800', fontSize: 13 },
  progressSection: {
    backgroundColor: THEME.surface,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressCount: { fontSize: 12, fontWeight: '800', color: THEME.primary },
  progressMarks: { fontSize: 12, fontWeight: '700', color: THEME.textMuted },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: THEME.primarySoft,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: THEME.primary, borderRadius: 999 },
  paletteBar: {
    maxHeight: 54,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  paletteContent: { paddingHorizontal: 14, alignItems: 'center', gap: 8 },
  paletteDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteAnswered: { backgroundColor: THEME.emerald, borderColor: THEME.emerald },
  paletteActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  paletteText: { fontSize: 12, fontWeight: '800', color: THEME.text },
  qWrap: { padding: 16, gap: 10 },
  errorBox: {
    backgroundColor: THEME.roseBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  errorText: { color: THEME.rose, fontSize: 13, fontWeight: '700' },
  questionCard: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    marginBottom: 4,
  },
  qPrompt: { fontSize: 16, fontWeight: '700', color: THEME.text, lineHeight: 23 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
  },
  optionCardSelected: { borderColor: THEME.primary, backgroundColor: THEME.primarySoft },
  optionBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: THEME.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBadgeSelected: { backgroundColor: THEME.primary },
  optionBadgeText: { fontSize: 13, fontWeight: '800', color: THEME.text },
  optionText: { flex: 1, fontSize: 14, color: THEME.text },
  optionTextSelected: { fontWeight: '700', color: THEME.primaryDark },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderColor: THEME.border,
  },
  navBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: THEME.bg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  navBtnDisabled: { opacity: 0.45 },
  navBtnText: { fontWeight: '700', color: THEME.text },
  nextBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: THEME.primary,
    alignItems: 'center',
  },
  submitBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: THEME.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: { fontWeight: '800', color: THEME.white, fontSize: 15 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: THEME.text },
  emptySub: { textAlign: 'center', color: THEME.textMuted, fontSize: 14, marginBottom: 8 },
  resultWrap: { padding: 18, gap: 14 },
  scoreHero: { borderRadius: 22, padding: 24, alignItems: 'center', gap: 6 },
  scorePass: { backgroundColor: THEME.emerald },
  scoreFail: { backgroundColor: THEME.primary },
  scoreTitle: { color: THEME.white, fontSize: 18, fontWeight: '800' },
  scoreBig: { color: THEME.white, fontSize: 34, fontWeight: '900' },
  scorePct: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  statVal: { fontSize: 22, fontWeight: '800' },
  statLbl: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  primaryBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 28,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: THEME.white, fontWeight: '800', fontSize: 15 },
});
