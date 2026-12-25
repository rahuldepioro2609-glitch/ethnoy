import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import type {
  AttendanceRecord,
  AttendanceRosterItem,
  AuthSession,
  ReportCardItem,
} from '../types';

interface Props {
  session: AuthSession;
  selectedChildId?: string | null;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AttendanceScreen({ session, selectedChildId }: Props) {
  const role = session.account.role;
  const isStaff = role === 'teacher' || role === 'school_admin';

  const [date, setDate] = useState(getTodayIso());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0, late: 0, percent: 0 });
  const [roster, setRoster] = useState<AttendanceRosterItem[]>([]);
  const [reportCards, setReportCards] = useState<ReportCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const childParam = role === 'parent' ? selectedChildId : undefined;
      const [attRes, rcRes] = await Promise.all([
        schoolApi.attendance(isStaff ? date : undefined, childParam),
        isStaff
          ? Promise.resolve({ reportCards: [] })
          : schoolApi.reportCards(childParam).catch(() => ({ reportCards: [] })),
      ]);
      if (isStaff) {
        setRoster(attRes.roster || []);
      } else {
        setRecords(attRes.records || []);
        setSummary(attRes.summary || { total: 0, present: 0, absent: 0, late: 0, percent: 0 });
        setReportCards(rcRes.reportCards || []);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [date, isStaff, role, selectedChildId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const monthCalendar = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const statusByDate = new Map<string, AttendanceRecord['status']>();
    for (const rec of records) {
      statusByDate.set(rec.attendanceDate.slice(0, 10), rec.status);
    }
    const items: Array<{ day: number; iso: string; status: AttendanceRecord['status'] | null }> = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      items.push({ day: d, iso, status: statusByDate.get(iso) ?? null });
    }
    const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return { monthLabel, items };
  }, [records]);

  function setStudentStatus(studentAccountId: string, status: 'present' | 'absent' | 'late') {
    setRoster((prev) =>
      prev.map((row) => (row.studentAccountId === studentAccountId ? { ...row, status } : row)),
    );
  }

  async function handleSaveAttendance() {
    const entries = roster
      .filter((r) => r.status !== null)
      .map((r) => ({
        studentAccountId: r.studentAccountId,
        status: r.status as 'present' | 'absent' | 'late',
        remarks: r.remarks || '',
      }));
    if (entries.length === 0) {
      Alert.alert('No attendance marked', 'Mark at least one student before saving.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.markAttendance({
        attendanceDate: date,
        batchName: session.account.classOrBatch || 'School',
        entries,
      });
      Alert.alert('Attendance saved', `Saved attendance for ${entries.length} students on ${date}.`);
      await load();
    } catch (err) {
      Alert.alert('Save failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="school" size={16} color={THEME.white} />
          </View>
          <Text style={styles.brandText}>ELTNOY School</Text>
        </View>
        <Text style={styles.title}>{isStaff ? 'Daily Attendance' : 'Attendance & Results'}</Text>
        <Text style={styles.subtitle}>
          {isStaff
            ? `Mark present, absent, or late for ${date}`
            : 'Monthly attendance calendar, subject assessments, and published term results.'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : isStaff ? (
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
          <View style={styles.dateBar}>
            <Pressable
              style={styles.dateNavBtn}
              onPress={() => {
                const d = new Date(`${date}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() - 1);
                setDate(d.toISOString().slice(0, 10));
              }}
            >
              <Ionicons name="chevron-back" size={18} color={THEME.primary} />
            </Pressable>
            <Text style={styles.dateText}>{date}</Text>
            <Pressable
              style={styles.dateNavBtn}
              onPress={() => {
                const d = new Date(`${date}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() + 1);
                setDate(d.toISOString().slice(0, 10));
              }}
            >
              <Ionicons name="chevron-forward" size={18} color={THEME.primary} />
            </Pressable>
          </View>

          {roster.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No students found</Text>
              <Text style={styles.emptySub}>Add student accounts in Admin Hub to mark attendance.</Text>
            </View>
          ) : (
            <>
              {roster.map((student) => (
                <View key={student.studentAccountId} style={styles.rosterCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rosterName}>{student.fullName}</Text>
                    <Text style={styles.rosterSub}>
                      {student.classOrBatch || 'Student'} {student.rollNo ? `· Roll ${student.rollNo}` : ''}
                    </Text>
                  </View>
                  <View style={styles.statusBtns}>
                    {(['present', 'absent', 'late'] as const).map((st) => {
                      const active = student.status === st;
                      const activeColor =
                        st === 'present' ? THEME.emerald : st === 'absent' ? THEME.rose : THEME.amber;
                      return (
                        <Pressable
                          key={st}
                          style={[
                            styles.statusChip,
                            active && { backgroundColor: activeColor, borderColor: activeColor },
                          ]}
                          onPress={() => setStudentStatus(student.studentAccountId, st)}
                        >
                          <Text style={[styles.statusChipText, active && { color: THEME.white }]}>
                            {st[0].toUpperCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
              <Pressable style={styles.saveBtn} disabled={saving} onPress={handleSaveAttendance}>
                <Text style={styles.saveBtnText}>
                  {saving ? 'Saving Attendance...' : 'Save Attendance'}
                </Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      ) : (
        /* STUDENT & PARENT PROGRESS VIEW (el-s9.png) */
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
          {/* Monthly Attendance Summary Ring */}
          <View style={styles.summaryCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardHeading}>Monthly Attendance</Text>
              <Text style={styles.cardSub}>{monthCalendar.monthLabel}</Text>
              <View style={styles.legendRow}>
                <Text style={[styles.legendItem, { color: THEME.emerald }]}>
                  ● Present: {summary.present}
                </Text>
                <Text style={[styles.legendItem, { color: THEME.rose }]}>
                  ● Absent: {summary.absent}
                </Text>
                <Text style={[styles.legendItem, { color: THEME.amber }]}>
                  ● Late: {summary.late}
                </Text>
              </View>
            </View>
            <View style={styles.ring}>
              <Text style={styles.ringVal}>{summary.percent}%</Text>
            </View>
          </View>

          {/* Monthly Calendar Grid */}
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Attendance Calendar</Text>
            <View style={styles.calGrid}>
              {monthCalendar.items.map((cell) => {
                const bg =
                  cell.status === 'present'
                    ? THEME.emeraldBg
                    : cell.status === 'absent'
                      ? THEME.roseBg
                      : cell.status === 'late'
                        ? THEME.amberBg
                        : THEME.bg;
                const txt =
                  cell.status === 'present'
                    ? THEME.emerald
                    : cell.status === 'absent'
                      ? THEME.rose
                      : cell.status === 'late'
                        ? THEME.amber
                        : THEME.textMuted;
                return (
                  <View key={cell.iso} style={[styles.calCell, { backgroundColor: bg }]}>
                    <Text style={[styles.calDay, { color: txt }]}>{cell.day}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Subject Assessments & Term Results */}
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Subject Assessments & Results</Text>
            {reportCards.length === 0 ? (
              <Text style={styles.cardSub}>
                No published report cards yet. Results published by teachers will appear here.
              </Text>
            ) : (
              reportCards.map((rc) => (
                <View key={rc.id} style={styles.resultRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultSubj}>{rc.subject}</Text>
                    <Text style={styles.resultMeta}>
                      {rc.examTitle} {rc.remarks ? `· ${rc.remarks}` : ''}
                    </Text>
                  </View>
                  <View style={styles.gradePill}>
                    <Text style={styles.gradeText}>
                      {rc.marksObtained}/{rc.maxMarks} ({rc.grade})
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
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
  title: { fontSize: 23, fontWeight: '900', color: THEME.text },
  subtitle: { fontSize: 13, color: THEME.textMuted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12, paddingBottom: 30 },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  dateNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: { fontSize: 15, fontWeight: '800', color: THEME.text },
  rosterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  rosterName: { fontSize: 15, fontWeight: '800', color: THEME.text },
  rosterSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  statusBtns: { flexDirection: 'row', gap: 6 },
  statusChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipText: { fontSize: 13, fontWeight: '800', color: THEME.text },
  saveBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: THEME.white, fontSize: 15, fontWeight: '800' },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 12,
  },
  ring: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 6,
    borderColor: THEME.primary,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringVal: { fontSize: 16, fontWeight: '900', color: THEME.text },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 10,
  },
  cardHeading: { fontSize: 16, fontWeight: '800', color: THEME.text },
  cardSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  legendItem: { fontSize: 12, fontWeight: '700' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  calCell: {
    width: 38,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDay: { fontSize: 12, fontWeight: '800' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: THEME.border,
  },
  resultSubj: { fontSize: 14, fontWeight: '800', color: THEME.text },
  resultMeta: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  gradePill: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  gradeText: { fontSize: 12, fontWeight: '800', color: THEME.primary },
  emptyCard: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  emptySub: { fontSize: 13, color: THEME.textMuted, textAlign: 'center' },
});
