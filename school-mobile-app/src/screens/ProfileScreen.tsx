import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ROLE_META, THEME } from '../theme';
import type { AuthSession } from '../types';

interface Props {
  session: AuthSession;
  onNavigateTab: (tab: string) => void;
  onLogout: () => void;
}

export function ProfileScreen({ session, onNavigateTab, onLogout }: Props) {
  const roleInfo = ROLE_META[session.account.role];
  const initials = session.account.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Profile & School ID</Text>
        <Text style={styles.topSub}>{session.institute.instituteName}</Text>
      </View>

      {/* Digital School ID Card */}
      <View style={styles.idCard}>
        <View style={styles.idCardHeader}>
          <View>
            <Text style={styles.idSchoolName}>{session.institute.instituteName}</Text>
            <Text style={styles.idSchoolCode}>
              School Code: {session.institute.instituteCode} · ELTNOY Verified
            </Text>
          </View>
          <View style={styles.rolePill}>
            <Text style={styles.rolePillText}>{roleInfo.label.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.idBody}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || 'ES'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.personName}>{session.account.fullName}</Text>
            <Text style={styles.personMeta}>Login ID: {session.account.loginId}</Text>
            {session.account.classOrBatch ? (
              <Text style={styles.personMeta}>Class / Batch: {session.account.classOrBatch}</Text>
            ) : null}
            {session.account.rollOrEmpCode ? (
              <Text style={styles.personMeta}>ID / Roll No: {session.account.rollOrEmpCode}</Text>
            ) : null}
          </View>
        </View>
      </View>

      {session.linkedStudent ? (
        <View style={styles.childCard}>
          <Ionicons name="happy-outline" size={22} color={THEME.emerald} />
          <View style={{ flex: 1 }}>
            <Text style={styles.childLabel}>LINKED STUDENT</Text>
            <Text style={styles.childName}>{session.linkedStudent.fullName}</Text>
            <Text style={styles.childMeta}>
              {session.linkedStudent.classOrBatch || 'Student'} · Roll{' '}
              {session.linkedStudent.rollOrEmpCode || '—'}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.menuCard}>
        <Text style={styles.menuHeading}>Quick Access</Text>
        {(
          [
            { key: 'attendance', label: 'Attendance Record', icon: 'checkmark-done-outline' as const },
            { key: 'fees', label: 'Fees & Receipts', icon: 'wallet-outline' as const },
            { key: 'reports', label: 'Exam Report Cards', icon: 'ribbon-outline' as const },
            { key: 'homework', label: 'Homework & Assignments', icon: 'book-outline' as const },
            { key: 'notices', label: 'School Notices', icon: 'megaphone-outline' as const },
            ...(session.account.role === 'school_admin'
              ? [{ key: 'accounts', label: 'Manage School Accounts', icon: 'people-outline' as const }]
              : []),
          ]
        ).map((item) => (
          <Pressable
            key={item.key}
            style={styles.menuRow}
            onPress={() => onNavigateTab(item.key)}
          >
            <Ionicons name={item.icon} size={20} color={THEME.indigo} />
            <Text style={styles.menuLabel}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={THEME.textMuted} />
          </Pressable>
        ))}
      </View>

      <Pressable style={styles.logoutBtn} onPress={onLogout}>
        <Ionicons name="log-out-outline" size={18} color={THEME.rose} />
        <Text style={styles.logoutText}>Sign Out of ELTNOY School</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  topBar: {
    backgroundColor: THEME.navy,
    paddingTop: 52,
    paddingBottom: 24,
    paddingHorizontal: 18,
  },
  topTitle: { color: THEME.white, fontSize: 20, fontWeight: '800' },
  topSub: { color: '#C7D2FE', fontSize: 12, marginTop: 2 },
  idCard: {
    marginHorizontal: 16,
    marginTop: -12,
    backgroundColor: THEME.navyLight,
    borderRadius: 20,
    padding: 18,
    elevation: 4,
  },
  idCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingBottom: 12,
    marginBottom: 14,
  },
  idSchoolName: { color: THEME.white, fontSize: 15, fontWeight: '800' },
  idSchoolCode: { color: '#C7D2FE', fontSize: 11, marginTop: 2 },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rolePillText: { color: THEME.white, fontSize: 10, fontWeight: '800' },
  idBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: THEME.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: THEME.navy, fontSize: 22, fontWeight: '900' },
  personName: { color: THEME.white, fontSize: 18, fontWeight: '800' },
  personMeta: { color: '#E0E7FF', fontSize: 12, marginTop: 2 },
  childCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: THEME.emeraldBg,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  childLabel: { fontSize: 10, fontWeight: '800', color: THEME.emerald },
  childName: { fontSize: 15, fontWeight: '800', color: THEME.text, marginTop: 2 },
  childMeta: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  menuCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: THEME.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  menuHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: THEME.textMuted,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderColor: THEME.border,
  },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: THEME.text },
  logoutBtn: {
    marginHorizontal: 16,
    marginTop: 18,
    backgroundColor: THEME.roseBg,
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: THEME.rose, fontWeight: '800', fontSize: 14 },
});
