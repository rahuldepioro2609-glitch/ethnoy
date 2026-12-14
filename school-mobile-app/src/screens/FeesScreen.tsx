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
import type { AuthSession, FeeItem, SchoolAccount } from '../types';

export function FeesScreen({ session }: { session: AuthSession }) {
  const isAdmin = session.account.role === 'school_admin';
  const [fees, setFees] = useState<FeeItem[]>([]);
  const [summary, setSummary] = useState({ totalPaidInr: 0, totalPendingInr: 0 });
  const [students, setStudents] = useState<SchoolAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [feeTitle, setFeeTitle] = useState('');
  const [termLabel, setTermLabel] = useState('Tuition Fee');
  const [amountInr, setAmountInr] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [feeRes, dirRes] = await Promise.all([
        schoolApi.fees(),
        isAdmin ? schoolApi.directory() : Promise.resolve({ accounts: [] as SchoolAccount[] }),
      ]);
      setFees(feeRes.fees ?? []);
      if (feeRes.summary) setSummary(feeRes.summary);
      if (isAdmin) {
        const studentList = (dirRes.accounts ?? []).filter((a) => a.role === 'student');
        setStudents(studentList);
        if (!selectedStudentId && studentList[0]) setSelectedStudentId(studentList[0].id);
      }
    } catch (err) {
      Alert.alert('Fees Error', err instanceof Error ? err.message : 'Unable to load fees.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin, selectedStudentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateFee() {
    const amount = Number(amountInr);
    if (!selectedStudentId) {
      Alert.alert('Select student', 'Please create a student account first.');
      return;
    }
    if (!feeTitle.trim() || !Number.isFinite(amount) || amount < 0) {
      Alert.alert('Invalid details', 'Enter a valid fee title and amount in INR.');
      return;
    }
    setSaving(true);
    try {
      await schoolApi.createFee({
        studentAccountId: selectedStudentId,
        feeTitle: feeTitle.trim(),
        termLabel: termLabel.trim() || 'Tuition Fee',
        amountInr: Math.round(amount),
        dueDate: dueDate.trim(),
        status: 'pending',
      });
      setFeeTitle('');
      setAmountInr('');
      setDueDate('');
      setModalOpen(false);
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create fee record.');
    } finally {
      setSaving(false);
    }
  }

  async function markPaid(fee: FeeItem) {
    try {
      await schoolApi.updateFeeStatus(fee.id, { status: 'paid', paymentMode: 'UPI / Cash' });
      void load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not mark fee as paid.');
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>Fees & Receipts</Text>
          <Text style={styles.sub}>
            {session.account.role === 'parent' && session.linkedStudent
              ? `Child: ${session.linkedStudent.fullName}`
              : 'Invoices & payment status'}
          </Text>
        </View>
        {isAdmin ? (
          <Pressable style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={THEME.white} />
            <Text style={styles.addBtnText}>Add Fee</Text>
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
          <View style={styles.summaryRow}>
            <View style={styles.sumBox}>
              <Text style={styles.sumLbl}>Total Paid</Text>
              <Text style={[styles.sumVal, { color: THEME.emerald }]}>
                ₹{summary.totalPaidInr.toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.sumBox}>
              <Text style={styles.sumLbl}>Pending / Due</Text>
              <Text style={[styles.sumVal, { color: THEME.rose }]}>
                ₹{summary.totalPendingInr.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          {fees.length === 0 ? (
            <Text style={styles.empty}>No fee records yet.</Text>
          ) : (
            fees.map((fee) => (
              <View key={fee.id} style={styles.card}>
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{fee.feeTitle}</Text>
                    <Text style={styles.cardSub}>
                      {fee.studentName} · {fee.termLabel}
                    </Text>
                  </View>
                  <Text style={styles.amount}>₹{fee.amountInr.toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.footerRow}>
                  <View
                    style={[
                      styles.badge,
                      fee.status === 'paid'
                        ? { backgroundColor: THEME.emeraldBg }
                        : { backgroundColor: THEME.roseBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        fee.status === 'paid' ? { color: THEME.emerald } : { color: THEME.rose },
                      ]}
                    >
                      {fee.status.toUpperCase()}
                    </Text>
                  </View>
                  {fee.receiptRef ? (
                    <Text style={styles.receipt}>Receipt: {fee.receiptRef}</Text>
                  ) : fee.dueDate ? (
                    <Text style={styles.due}>Due: {fee.dueDate}</Text>
                  ) : null}
                </View>

                {isAdmin && fee.status !== 'paid' ? (
                  <Pressable style={styles.markPaidBtn} onPress={() => markPaid(fee)}>
                    <Text style={styles.markPaidText}>Mark Paid & Generate Receipt</Text>
                  </Pressable>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Student Fee Invoice</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {students.map((st) => (
                  <Pressable
                    key={st.id}
                    style={[
                      styles.studentChip,
                      selectedStudentId === st.id && styles.studentChipActive,
                    ]}
                    onPress={() => setSelectedStudentId(st.id)}
                  >
                    <Text
                      style={[
                        styles.studentChipText,
                        selectedStudentId === st.id && { color: THEME.white },
                      ]}
                    >
                      {st.fullName}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <TextInput
              style={styles.input}
              placeholder="Fee Title (e.g. Q3 Tuition Fee)"
              value={feeTitle}
              onChangeText={setFeeTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Term Label (e.g. Oct-Dec 2026)"
              value={termLabel}
              onChangeText={setTermLabel}
            />
            <TextInput
              style={styles.input}
              placeholder="Amount in INR (e.g. 4500)"
              keyboardType="numeric"
              value={amountInr}
              onChangeText={setAmountInr}
            />
            <TextInput
              style={styles.input}
              placeholder="Due Date (e.g. 2026-12-31)"
              value={dueDate}
              onChangeText={setDueDate}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handleCreateFee} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Saving...' : 'Create'}</Text>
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
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  sumBox: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  sumLbl: { fontSize: 12, color: THEME.textMuted, fontWeight: '600' },
  sumVal: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  cardSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  amount: { fontSize: 17, fontWeight: '800', color: THEME.navy },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  receipt: { fontSize: 12, color: THEME.emerald, fontWeight: '700' },
  due: { fontSize: 12, color: THEME.textMuted },
  markPaidBtn: {
    marginTop: 10,
    backgroundColor: THEME.emerald,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  markPaidText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  empty: { textAlign: 'center', color: THEME.textMuted, marginTop: 40, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: THEME.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.navy, marginBottom: 12 },
  studentChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.bg,
  },
  studentChipActive: { backgroundColor: THEME.navy, borderColor: THEME.navy },
  studentChipText: { fontSize: 12, fontWeight: '700', color: THEME.text },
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
