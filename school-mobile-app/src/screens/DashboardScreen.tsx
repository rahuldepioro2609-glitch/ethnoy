import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { ROLE_META, THEME } from '../theme';
import type { AuthSession, DashboardResponse } from '../types';

interface DashboardScreenProps {
  session: AuthSession;
  onNavigateTab: (tab: string) => void;
  onLogout: () => void;
}

export function DashboardScreen({ session, onNavigateTab, onLogout }: DashboardScreenProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await schoolApi.dashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const role = session.account.role;
  const roleMeta = ROLE_META[role];

  const kpis = data?.kpis;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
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
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.schoolName} numberOfLines={1}>
              {session.institute.instituteName}
            </Text>
            <Text style={styles.greeting}>Hello, {session.account.fullName}</Text>
          </View>
          <Pressable style={styles.logoutBtn} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={20} color={THEME.white} />
          </Pressable>
        </View>

        <View style={styles.badgeRow}>
          <View style={[styles.roleBadge, { backgroundColor: roleMeta.bg }]}>
            <Ionicons name={roleMeta.icon} size={14} color={roleMeta.color} />
            <Text style={[styles.roleBadgeText, { color: roleMeta.color }]}>
              {roleMeta.label}
            </Text>
          </View>
          {session.account.classOrBatch ? (
            <View style={styles.metaBadge}>
              <Text style={styles.metaBadgeText}>{session.account.classOrBatch}</Text>
            </View>
          ) : null}
          <View style={styles.metaBadge}>
            <Text style={styles.metaBadgeText}>Code: {session.institute.instituteCode}</Text>
          </View>
        </View>

        {role === 'parent' && session.linkedStudent ? (
          <View style={styles.childCard}>
            <Ionicons name="person-circle-outline" size={28} color="#A7F3D0" />
            <View style={{ flex: 1 }}>
              <Text style={styles.childLabel}>Linked Child</Text>
              <Text style={styles.childName}>
                {session.linkedStudent.fullName}
                {session.linkedStudent.classOrBatch ? ` · ${session.linkedStudent.classOrBatch}` : ''}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.indigo} />
        </View>
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : kpis ? (
        <>
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {role === 'student' || role === 'parent' ? 'Attendance' : 'Today Attendance'}
              </Text>
              <Text style={[styles.kpiValue, { color: THEME.emerald }]}>
                {kpis.attendancePercent}%
              </Text>
              <Text style={styles.kpiSub}>
                {kpis.presentCount} P · {kpis.absentCount} A
              </Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {role === 'student' || role === 'parent' ? 'Pending Fees' : 'Pending Fees'}
              </Text>
              <Text style={[styles.kpiValue, { color: kpis.feePendingInr > 0 ? THEME.rose : THEME.emerald }]}>
                ₹{kpis.feePendingInr.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                Paid: ₹{kpis.feePaidInr.toLocaleString('en-IN')}
              </Text>
            </View>

            {role === 'school_admin' || role === 'teacher' ? (
              <>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Students</Text>
                  <Text style={[styles.kpiValue, { color: THEME.blue }]}>
                    {kpis.studentsCount}
                  </Text>
                  <Text style={styles.kpiSub}>{kpis.parentsCount} Parents linked</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>LMS Library</Text>
                  <Text style={[styles.kpiValue, { color: THEME.indigo }]}>
                    {kpis.liveClassesCount + kpis.recordedVideosCount}
                  </Text>
                  <Text style={styles.kpiSub}>
                    {kpis.pdfMaterialsCount} PDFs · {kpis.publishedTestsCount} Tests
                  </Text>
                </View>
              </>
            ) : (
              <>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Live Classes</Text>
                  <Text style={[styles.kpiValue, { color: THEME.indigo }]}>
                    {kpis.liveClassesCount}
                  </Text>
                  <Text style={styles.kpiSub}>{kpis.recordedVideosCount} Recorded</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Study & Tests</Text>
                  <Text style={[styles.kpiValue, { color: THEME.blue }]}>
                    {kpis.pdfMaterialsCount}
                  </Text>
                  <Text style={styles.kpiSub}>{kpis.publishedTestsCount} Tests published</Text>
                </View>
              </>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <View style={styles.quickRow}>
              <Pressable style={styles.quickBtn} onPress={() => onNavigateTab('attendance')}>
                <Ionicons name="checkmark-done-outline" size={20} color={THEME.emerald} />
                <Text style={styles.quickText}>
                  {role === 'teacher' || role === 'school_admin' ? 'Mark Attendance' : 'Attendance'}
                </Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => onNavigateTab('homework')}>
                <Ionicons name="book-outline" size={20} color={THEME.indigo} />
                <Text style={styles.quickText}>Homework</Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => onNavigateTab('fees')}>
                <Ionicons name="wallet-outline" size={20} color={THEME.blue} />
                <Text style={styles.quickText}>Fees</Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => onNavigateTab('reports')}>
                <Ionicons name="ribbon-outline" size={20} color={THEME.amber} />
                <Text style={styles.quickText}>Report Card</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Upcoming Live Classes</Text>
              <Pressable onPress={() => onNavigateTab('lms')}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>
            {data.upcomingLiveClasses.length === 0 ? (
              <Text style={styles.emptyText}>No live classes scheduled yet.</Text>
            ) : (
              data.upcomingLiveClasses.map((cls) => (
                <View key={cls.id} style={styles.listCard}>
                  <View style={styles.liveDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{cls.title}</Text>
                    <Text style={styles.itemSub}>
                      {cls.subject} · {cls.batchName} · {cls.scheduleLabel || 'Scheduled'}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Recent Notices</Text>
              <Pressable onPress={() => onNavigateTab('notices')}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>
            {data.recentNotices.length === 0 ? (
              <Text style={styles.emptyText}>No notices published yet.</Text>
            ) : (
              data.recentNotices.map((n) => (
                <View key={n.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{n.title}</Text>
                    {n.body ? (
                      <Text style={styles.itemSub} numberOfLines={2}>
                        {n.body}
                      </Text>
                    ) : null}
                    <Text style={styles.itemMeta}>By {n.createdByName}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  content: { paddingBottom: 28 },
  header: {
    backgroundColor: THEME.navy,
    paddingTop: 52,
    paddingBottom: 22,
    paddingHorizontal: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  schoolName: { color: '#C7D2FE', fontSize: 12, fontWeight: '600' },
  greeting: { color: THEME.white, fontSize: 21, fontWeight: '800', marginTop: 2 },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  roleBadgeText: { fontSize: 12, fontWeight: '700' },
  metaBadge: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaBadgeText: { color: '#E0E7FF', fontSize: 12, fontWeight: '600' },
  childCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderRadius: 14,
    padding: 12,
  },
  childLabel: { color: '#A7F3D0', fontSize: 11, fontWeight: '600' },
  childName: { color: THEME.white, fontSize: 14, fontWeight: '700' },
  center: { paddingVertical: 60, alignItems: 'center' },
  errorCard: {
    margin: 16,
    padding: 16,
    borderRadius: 14,
    backgroundColor: THEME.roseBg,
    alignItems: 'center',
    gap: 10,
  },
  errorText: { color: THEME.rose, fontSize: 13, textAlign: 'center' },
  retryBtn: {
    backgroundColor: THEME.rose,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  kpiLabel: { fontSize: 12, color: THEME.textMuted, fontWeight: '600' },
  kpiValue: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  kpiSub: { fontSize: 11, color: THEME.textMuted, marginTop: 3 },
  section: { paddingHorizontal: 16, marginTop: 20 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: THEME.navy, marginBottom: 8 },
  seeAll: { color: THEME.indigo, fontSize: 13, fontWeight: '700' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 13,
  },
  quickText: { fontSize: 13, fontWeight: '700', color: THEME.text },
  listCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    marginBottom: 8,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: THEME.rose,
    marginTop: 5,
  },
  itemTitle: { fontSize: 14, fontWeight: '700', color: THEME.text },
  itemSub: { fontSize: 12, color: THEME.textMuted, marginTop: 3, lineHeight: 17 },
  itemMeta: { fontSize: 11, color: THEME.indigo, marginTop: 5, fontWeight: '600' },
  emptyText: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 16,
    color: THEME.textMuted,
    fontSize: 13,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
});
