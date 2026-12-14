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
import type { AuthSession, HomeworkItem } from '../types';

export function HomeworkScreen({ session }: { session: AuthSession }) {
  const canPost = session.account.role === 'teacher' || session.account.role === 'school_admin';
  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [batchName, setBatchName] = useState('All Classes');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.homework();
      setItems(res.homework ?? []);
    } catch (err) {
      Alert.alert('Homework Error', err instanceof Error ? err.message : 'Unable to load homework.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePost() {
    if (!title.trim()) {
      Alert.alert('Missing title', 'Please enter homework title.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createHomework({
        batchName: batchName.trim() || 'All Classes',
        subject: subject.trim() || 'General',
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate.trim(),
      });
      setTitle('');
      setSubject('');
      setDescription('');
      setDueDate('');
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to post homework.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>Homework & Notes</Text>
          <Text style={styles.sub}>Daily classwork & assignments</Text>
        </View>
        {canPost ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={THEME.white} />
            <Text style={styles.addBtnText}>Post</Text>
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
            <Text style={styles.empty}>No homework posted yet.</Text>
          ) : (
            items.map((hw) => (
              <View key={hw.id} style={styles.card}>
                <View style={styles.tagRow}>
                  <Text style={styles.tag}>{hw.subject}</Text>
                  <Text style={styles.batch}>{hw.batchName}</Text>
                </View>
                <Text style={styles.cardTitle}>{hw.title}</Text>
                {hw.description ? <Text style={styles.desc}>{hw.description}</Text> : null}
                <Text style={styles.meta}>
                  By {hw.createdByName}
                  {hw.dueDate ? ` · Due: ${hw.dueDate}` : ''}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Post Homework</Text>
            <TextInput
              style={styles.input}
              placeholder="Class / Batch (e.g. Class 10-A)"
              value={batchName}
              onChangeText={setBatchName}
            />
            <TextInput
              style={styles.input}
              placeholder="Subject (e.g. Science)"
              value={subject}
              onChangeText={setSubject}
            />
            <TextInput
              style={styles.input}
              placeholder="Homework Title"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={[styles.input, { height: 84, textAlignVertical: 'top' }]}
              multiline
              placeholder="Instructions / Chapter questions..."
              value={description}
              onChangeText={setDescription}
            />
            <TextInput
              style={styles.input}
              placeholder="Due Date (e.g. 2026-12-20)"
              value={dueDate}
              onChangeText={setDueDate}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handlePost} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Posting...' : 'Publish'}</Text>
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
  tag: {
    backgroundColor: THEME.indigoLight,
    color: THEME.indigo,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  batch: { fontSize: 11, color: THEME.textMuted, fontWeight: '600' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  desc: { fontSize: 13, color: THEME.textMuted, marginTop: 5, lineHeight: 19 },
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
