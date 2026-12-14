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
import type {
  AcademicYearItem,
  AuthSession,
  ClassSectionItem,
  ParentLinkItem,
  SchoolAccount,
  SchoolAppRole,
  SubjectItem,
} from '../types';

interface Props {
  session: AuthSession;
}

type AdminTab = 'accounts' | 'links' | 'academics' | 'years';

export function AccountsScreen({ session }: Props) {
  const isAdmin = session.account.role === 'school_admin';

  const [tab, setTab] = useState<AdminTab>('accounts');
  const [accounts, setAccounts] = useState<SchoolAccount[]>([]);
  const [links, setLinks] = useState<ParentLinkItem[]>([]);
  const [classes, setClasses] = useState<ClassSectionItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [years, setYears] = useState<AcademicYearItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Account modal
  const [acctModal, setAcctModal] = useState(false);
  const [newRole, setNewRole] = useState<SchoolAppRole>('student');
  const [fullName, setFullName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [classOrBatch, setClassOrBatch] = useState('');
  const [rollOrEmpCode, setRollOrEmpCode] = useState('');

  // Create Class/Subject/Year modal
  const [structModal, setStructModal] = useState<'class' | 'subject' | 'year' | null>(null);
  const [gradeName, setGradeName] = useState('');
  const [sectionName, setSectionName] = useState('A');
  const [roomLabel, setRoomLabel] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [yearLabel, setYearLabel] = useState('2026-27');
  const [startDate, setStartDate] = useState('2026-04-01');
  const [endDate, setEndDate] = useState('2027-03-31');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [dirRes, linksRes, clsRes, subjRes, yrRes] = await Promise.all([
        schoolApi.directory().catch(() => ({ accounts: [] })),
        schoolApi.parentLinks().catch(() => ({ links: [] })),
        schoolApi.classes().catch(() => ({ classes: [] })),
        schoolApi.subjects().catch(() => ({ subjects: [] })),
        schoolApi.academicYears().catch(() => ({ academicYears: [] })),
      ]);
      setAccounts(dirRes.accounts || []);
      setLinks(linksRes.links || []);
      setClasses(clsRes.classes || []);
      setSubjects(subjRes.subjects || []);
      setYears(yrRes.academicYears || []);
      if (clsRes.classes?.[0] && !selectedClassId) {
        setSelectedClassId(clsRes.classes[0].id);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedClassId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function handleCreateAccount() {
    if (!fullName.trim() || !loginId.trim() || password.length < 6) {
      Alert.alert('Invalid input', 'Full name, Login ID, and password (6+ chars) are required.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createAccount({
        role: newRole,
        fullName: fullName.trim(),
        loginId: loginId.trim(),
        password,
        classOrBatch: classOrBatch.trim(),
        rollOrEmpCode: rollOrEmpCode.trim(),
      });
      setAcctModal(false);
      setFullName('');
      setLoginId('');
      setPassword('');
      setClassOrBatch('');
      setRollOrEmpCode('');
      await load();
    } catch (err) {
      Alert.alert('Create failed', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSaving(false);
    }
  }

  async function handleLinkAction(linkId: string, status: 'approved' | 'revoked') {
    try {
      await schoolApi.updateParentLinkStatus(linkId, status);
      await load();
    } catch (err) {
      Alert.alert('Action failed', err instanceof Error ? err.message : 'Please try again');
    }
  }

  async function handleCreateStructure() {
    setSaving(true);
    try {
      if (structModal === 'class') {
        if (!gradeName.trim()) throw new Error('Grade name is required');
        await schoolApi.createClass({
          gradeName: gradeName.trim(),
          sectionName: sectionName.trim() || 'A',
          roomLabel: roomLabel.trim(),
        });
      } else if (structModal === 'subject') {
        if (!selectedClassId || !subjectName.trim()) {
          throw new Error('Select a class section and enter a subject name');
        }
        await schoolApi.createSubject({
          classSectionId: selectedClassId,
          name: subjectName.trim(),
        });
      } else if (structModal === 'year') {
        if (!yearLabel.trim()) throw new Error('Academic year label is required');
        await schoolApi.createAcademicYear({
          label: yearLabel.trim(),
          startDate,
          endDate,
          isCurrent: true,
        });
      }
      setStructModal(null);
      setGradeName('');
      setRoomLabel('');
      setSubjectName('');
      await load();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Please try again');
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return (
      <View style={styles.center}>
        <Ionicons name="lock-closed-outline" size={38} color={THEME.textMuted} />
        <Text style={styles.emptyTitle}>School Admin Access Only</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="shield-checkmark" size={16} color={THEME.white} />
          </View>
          <Text style={styles.brandText}>School Admin Hub</Text>
          <Pressable
            style={styles.addBtn}
            onPress={() => {
              if (tab === 'accounts') setAcctModal(true);
              else if (tab === 'academics') setStructModal('class');
              else if (tab === 'years') setStructModal('year');
            }}
          >
            <Ionicons name="add" size={16} color={THEME.white} />
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{session.institute.instituteName}</Text>

        <View style={styles.segmentBar}>
          {(
            [
              ['accounts', 'Accounts'],
              ['links', 'Parent Links'],
              ['academics', 'Classes'],
              ['years', 'Years'],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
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
          {tab === 'accounts' ? (
            accounts.map((acc) => (
              <View key={acc.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{acc.fullName}</Text>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{ROLE_META[acc.role].label}</Text>
                  </View>
                </View>
                <Text style={styles.cardSub}>
                  ID: {acc.loginId} {acc.classOrBatch ? `· ${acc.classOrBatch}` : ''}
                </Text>
              </View>
            ))
          ) : tab === 'links' ? (
            links.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No parent-child links yet</Text>
                <Text style={styles.emptySub}>
                  Approve or revoke parent-child access requests here to protect student records.
                </Text>
              </View>
            ) : (
              links.map((link) => (
                <View key={link.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle}>
                      {link.parentName} → {link.studentName}
                    </Text>
                    <View
                      style={[
                        styles.rolePill,
                        link.status === 'approved' && { backgroundColor: THEME.emeraldBg },
                        link.status === 'revoked' && { backgroundColor: THEME.roseBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rolePillText,
                          link.status === 'approved' && { color: THEME.emerald },
                          link.status === 'revoked' && { color: THEME.rose },
                        ]}
                      >
                        {link.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub}>
                    {link.relationship} · {link.classOrBatch || 'Student'}
                  </Text>
                  <View style={styles.actionRow}>
                    {link.status !== 'approved' ? (
                      <Pressable
                        style={[styles.smallBtn, { backgroundColor: THEME.emerald }]}
                        onPress={() => handleLinkAction(link.id, 'approved')}
                      >
                        <Text style={styles.smallBtnText}>Approve</Text>
                      </Pressable>
                    ) : null}
                    {link.status !== 'revoked' ? (
                      <Pressable
                        style={[styles.smallBtn, { backgroundColor: THEME.rose }]}
                        onPress={() => handleLinkAction(link.id, 'revoked')}
                      >
                        <Text style={styles.smallBtnText}>Revoke</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            )
          ) : tab === 'academics' ? (
            <>
              <View style={styles.actionRow}>
                <Pressable style={styles.secondaryBtn} onPress={() => setStructModal('class')}>
                  <Text style={styles.secondaryBtnText}>+ Class Section</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => setStructModal('subject')}>
                  <Text style={styles.secondaryBtnText}>+ Subject</Text>
                </Pressable>
              </View>
              <Text style={styles.sectionLabel}>Class Sections ({classes.length})</Text>
              {classes.map((c) => (
                <View key={c.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{c.displayName}</Text>
                  <Text style={styles.cardSub}>
                    {c.roomLabel ? `Room: ${c.roomLabel}` : 'Room not assigned'}
                    {c.classTeacherName ? ` · Class Teacher: ${c.classTeacherName}` : ''}
                  </Text>
                </View>
              ))}
              <Text style={styles.sectionLabel}>Subjects ({subjects.length})</Text>
              {subjects.map((s) => (
                <View key={s.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{s.name}</Text>
                  <Text style={styles.cardSub}>
                    {s.classLabel} {s.teacherName ? `· ${s.teacherName}` : ''}
                  </Text>
                </View>
              ))}
            </>
          ) : (
            years.map((y) => (
              <View key={y.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{y.label}</Text>
                  {y.isCurrent ? (
                    <View style={styles.rolePill}>
                      <Text style={styles.rolePillText}>Current</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.cardSub}>
                  {y.startDate} → {y.endDate}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Create Account Modal */}
      <Modal visible={acctModal} animationType="slide" transparent onRequestClose={() => setAcctModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create School Account</Text>
              <Pressable onPress={() => setAcctModal(false)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            <View style={styles.segmentBar}>
              {(['student', 'parent', 'teacher', 'school_admin'] as const).map((r) => (
                <Pressable
                  key={r}
                  style={[styles.segmentBtn, newRole === r && styles.segmentBtnActive]}
                  onPress={() => setNewRole(r)}
                >
                  <Text style={[styles.segmentText, newRole === r && styles.segmentTextActive]} numberOfLines={1}>
                    {r === 'school_admin' ? 'Admin' : ROLE_META[r].label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput style={styles.input} placeholder="Full Name *" value={fullName} onChangeText={setFullName} />
            <TextInput style={styles.input} placeholder="Login ID / Mobile *" value={loginId} onChangeText={setLoginId} autoCapitalize="none" />
            <TextInput style={styles.input} placeholder="Password (6+ chars) *" value={password} onChangeText={setPassword} secureTextEntry />
            <TextInput style={styles.input} placeholder="Class / Section (e.g. Class 8-A)" value={classOrBatch} onChangeText={setClassOrBatch} />
            <TextInput style={styles.input} placeholder="Roll No / Employee Code" value={rollOrEmpCode} onChangeText={setRollOrEmpCode} />
            <Pressable style={styles.saveBtn} disabled={saving} onPress={handleCreateAccount}>
              <Text style={styles.saveBtnText}>{saving ? 'Creating...' : 'Create Account'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Academic Structure Modal */}
      <Modal visible={Boolean(structModal)} animationType="slide" transparent onRequestClose={() => setStructModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {structModal === 'class'
                  ? 'Add Class Section'
                  : structModal === 'subject'
                    ? 'Add Subject'
                    : 'Add Academic Year'}
              </Text>
              <Pressable onPress={() => setStructModal(null)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>
            {structModal === 'class' ? (
              <>
                <TextInput style={styles.input} placeholder="Grade (e.g. Class 8) *" value={gradeName} onChangeText={setGradeName} />
                <TextInput style={styles.input} placeholder="Section (e.g. A)" value={sectionName} onChangeText={setSectionName} />
                <TextInput style={styles.input} placeholder="Room Label (e.g. Room 204)" value={roomLabel} onChangeText={setRoomLabel} />
              </>
            ) : structModal === 'subject' ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {classes.map((c) => (
                    <Pressable
                      key={c.id}
                      style={[
                        styles.classChip,
                        selectedClassId === c.id && { backgroundColor: THEME.primary, borderColor: THEME.primary },
                      ]}
                      onPress={() => setSelectedClassId(c.id)}
                    >
                      <Text style={[styles.classChipText, selectedClassId === c.id && { color: THEME.white }]}>
                        {c.displayName}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput style={styles.input} placeholder="Subject Name (e.g. Mathematics) *" value={subjectName} onChangeText={setSubjectName} />
              </>
            ) : (
              <>
                <TextInput style={styles.input} placeholder="Label (e.g. 2026-27) *" value={yearLabel} onChangeText={setYearLabel} />
                <TextInput style={styles.input} placeholder="Start Date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} />
                <TextInput style={styles.input} placeholder="End Date (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} />
              </>
            )}
            <Pressable style={styles.saveBtn} disabled={saving} onPress={handleCreateStructure}>
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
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
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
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
  addBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  title: { fontSize: 21, fontWeight: '900', color: THEME.text },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.border,
    marginTop: 12,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: THEME.primary },
  segmentText: { fontSize: 11, fontWeight: '700', color: THEME.textMuted },
  segmentTextActive: { color: THEME.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  body: { padding: 16, gap: 10, paddingBottom: 28 },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: THEME.textMuted, marginTop: 6 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 4,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: THEME.text, flex: 1 },
  cardSub: { fontSize: 12, color: THEME.textMuted },
  rolePill: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rolePillText: { fontSize: 11, fontWeight: '800', color: THEME.primary },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  smallBtnText: { color: THEME.white, fontSize: 12, fontWeight: '800' },
  secondaryBtn: {
    flex: 1,
    backgroundColor: THEME.primarySoft,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: { color: THEME.primary, fontSize: 13, fontWeight: '800' },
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
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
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
  classChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.bg,
  },
  classChipText: { fontSize: 12, fontWeight: '700', color: THEME.text },
  saveBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: THEME.white, fontSize: 14, fontWeight: '800' },
});
