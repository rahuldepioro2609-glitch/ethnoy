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
import { ROLE_META, THEME } from '../theme';
import type { AuthSession, SchoolAccount, SchoolAppRole } from '../types';

export function AccountsScreen({ session }: { session: AuthSession }) {
  const isAdmin = session.account.role === 'school_admin';
  const [accounts, setAccounts] = useState<SchoolAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [role, setRole] = useState<SchoolAppRole>('student');
  const [fullName, setFullName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [classOrBatch, setClassOrBatch] = useState('');
  const [rollOrEmpCode, setRollOrEmpCode] = useState('');
  const [linkedStudentId, setLinkedStudentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.directory();
      setAccounts(res.accounts ?? []);
    } catch (err) {
      Alert.alert('Directory Error', err instanceof Error ? err.message : 'Unable to load directory.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const students = accounts.filter((a) => a.role === 'student');

  async function handleCreate() {
    if (!fullName.trim() || !loginId.trim() || password.length < 6) {
      Alert.alert('Invalid fields', 'Full Name, Login ID, and Password (min 6 chars) are required.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createAccount({
        role,
        fullName: fullName.trim(),
        loginId: loginId.trim(),
        password,
        classOrBatch: classOrBatch.trim(),
        rollOrEmpCode: rollOrEmpCode.trim(),
        linkedStudentAccountId: role === 'parent' ? linkedStudentId : null,
      });
      setFullName('');
      setLoginId('');
      setPassword('');
      setClassOrBatch('');
      setRollOrEmpCode('');
      setLinkedStudentId(null);
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>School Accounts</Text>
          <Text style={styles.sub}>Students, Parents & Teachers</Text>
        </View>
        {isAdmin ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="person-add-outline" size={16} color={THEME.white} />
            <Text style={styles.addBtnText}>Add</Text>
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
          {accounts.length === 0 ? (
            <Text style={styles.empty}>
              No app accounts yet. Tap Add to create Student, Parent, or Teacher logins.
            </Text>
          ) : (
            accounts.map((acc) => {
              const meta = ROLE_META[acc.role];
              return (
                <View key={acc.id} style={styles.card}>
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{acc.fullName}</Text>
                      <Text style={styles.meta}>
                        Login ID: {acc.loginId}
                        {acc.classOrBatch ? ` · ${acc.classOrBatch}` : ''}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Create Mobile Login Account</Text>
              <View style={styles.chipRow}>
                {(['student', 'parent', 'teacher', 'school_admin'] as const).map((r) => (
                  <Pressable
                    key={r}
                    style={[styles.chip, role === r && styles.chipActive]}
                    onPress={() => setRole(r)}
                  >
                    <Text style={[styles.chipText, role === r && { color: THEME.white }]}>
                      {ROLE_META[r].label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={fullName}
                onChangeText={setFullName}
              />
              <TextInput
                style={styles.input}
                placeholder="Login ID (Mobile / Roll No / Email)"
                autoCapitalize="none"
                value={loginId}
                onChangeText={setLoginId}
              />
              <TextInput
                style={styles.input}
                placeholder="Password (min 6 chars)"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <TextInput
                style={styles.input}
                placeholder={role === 'teacher' ? 'Department / Subject' : 'Class / Batch (e.g. Class 10-A)'}
                value={classOrBatch}
                onChangeText={setClassOrBatch}
              />
              <TextInput
                style={styles.input}
                placeholder={role === 'teacher' ? 'Employee Code' : 'Roll Number (optional)'}
                value={rollOrEmpCode}
                onChangeText={setRollOrEmpCode}
              />

              {role === 'parent' ? (
                <>
                  <Text style={styles.label}>Link to Child (Student Account)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {students.map((st) => (
                        <Pressable
                          key={st.id}
                          style={[styles.chip, linkedStudentId === st.id && styles.chipActive]}
                          onPress={() => setLinkedStudentId(st.id)}
                        >
                          <Text
                            style={[styles.chipText, linkedStudentId === st.id && { color: THEME.white }]}
                          >
                            {st.fullName}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </>
              ) : null}

              <View style={styles.modalActions}>
                <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={styles.saveBtn} onPress={handleCreate} disabled={saving}>
                  <Text style={styles.saveText}>{saving ? 'Creating...' : 'Create'}</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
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
    gap: 5,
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
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: THEME.text },
  meta: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    padding: 18,
  },
  modalCard: { backgroundColor: THEME.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.navy, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: THEME.navy, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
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
