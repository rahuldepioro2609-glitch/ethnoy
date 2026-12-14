import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { THEME } from '../theme';
import type { AttendanceRecord, AttendanceRosterItem, AuthSession } from '../types';

export function AttendanceScreen({ session }: { session: AuthSession }) {
  const isStaff = session.account.role === 'teacher' || session.account.role === 'school_admin';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0, late: 0, percent: 0 });

  const [rosterDate, setRosterDate] = useState('');
  const [roster, setRoster] = useState<AttendanceRosterItem[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.attendance();
      if (isStaff) {
        setRosterDate(res.date ?? '');
        setRoster(res.roster ?? []);
      } else {
        setRecords(res.records ?? []);
        if (res.summary) setSummary(res.summary);
      }
    } catch (err) {
      Alert.alert('Attendance Error', err instanceof Error ? err.message : 'Unable to load attendance.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isStaff]);

  useEffect(() => {
    void load();
  }, [load]);

  function setStatus(studentAccountId: string, status: 'present' | 'absent' | 'late') {
    setRoster((prev) =>
      prev.map((item) => (item.studentAccountId === studentAccountId ? { ...item, status } : item)),
    );
  }

  async function saveAttendance() {
    const entries = roster
      .filter((item) => item.status !== null)
      .map((item) => ({
        studentAccountId: item.studentAccountId,
        status: item.status as 'present' | 'absent' | 'late',
        remarks: item.remarks,
      }));
    if (entries.length === 0) {
      Alert.alert('Nothing marked', 'Tap P, A, or L for at least one student.');
      return;
    }
    setSaving(true);
    try {
      const res = await schoolApi.markAttendance({
        attendanceDate: rosterDate || undefined,
        entries,
      });
      Alert.alert('Saved', `Attendance saved for ${res.count} student(s) on ${res.date}.`);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not save attendance.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>{isStaff ? 'Mark Attendance' : 'Attendance Record'}</Text>
          <Text style={styles.sub}>
            {isStaff
              ? `Date: ${rosterDate || 'Today'}`
              : session.account.role === 'parent' && session.linkedStudent
                ? `Child: ${session.linkedStudent.fullName}`
                : session.account.fullName}
          </Text>
        </View>
        {isStaff ? (
          <Pressable style={styles.saveBtn} onPress={saveAttendance} disabled={saving}>
            <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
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
          {!isStaff ? (
            <>
              <View style={styles.summaryRow}>
                <View style={styles.sumBox}>
                  <Text style={[styles.sumVal, { color: THEME.emerald }]}>{summary.percent}%</Text>
                  <Text style={styles.sumLbl}>Overall</Text>
                </View>
                <View style={styles.sumBox}>
                  <Text style={[styles.sumVal, { color: THEME.emerald }]}>{summary.present}</Text>
                  <Text style={styles.sumLbl}>Present</Text>
                </View>
                <View style={styles.sumBox}>
                  <Text style={[styles.sumVal, { color: THEME.rose }]}>{summary.absent}</Text>
                  <Text style={styles.sumLbl}>Absent</Text>
                </View>
                <View style={styles.sumBox}>
                  <Text style={[styles.sumVal, { color: THEME.amber }]}>{summary.late}</Text>
                  <Text style={styles.sumLbl}>Late</Text>
                </View>
              </View>

              {records.length === 0 ? (
                <Text style={styles.empty}>No attendance records marked yet.</Text>
              ) : (
                records.map((r) => (
                  <View key={r.id} style={styles.rowCard}>
                    <View>
                      <Text style={styles.name}>{r.attendanceDate}</Text>
                      {r.batchName ? <Text style={styles.meta}>{r.batchName}</Text> : null}
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        r.status === 'present'
                          ? { backgroundColor: THEME.emeraldBg }
                          : r.status === 'absent'
                            ? { backgroundColor: THEME.roseBg }
                            : { backgroundColor: THEME.amberBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          r.status === 'present'
                            ? { color: THEME.emerald }
                            : r.status === 'absent'
                              ? { color: THEME.rose }
                              : { color: THEME.amber },
                        ]}
                      >
                        {r.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </>
          ) : roster.length === 0 ? (
            <Text style={styles.empty}>
              No student accounts found. Create Student accounts from the Accounts tab first.
            </Text>
          ) : (
            roster.map((student) => (
              <View key={student.studentAccountId} style={styles.rowCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{student.fullName}</Text>
                  <Text style={styles.meta}>
                    {student.classOrBatch || 'Student'}
                    {student.rollNo ? ` · Roll ${student.rollNo}` : ''}
                  </Text>
                </View>
                <View style={styles.markBtns}>
                  {(['present', 'absent', 'late'] as const).map((st) => {
                    const active = student.status === st;
                    const label = st === 'present' ? 'P' : st === 'absent' ? 'A' : 'L';
                    const activeColor =
                      st === 'present' ? THEME.emerald : st === 'absent' ? THEME.rose : THEME.amber;
                    return (
                      <Pressable
                        key={st}
                        style={[
                          styles.markChip,
                          active && { backgroundColor: activeColor, borderColor: activeColor },
                        ]}
                        onPress={() => setStatus(student.studentAccountId, st)}
                      >
                        <Text style={[styles.markChipText, active && { color: THEME.white }]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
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
  saveBtn: {
    backgroundColor: THEME.emerald,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  saveBtnText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10 },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  sumBox: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  sumVal: { fontSize: 18, fontWeight: '800' },
  sumLbl: { fontSize: 11, color: THEME.textMuted, marginTop: 2 },
  rowCard: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  name: { fontSize: 14, fontWeight: '700', color: THEME.text },
  meta: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: '800' },
  markBtns: { flexDirection: 'row', gap: 6 },
  markChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.bg,
  },
  markChipText: { fontWeight: '800', fontSize: 13, color: THEME.text },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
});
