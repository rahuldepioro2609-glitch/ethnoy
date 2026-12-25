import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { TestRunnerModal } from '../components/TestRunnerModal';
import { THEME } from '../theme';
import type {
  AuthSession,
  LiveClassItem,
  PdfMaterialItem,
  RecordedVideoItem,
  TestItem,
} from '../types';

export type LmsTab = 'live' | 'videos' | 'pdfs' | 'tests';

export function LmsScreen({
  session,
  initialTab = 'live',
}: {
  session: AuthSession;
  initialTab?: LmsTab;
}) {
  const [subTab, setSubTab] = useState<LmsTab>(initialTab);
  const [liveClasses, setLiveClasses] = useState<LiveClassItem[]>([]);
  const [recordedVideos, setRecordedVideos] = useState<RecordedVideoItem[]>([]);
  const [pdfMaterials, setPdfMaterials] = useState<PdfMaterialItem[]>([]);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTest, setActiveTest] = useState<TestItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [batchName, setBatchName] = useState('');
  const [scheduleLabel, setScheduleLabel] = useState('Today · 5:00 PM');
  const [joinUrl, setJoinUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const canCreate = session.account.role === 'teacher' || session.account.role === 'school_admin';

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.lms();
      setLiveClasses(res.liveClasses ?? []);
      setRecordedVideos(res.recordedVideos ?? []);
      setPdfMaterials(res.pdfMaterials ?? []);
      setTests(res.tests ?? []);
    } catch (err) {
      Alert.alert('LMS Error', err instanceof Error ? err.message : 'Unable to load LMS.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateLiveClass() {
    if (!title.trim()) {
      Alert.alert('Missing title', 'Please enter a live class title.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createLiveClass({
        title: title.trim(),
        subject: subject.trim() || 'General',
        batchName: batchName.trim() || 'All Classes',
        provider: joinUrl.includes('zoom.us') ? 'zoom' : 'youtube_live',
        scheduleLabel: scheduleLabel.trim() || 'Today · Live',
        joinUrl: joinUrl.trim(),
      });
      setTitle('');
      setSubject('');
      setBatchName('');
      setJoinUrl('');
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to schedule live class.');
    } finally {
      setSaving(false);
    }
  }

  function openExternal(url?: string) {
    if (!url) {
      Alert.alert('No link attached', 'Teacher has not attached a join/watch URL yet.');
      return;
    }
    void Linking.openURL(url);
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>Study, Live & Tests</Text>
          <Text style={styles.sub}>Synced with ELTNOY School LMS</Text>
        </View>
        {canCreate ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={THEME.white} />
            <Text style={styles.addBtnText}>Live</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.tabRow}>
        {(
          [
            ['live', `Live (${liveClasses.length})`],
            ['videos', `Videos (${recordedVideos.length})`],
            ['pdfs', `PDFs (${pdfMaterials.length})`],
            ['tests', `Tests (${tests.length})`],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            style={[styles.pill, subTab === key && styles.pillActive]}
            onPress={() => setSubTab(key)}
          >
            <Text style={[styles.pillText, subTab === key && styles.pillTextActive]}>{label}</Text>
          </Pressable>
        ))}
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
          {subTab === 'live' &&
            (liveClasses.length === 0 ? (
              <Text style={styles.empty}>No live classes scheduled yet.</Text>
            ) : (
              liveClasses.map((item) => {
                const url = item.youtubeLiveUrl || item.zoomJoinUrl || item.obsPlaybackUrl;
                return (
                  <View key={item.id} style={styles.card}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardSub}>
                      {item.subject} · {item.batchName}
                    </Text>
                    <Text style={styles.cardMeta}>
                      {item.scheduleLabel || 'Scheduled'}
                      {item.teacherName ? ` · ${item.teacherName}` : ''}
                    </Text>
                    {url ? (
                      <Pressable style={styles.joinBtn} onPress={() => openExternal(url)}>
                        <Ionicons name="videocam-outline" size={16} color={THEME.white} />
                        <Text style={styles.joinBtnText}>Join Live Class</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            ))}

          {subTab === 'videos' &&
            (recordedVideos.length === 0 ? (
              <Text style={styles.empty}>No recorded videos uploaded yet.</Text>
            ) : (
              recordedVideos.map((v) => (
                <View key={v.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{v.title}</Text>
                  <Text style={styles.cardSub}>
                    {v.subject} · {v.batchName} {v.durationLabel ? `· ${v.durationLabel}` : ''}
                  </Text>
                  {v.youtubeUrl ? (
                    <Pressable style={styles.joinBtn} onPress={() => openExternal(v.youtubeUrl)}>
                      <Ionicons name="play-circle-outline" size={16} color={THEME.white} />
                      <Text style={styles.joinBtnText}>Watch Video</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            ))}

          {subTab === 'pdfs' &&
            (pdfMaterials.length === 0 ? (
              <Text style={styles.empty}>No study PDFs uploaded yet.</Text>
            ) : (
              pdfMaterials.map((m) => (
                <View key={m.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{m.title}</Text>
                  <Text style={styles.cardSub}>
                    {m.subject} · {m.batchName} {m.category ? `· ${m.category}` : ''}
                  </Text>
                  <Text style={styles.cardMeta}>{m.fileName || 'PDF Document'}</Text>
                </View>
              ))
            ))}

          {subTab === 'tests' &&
            (tests.length === 0 ? (
              <Text style={styles.empty}>No published tests yet.</Text>
            ) : (
              tests.map((t) => (
                <View key={t.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{t.title}</Text>
                  <Text style={styles.cardSub}>
                    {t.subject} {t.classBatch ? `· ${t.classBatch}` : ''}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {t.questionCount ?? 0} Qs · {t.totalMarks ?? 0} Marks · {t.durationMinutes ?? 20} mins
                  </Text>
                  <Pressable style={styles.joinBtn} onPress={() => setActiveTest(t)}>
                    <Ionicons name="create-outline" size={16} color={THEME.white} />
                    <Text style={styles.joinBtnText}>Attempt Online Test</Text>
                  </Pressable>
                </View>
              ))
            ))}
        </ScrollView>
      )}

      <TestRunnerModal test={activeTest} onClose={() => setActiveTest(null)} />

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Schedule Live Class</Text>
            <TextInput
              style={styles.input}
              placeholder="Class Title (e.g. Algebra Revision)"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Subject (e.g. Mathematics)"
              value={subject}
              onChangeText={setSubject}
            />
            <TextInput
              style={styles.input}
              placeholder="Class / Batch (e.g. Class 10-A)"
              value={batchName}
              onChangeText={setBatchName}
            />
            <TextInput
              style={styles.input}
              placeholder="Schedule (e.g. Today · 5:00 PM)"
              value={scheduleLabel}
              onChangeText={setScheduleLabel}
            />
            <TextInput
              style={styles.input}
              placeholder="YouTube Live / Zoom Join URL (optional)"
              autoCapitalize="none"
              value={joinUrl}
              onChangeText={setJoinUrl}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.saveBtn}
                onPress={handleCreateLiveClass}
                disabled={saving}
              >
                <Text style={styles.saveText}>{saving ? 'Saving...' : 'Schedule'}</Text>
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
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  pill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: THEME.bg,
  },
  pillActive: { backgroundColor: THEME.navy },
  pillText: { fontSize: 12, fontWeight: '700', color: THEME.textMuted },
  pillTextActive: { color: THEME.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  cardSub: { fontSize: 13, color: THEME.textMuted, marginTop: 3 },
  cardMeta: { fontSize: 12, color: THEME.indigo, marginTop: 6, fontWeight: '600' },
  joinBtn: {
    marginTop: 10,
    backgroundColor: THEME.indigo,
    borderRadius: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  joinBtnText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: THEME.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.navy, marginBottom: 12 },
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
