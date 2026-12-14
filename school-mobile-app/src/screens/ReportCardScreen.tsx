import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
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
import type { AuthSession, ReportCardItem, SchoolAccount } from '../types';

export function ReportCardScreen({ session }: { session: AuthSession }) {
  const canPost = session.account.role === 'teacher' || session.account.role === 'school_admin';
  const [items, setItems] = useState<ReportCardItem[]>([]);
  const [students, setStudents] = useState<SchoolAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [marksObtained, setMarksObtained] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [rcRes, dirRes] = await Promise.all([
        schoolApi.reportCards(),
        canPost ? schoolApi.directory() : Promise.resolve({ accounts: [] as SchoolAccount[] }),
      ]);
      setItems(rcRes.reportCards ?? []);
      if (canPost) {
        const list = (dirRes.accounts ?? []).filter((a) => a.role === 'student');
        setStudents(list);
        if (!studentId && list[0]) setStudentId(list[0].id);
      }
    } catch (err) {
      Alert.alert('Report Card Error', err instanceof Error ? err.message : 'Unable to load marks.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canPost, studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePublish() {
    if (!studentId || !examTitle.trim() || !subject.trim()) {
      Alert.alert('Missing fields', 'Select student and enter exam title & subject.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createReportCard({
        studentAccountId: studentId,
        examTitle: examTitle.trim(),
        subject: subject.trim(),
        marksObtained: Number(marksObtained) || 0,
        maxMarks: Number(maxMarks) || 100,
        remarks: remarks.trim(),
      });
      setExamTitle('');
      setSubject('');
      setMarksObtained('');
      setRemarks('');
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to publish marks.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>Report Cards</Text>
          <Text style={styles.sub}>Exam marks, percentages & grades</Text>
        </View>
        {canPost ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={THEME.white} />
            <Text style={styles.addBtnText}>Add Marks</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.indigo} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          }
        >
          {items.length === 0 ? (
            <Text style={styles.empty}>No report card entries published yet.</Text>
          ) : (
            items.map((rc) => (
              <View key={rc.id} style={styles.card}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.exam}>{rc.examTitle}</Text>
                    <Text style={styles.subLine}>
                      {rc.subject} · {rc.studentName}
                    </Text>
                  </View>
                  <View style={styles.gradeBox}>
                    <Text style={styles.grade}>{rc.grade || '-'}</Text>
                    <Text style={styles.pct}>{rc.percentage}%</Text>
                  </View>
                </View>
                <Text style={styles.marks}>
                  Score: {rc.marksObtained} / {rc.maxMarks}
                </Text>
                {rc.remarks ? <Text style={styles.remarks}>{rc.remarks}</Text> : null}
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Publish Exam Marks</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {students.map((st) => (
                  <Pressable
                    key={st.id}
                    style={[styles.chip, studentId === st.id && styles.chipActive]}
                    onPress={() => setStudentId(st.id)}
                  >
                    <Text style={[styles.chipText, studentId === st.id && { color: THEME.white }]}>
                      {st.fullName}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <TextInput
              style={styles.input}
              placeholder="Exam Title (e.g. Half Yearly Exam)"
              value={examTitle}
              onChangeText={setExamTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Subject (e.g. Mathematics)"
              value={subject}
              onChangeText={setSubject}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Marks Obtained"
                keyboardType="numeric"
                value={marksObtained}
                onChangeText={setMarksObtained}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Max Marks"
                keyboardType="numeric"
                value={maxMarks}
                onChangeText={setMaxMarks}
              />
            </View>
            <TextInput
              style={styles.input}
              placeholder="Teacher Remarks (optional)"
              value={remarks}
              onChangeText={setRemarks}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handlePublish} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Saving...' : 'Publish'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  topBar: {
    backgroundColor: THEME.navy,
    paddingTop: 52,
    paddingBottom: 18,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: THEME.white, fontSize: 20, fontWeight: '800' },
  sub: { color: '#C7D2FE', fontSize: 12, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.indigo,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exam: { fontSize: 15, fontWeight: '700', color: THEME.text },
  subLine: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  gradeBox: {
    backgroundColor: THEME.indigoLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
  },
  grade: { fontSize: 16, fontWeight: '800', color: THEME.indigo },
  pct: { fontSize: 11, fontWeight: '700', color: THEME.navy },
  marks: { fontSize: 13, fontWeight: '700', color: THEME.emerald, marginTop: 8 },
  remarks: { fontSize: 12, color: THEME.textMuted, marginTop: 4 },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: THEME.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.navy, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.bg,
  },
  chipActive: { backgroundColor: THEME.navy, borderColor: THEME.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: THEME.text },
  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
    backgroundColor: '#FAFAFC',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: THEME.bg },
  cancelText: { color: THEME.text, fontWeight: '700' },
  saveBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: THEME.navy },
  saveText: { color: THEME.white, fontWeight: '700' },
});
