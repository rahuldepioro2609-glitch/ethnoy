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
import type { AuthSession, TimetableEntryItem } from '../types';

interface Props {
  session: AuthSession;
}

const DAYS = [
  { key: 1, short: 'Mon', label: 'Monday' },
  { key: 2, short: 'Tue', label: 'Tuesday' },
  { key: 3, short: 'Wed', label: 'Wednesday' },
  { key: 4, short: 'Thu', label: 'Thursday' },
  { key: 5, short: 'Fri', label: 'Friday' },
  { key: 6, short: 'Sat', label: 'Saturday' },
] as const;

export function TimetableScreen({ session }: Props) {
  const canManage = session.account.role === 'teacher' || session.account.role === 'school_admin';
  const todayJs = new Date().getDay();
  const defaultDay = todayJs >= 1 && todayJs <= 6 ? todayJs : 1;

  const [selectedDay, setSelectedDay] = useState<number>(defaultDay);
  const [entries, setEntries] = useState<TimetableEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [classLabel, setClassLabel] = useState(session.account.classOrBatch || '');
  const [teacherName, setTeacherName] = useState(
    session.account.role === 'teacher' ? session.account.fullName : '',
  );
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:45');
  const [roomLabel, setRoomLabel] = useState('');
  const [entryType, setEntryType] = useState<'class' | 'break' | 'assembly' | 'lab'>('class');
  const [changeNotice, setChangeNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.timetable(selectedDay);
      setEntries(res.entries || []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDay]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const activeChangeNotice = useMemo(
    () => entries.find((item) => item.changeNotice && item.changeNotice.trim().length > 0)?.changeNotice || '',
    [entries],
  );

  const nextPeriodId = useMemo(() => {
    const classEntries = entries.filter((e) => e.entryType !== 'break');
    if (classEntries.length === 0) return null;
    const now = new Date();
    const currentHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const upcoming = classEntries.find((e) => e.endTime >= currentHm);
    return (upcoming || classEntries[0]).id;
  }, [entries]);

  async function handleSaveEntry() {
    if (!subjectName.trim() || !startTime.trim() || !endTime.trim()) {
      Alert.alert('Missing details', 'Subject/title, start time, and end time are required.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createTimetableEntry({
        subjectName: subjectName.trim(),
        classLabel: classLabel.trim(),
        teacherName: teacherName.trim(),
        dayOfWeek: selectedDay,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        roomLabel: roomLabel.trim(),
        entryType,
        changeNotice: changeNotice.trim(),
      });
      setModalOpen(false);
      setSubjectName('');
      setRoomLabel('');
      setChangeNotice('');
      await load();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Please try again');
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
          {canManage ? (
            <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
              <Ionicons name="add" size={16} color={THEME.white} />
              <Text style={styles.addBtnText}>Add Period</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.title}>Weekly Timetable</Text>
        <Text style={styles.subtitle}>
          {session.account.classOrBatch
            ? `${session.account.classOrBatch} · ${DAYS.find((d) => d.key === selectedDay)?.label}`
            : `${session.institute.instituteName} · ${DAYS.find((d) => d.key === selectedDay)?.label}`}
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayStrip}
        >
          {DAYS.map((day) => {
            const active = day.key === selectedDay;
            return (
              <Pressable
                key={day.key}
                style={[styles.dayPill, active && styles.dayPillActive]}
                onPress={() => setSelectedDay(day.key)}
              >
                <Text style={[styles.dayPillText, active && styles.dayPillTextActive]}>
                  {day.short}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
          {activeChangeNotice ? (
            <View style={styles.noticeBanner}>
              <View style={styles.noticeIcon}>
                <Ionicons name="notifications-outline" size={18} color={THEME.amber} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitle}>Schedule Change Notice</Text>
                <Text style={styles.noticeBody}>{activeChangeNotice}</Text>
              </View>
            </View>
          ) : null}

          {entries.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={38} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No periods scheduled</Text>
              <Text style={styles.emptySub}>
                {canManage
                  ? 'Tap "Add Period" above to publish the timetable for this day.'
                  : 'Your school has not published timetable periods for this day yet.'}
              </Text>
            </View>
          ) : (
            entries.map((entry) => {
              if (entry.entryType === 'break') {
                return (
                  <View key={entry.id} style={styles.breakBar}>
                    <Ionicons name="cafe-outline" size={16} color={THEME.amber} />
                    <Text style={styles.breakTitle}>{entry.subjectName || 'Break'}</Text>
                    <Text style={styles.breakTime}>
                      {entry.startTime} – {entry.endTime}
                    </Text>
                  </View>
                );
              }

              const isNext = entry.id === nextPeriodId && selectedDay === defaultDay;
              return (
                <View key={entry.id} style={styles.timelineRow}>
                  <View style={styles.timeCol}>
                    <Text style={styles.timeStart}>{entry.startTime}</Text>
                    <Text style={styles.timeEnd}>{entry.endTime}</Text>
                  </View>
                  <View style={[styles.periodCard, isNext && styles.periodCardNext]}>
                    <View style={styles.periodTop}>
                      <View style={{ flex: 1 }}>
                        {isNext ? (
                          <View style={styles.nextBadge}>
                            <Text style={styles.nextBadgeText}>Next Period</Text>
                          </View>
                        ) : null}
                        <Text style={[styles.subjectText, isNext && { color: THEME.white }]}>
                          {entry.subjectName}
                        </Text>
                      </View>
                      {entry.roomLabel ? (
                        <View style={[styles.roomPill, isNext && styles.roomPillNext]}>
                          <Ionicons
                            name="location-outline"
                            size={12}
                            color={isNext ? THEME.white : THEME.primary}
                          />
                          <Text style={[styles.roomText, isNext && { color: THEME.white }]}>
                            {entry.roomLabel}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.metaRow}>
                      {entry.teacherName ? (
                        <Text style={[styles.metaText, isNext && { color: '#DBEAFE' }]}>
                          {entry.teacherName}
                        </Text>
                      ) : null}
                      {entry.classLabel ? (
                        <Text style={[styles.metaText, isNext && { color: '#DBEAFE' }]}>
                          · {entry.classLabel}
                        </Text>
                      ) : null}
                      {entry.entryType === 'lab' ? (
                        <Text style={[styles.metaText, isNext && { color: '#DBEAFE' }]}>
                          · Lab
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Add {DAYS.find((d) => d.key === selectedDay)?.label} Period
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              <Text style={styles.label}>Type</Text>
              <View style={styles.typeRow}>
                {(['class', 'lab', 'break', 'assembly'] as const).map((t) => (
                  <Pressable
                    key={t}
                    style={[styles.typeChip, entryType === t && styles.typeChipActive]}
                    onPress={() => setEntryType(t)}
                  >
                    <Text style={[styles.typeChipText, entryType === t && { color: THEME.white }]}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Subject / Title *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Mathematics or Lunch Break"
                value={subjectName}
                onChangeText={setSubjectName}
              />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Start Time *</Text>
                  <TextInput style={styles.input} placeholder="09:00" value={startTime} onChangeText={setStartTime} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>End Time *</Text>
                  <TextInput style={styles.input} placeholder="09:45" value={endTime} onChangeText={setEndTime} />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Class / Section</Text>
                  <TextInput style={styles.input} placeholder="Class 8-A" value={classLabel} onChangeText={setClassLabel} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Room</Text>
                  <TextInput style={styles.input} placeholder="Room 204" value={roomLabel} onChangeText={setRoomLabel} />
                </View>
              </View>
              <Text style={styles.label}>Teacher Name</Text>
              <TextInput style={styles.input} placeholder="Teacher name" value={teacherName} onChangeText={setTeacherName} />
              <Text style={styles.label}>Change Notice (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Lab shifted to Room 105 today"
                value={changeNotice}
                onChangeText={setChangeNotice}
              />
            </ScrollView>
            <Pressable style={styles.saveBtn} disabled={saving} onPress={handleSaveEntry}>
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Period'}</Text>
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
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 14,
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
  addBtnText: { color: THEME.white, fontSize: 12, fontWeight: '700' },
  title: { fontSize: 24, fontWeight: '900', color: THEME.text },
  subtitle: { fontSize: 13, color: THEME.textMuted, marginTop: 2 },
  dayStrip: { gap: 8, marginTop: 14, paddingBottom: 2 },
  dayPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  dayPillActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  dayPillText: { fontSize: 13, fontWeight: '700', color: THEME.textMuted },
  dayPillTextActive: { color: THEME.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 12, paddingBottom: 30 },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.amberBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 12,
  },
  noticeIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeTitle: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  noticeBody: { fontSize: 13, color: '#78350F', marginTop: 2 },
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
  breakBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF9C3',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  breakTitle: { flex: 1, fontSize: 13, fontWeight: '800', color: '#854D0E' },
  breakTime: { fontSize: 12, fontWeight: '700', color: '#A16207' },
  timelineRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  timeCol: { width: 52, paddingTop: 12, alignItems: 'flex-end' },
  timeStart: { fontSize: 13, fontWeight: '800', color: THEME.text },
  timeEnd: { fontSize: 11, color: THEME.textMuted, marginTop: 2 },
  periodCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  periodCardNext: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primaryDark,
  },
  periodTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nextBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 4,
  },
  nextBadgeText: { color: THEME.white, fontSize: 11, fontWeight: '800' },
  subjectText: { fontSize: 16, fontWeight: '800', color: THEME.text },
  roomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  roomPillNext: { backgroundColor: 'rgba(255,255,255,0.2)' },
  roomText: { fontSize: 11, fontWeight: '700', color: THEME.primary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  metaText: { fontSize: 12, color: THEME.textMuted, fontWeight: '600' },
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
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.text },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  typeChipActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  typeChipText: { fontSize: 12, fontWeight: '700', color: THEME.textMuted },
  label: { fontSize: 12, fontWeight: '700', color: THEME.textMuted, marginBottom: 4, marginTop: 8 },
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
  row2: { flexDirection: 'row', gap: 10 },
  saveBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: THEME.white, fontSize: 15, fontWeight: '800' },
});
