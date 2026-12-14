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
import type { AuthSession, NoticeItem } from '../types';

export function NoticesScreen({ session }: { session: AuthSession }) {
  const canPost = session.account.role === 'teacher' || session.account.role === 'school_admin';
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'students' | 'parents' | 'teachers'>('all');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.notices();
      setNotices(res.notices ?? []);
    } catch (err) {
      Alert.alert('Notices Error', err instanceof Error ? err.message : 'Unable to load notices.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePublish() {
    if (!title.trim()) {
      Alert.alert('Missing title', 'Please enter notice title.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createNotice({
        title: title.trim(),
        body: body.trim(),
        audience,
        priority,
      });
      setTitle('');
      setBody('');
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not publish notice.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>School Notices</Text>
          <Text style={styles.sub}>Circulars & announcements</Text>
        </View>
        {canPost ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={THEME.white} />
            <Text style={styles.addBtnText}>Publish</Text>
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
          {notices.length === 0 ? (
            <Text style={styles.empty}>No notices published yet.</Text>
          ) : (
            notices.map((n) => (
              <View key={n.id} style={styles.card}>
                <View style={styles.tagRow}>
                  <Text
                    style={[
                      styles.priorityBadge,
                      n.priority === 'urgent'
                        ? { backgroundColor: THEME.roseBg, color: THEME.rose }
                        : n.priority === 'important'
                          ? { backgroundColor: THEME.amberBg, color: THEME.amber }
                          : { backgroundColor: THEME.indigoLight, color: THEME.indigo },
                    ]}
                  >
                    {n.priority.toUpperCase()}
                  </Text>
                  <Text style={styles.audience}>For: {n.audience}</Text>
                </View>
                <Text style={styles.cardTitle}>{n.title}</Text>
                {n.body ? <Text style={styles.body}>{n.body}</Text> : null}
                <Text style={styles.meta}>Published by {n.createdByName}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Publish School Notice</Text>
            <TextInput
              style={styles.input}
              placeholder="Notice Title"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
              multiline
              placeholder="Circular details..."
              value={body}
              onChangeText={setBody}
            />
            <Text style={styles.label}>Audience</Text>
            <View style={styles.chipRow}>
              {(['all', 'students', 'parents', 'teachers'] as const).map((a) => (
                <Pressable
                  key={a}
                  style={[styles.chip, audience === a && styles.chipActive]}
                  onPress={() => setAudience(a)}
                >
                  <Text style={[styles.chipText, audience === a && { color: THEME.white }]}>
                    {a}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Priority</Text>
            <View style={styles.chipRow}>
              {(['normal', 'important', 'urgent'] as const).map((pr) => (
                <Pressable
                  key={pr}
                  style={[styles.chip, priority === pr && styles.chipActive]}
                  onPress={() => setPriority(pr)}
                >
                  <Text style={[styles.chipText, priority === pr && { color: THEME.white }]}>
                    {pr}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handlePublish} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Publishing...' : 'Publish'}</Text>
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
  tagRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  priorityBadge: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  audience: { fontSize: 11, color: THEME.textMuted, fontWeight: '600' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  body: { fontSize: 13, color: THEME.textMuted, marginTop: 5, lineHeight: 19 },
  meta: { fontSize: 11, color: THEME.indigo, marginTop: 8, fontWeight: '600' },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: THEME.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.navy, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: THEME.navy, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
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
