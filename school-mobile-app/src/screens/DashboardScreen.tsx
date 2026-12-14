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
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { ROLE_META, THEME } from '../theme';
import type {
  AuthSession,
  DashboardResponse,
  OrganizationMembership,
  ParentOverviewResponse,
  SubjectItem,
  TestItem,
} from '../types';
import type { LmsTab } from './LmsScreen';

interface Props {
  session: AuthSession;
  selectedChildId?: string | null;
  onSelectChild?: (studentAccountId: string | null) => void;
  onSessionUpdated?: (next: AuthSession) => void;
  onNavigateTab: (tab: string, lmsTab?: LmsTab) => void;
  onLogout: () => void;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardScreen({
  session,
  selectedChildId,
  onSelectChild,
  onSessionUpdated,
  onNavigateTab,
}: Props) {
  const role = session.account.role;
  const firstName = session.account.fullName.split(' ')[0] || session.account.fullName;

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [parentOverview, setParentOverview] = useState<ParentOverviewResponse | null>(null);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [upcomingTest, setUpcomingTest] = useState<TestItem | null>(null);
  const [parentTab, setParentTab] = useState<'overview' | 'attendance' | 'results'>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [orgs, setOrgs] = useState<OrganizationMembership[]>([]);
  const [orgsLoading, setOrgsLoading] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [dash, lmsRes, subjRes] = await Promise.all([
        schoolApi.dashboard(),
        schoolApi.lms().catch(() => ({ liveClasses: [], recordedVideos: [], pdfMaterials: [], tests: [] })),
        schoolApi.subjects(role === 'parent' ? selectedChildId : undefined).catch(() => ({ subjects: [] })),
      ]);
      setData(dash);
      setSubjects(subjRes.subjects || []);
      setUpcomingTest(lmsRes.tests?.[0] ?? null);

      if (role === 'parent') {
        const overview = await schoolApi.parentOverview(selectedChildId).catch(() => null);
        setParentOverview(overview);
        if (overview?.activeChild && !selectedChildId && onSelectChild) {
          onSelectChild(overview.activeChild.studentAccountId);
        }
      }
    } catch {
      // Keep previous state on transient network failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role, selectedChildId, onSelectChild]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function openOrgSwitcher() {
    setOrgModalOpen(true);
    setOrgsLoading(true);
    try {
      const res = await schoolApi.organizations();
      setOrgs(res.organizations || []);
    } catch {
      setOrgs([]);
    } finally {
      setOrgsLoading(false);
    }
  }

  async function handleSwitchOrg(org: OrganizationMembership) {
    if (org.isCurrent) {
      setOrgModalOpen(false);
      return;
    }
    setSwitchingOrgId(org.instituteId);
    try {
      const nextSession = await schoolApi.switchOrganization({
        instituteId: org.instituteId,
        role: org.role,
      });
      setOrgModalOpen(false);
      onSessionUpdated?.(nextSession);
    } catch (err) {
      Alert.alert('Switch failed', err instanceof Error ? err.message : 'Unable to switch school');
    } finally {
      setSwitchingOrgId(null);
    }
  }

  async function openJoinLink(url?: string) {
    if (!url) {
      onNavigateTab('lms', 'live');
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        onNavigateTab('lms', 'live');
      }
    } catch {
      onNavigateTab('lms', 'live');
    }
  }

  const nextLiveClass = data?.upcomingLiveClasses?.[0] ?? null;
  const latestHomework = data?.recentHomework?.[0] ?? null;
  const latestNotice = data?.recentNotices?.[0] ?? null;

  const avgSubjectProgress =
    subjects.length > 0
      ? Math.round(subjects.reduce((acc, s) => acc + (s.progressPct || 0), 0) / subjects.length)
      : data?.kpis.attendancePercent ?? 0;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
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
        {/* Top Sky-Blue Header matching el-s1.png / el-s10.png */}
        <View style={styles.heroHeader}>
          <View style={styles.topBrandRow}>
            <View style={styles.brandLeft}>
              <View style={styles.brandBadge}>
                <Ionicons name="school" size={18} color={THEME.white} />
              </View>
              <Text style={styles.brandTitle}>ELTNOY School</Text>
            </View>
            <Pressable style={styles.bellBtn} onPress={() => onNavigateTab('notices')}>
              <Ionicons name="notifications-outline" size={20} color={THEME.text} />
              {(data?.recentNotices?.length ?? 0) > 0 ? <View style={styles.bellDot} /> : null}
            </Pressable>
          </View>

          <Text style={styles.greeting}>
            {getGreeting()}, {firstName}
          </Text>
          <Text style={styles.greetingSub}>
            {role === 'parent'
              ? 'Stay updated on your child’s classes, attendance, and progress.'
              : role === 'teacher'
                ? 'Manage classes, mark attendance, and review student submissions.'
                : role === 'school_admin'
                  ? 'Oversee academics, accounts, parent links, and fee collections.'
                  : 'Let’s make today a great day of learning!'}
          </Text>

          <View style={styles.pillRow}>
            <Pressable style={styles.contextPill} onPress={openOrgSwitcher}>
              <Ionicons name="business-outline" size={15} color={THEME.primary} />
              <Text style={styles.contextPillText} numberOfLines={1}>
                {session.institute.instituteName}
              </Text>
              <Ionicons name="chevron-down" size={14} color={THEME.textMuted} />
            </Pressable>

            <Pressable
              style={styles.contextPill}
              onPress={() => onNavigateTab(role === 'school_admin' ? 'accounts' : 'timetable')}
            >
              <Ionicons
                name={role === 'school_admin' ? 'shield-checkmark-outline' : 'calendar-outline'}
                size={15}
                color={THEME.primary}
              />
              <Text style={styles.contextPillText} numberOfLines={1}>
                {session.account.classOrBatch || ROLE_META[role].label}
              </Text>
            </Pressable>
          </View>
        </View>

        {loading && !data ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={THEME.primary} />
          </View>
        ) : role === 'parent' ? (
          /* PARENT DASHBOARD (el-s10.png) */
          <View style={styles.body}>
            {parentOverview && parentOverview.children.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.childRow}
              >
                {parentOverview.children.map((child) => {
                  const active = parentOverview.activeChild?.studentAccountId === child.studentAccountId;
                  return (
                    <Pressable
                      key={child.studentAccountId}
                      style={[styles.childPill, active && styles.childPillActive]}
                      onPress={() => onSelectChild?.(child.studentAccountId)}
                    >
                      <Ionicons
                        name="person-circle-outline"
                        size={18}
                        color={active ? THEME.white : THEME.primary}
                      />
                      <View>
                        <Text style={[styles.childName, active && { color: THEME.white }]}>
                          {child.fullName}
                        </Text>
                        <Text style={[styles.childSub, active && { color: '#DBEAFE' }]}>
                          {child.classOrBatch || 'Student'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>No Approved Child Linked Yet</Text>
                <Text style={styles.cardSub}>
                  Ask your School Admin to approve your parent-child link so you can view attendance, homework, and results.
                </Text>
              </View>
            )}

            <View style={styles.segmentBar}>
              {(['overview', 'attendance', 'results'] as const).map((tabKey) => {
                const active = parentTab === tabKey;
                return (
                  <Pressable
                    key={tabKey}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => setParentTab(tabKey)}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {tabKey.charAt(0).toUpperCase() + tabKey.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {parentTab === 'overview' ? (
              <>
                <View style={styles.kpiGrid2}>
                  <Pressable style={styles.kpiCard} onPress={() => onNavigateTab('attendance')}>
                    <View style={[styles.kpiIconBox, { backgroundColor: THEME.emeraldBg }]}>
                      <Ionicons name="checkmark-circle-outline" size={20} color={THEME.emerald} />
                    </View>
                    <Text style={styles.kpiLabel}>Attendance</Text>
                    <Text style={styles.kpiBig}>
                      {parentOverview?.attendance.percent ?? data?.kpis.attendancePercent ?? 0}%
                    </Text>
                    <Text style={styles.kpiFoot}>
                      Today: {parentOverview?.attendance.todayStatus || 'Not marked'}
                    </Text>
                  </Pressable>

                  <Pressable style={styles.kpiCard} onPress={() => onNavigateTab('homework')}>
                    <View style={[styles.kpiIconBox, { backgroundColor: THEME.primarySoft }]}>
                      <Ionicons name="document-text-outline" size={20} color={THEME.primary} />
                    </View>
                    <Text style={styles.kpiLabel}>Homework Due</Text>
                    <Text style={styles.kpiBig}>{parentOverview?.homework.pending ?? 0}</Text>
                    <Text style={styles.kpiFoot}>
                      {parentOverview?.homework.submitted ?? 0} submitted
                    </Text>
                  </Pressable>
                </View>

                <Pressable style={styles.rowCard} onPress={() => onNavigateTab('notices')}>
                  <View style={styles.rowIconBox}>
                    <Ionicons name="megaphone-outline" size={20} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>Latest School Notice</Text>
                    <Text style={styles.rowSub} numberOfLines={2}>
                      {latestNotice ? latestNotice.title : 'No recent school notices'}
                    </Text>
                  </View>
                  <View style={styles.viewPill}>
                    <Text style={styles.viewPillText}>View</Text>
                  </View>
                </Pressable>

                <Pressable style={styles.rowCard} onPress={() => onNavigateTab('reports')}>
                  <View style={styles.rowIconBox}>
                    <Ionicons name="bar-chart-outline" size={20} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>Academic Progress</Text>
                    <Text style={styles.rowSub}>
                      Average score: {parentOverview?.averageScorePct ?? 0}% across published results
                    </Text>
                  </View>
                  <View style={styles.viewPill}>
                    <Text style={styles.viewPillText}>Results</Text>
                  </View>
                </Pressable>
              </>
            ) : parentTab === 'attendance' ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Attendance Snapshot</Text>
                <Text style={styles.cardSub}>
                  Present: {parentOverview?.attendance.present ?? 0} · Absent:{' '}
                  {parentOverview?.attendance.absent ?? 0} · Late: {parentOverview?.attendance.late ?? 0}
                </Text>
                <Pressable style={styles.primaryCta} onPress={() => onNavigateTab('attendance')}>
                  <Text style={styles.primaryCtaText}>Open Full Attendance Calendar</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Published Results</Text>
                {(parentOverview?.recentResults ?? []).length === 0 ? (
                  <Text style={styles.cardSub}>No report cards published yet for this child.</Text>
                ) : (
                  (parentOverview?.recentResults ?? []).map((rc) => (
                    <View key={rc.id} style={styles.resultMiniRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultMiniTitle}>{rc.subject}</Text>
                        <Text style={styles.resultMiniSub}>{rc.examTitle}</Text>
                      </View>
                      <Text style={styles.resultMiniScore}>
                        {rc.marksObtained}/{rc.maxMarks} ({rc.grade})
                      </Text>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        ) : role === 'student' ? (
          /* STUDENT HOME DASHBOARD (el-s1.png) */
          <View style={styles.body}>
            {/* Next Class Hero Card */}
            <View style={styles.nextClassCard}>
              <View style={styles.nextClassTag}>
                <Ionicons name="play" size={11} color={THEME.primary} />
                <Text style={styles.nextClassTagText}>Next Class</Text>
              </View>
              <Text style={styles.nextClassTitle}>
                {nextLiveClass ? nextLiveClass.subject || nextLiveClass.title : 'No Live Class Scheduled'}
              </Text>
              <View style={styles.nextClassMeta}>
                <Ionicons name="calendar-outline" size={14} color={THEME.textMuted} />
                <Text style={styles.nextClassTime}>
                  {nextLiveClass
                    ? `${nextLiveClass.title} · ${nextLiveClass.scheduleLabel || 'Scheduled'}`
                    : 'Check your Weekly Timetable or My Classes for lessons.'}
                </Text>
              </View>
              <View style={styles.nextClassActions}>
                <Pressable
                  style={styles.joinBtn}
                  onPress={() =>
                    openJoinLink(
                      nextLiveClass?.zoomJoinUrl ||
                        nextLiveClass?.youtubeLiveUrl ||
                        nextLiveClass?.obsPlaybackUrl,
                    )
                  }
                >
                  <Ionicons name="videocam-outline" size={17} color={THEME.white} />
                  <Text style={styles.joinBtnText}>
                    {nextLiveClass ? 'Join Class' : 'Open Live Schedule'}
                  </Text>
                  <Ionicons name="arrow-forward" size={15} color={THEME.white} />
                </Pressable>
                <Pressable style={styles.timetablePill} onPress={() => onNavigateTab('timetable')}>
                  <Ionicons name="time-outline" size={15} color={THEME.primary} />
                  <Text style={styles.timetablePillText}>Timetable</Text>
                </Pressable>
              </View>
            </View>

            {/* Weekly Progress Card */}
            <Pressable style={styles.progressCard} onPress={() => onNavigateTab('attendance')}>
              <View style={styles.progressLeft}>
                <View style={styles.rowIconBox}>
                  <Ionicons name="stats-chart" size={18} color={THEME.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Weekly Progress</Text>
                  <Text style={styles.rowSub}>
                    {subjects.length > 0
                      ? `${subjects.length} active subjects · ${data?.kpis.attendancePercent ?? 0}% attendance`
                      : `${data?.kpis.presentCount ?? 0} days present · ${data?.kpis.attendancePercent ?? 0}% attendance`}
                  </Text>
                </View>
              </View>
              <View style={styles.progressRing}>
                <Text style={styles.progressRingText}>{avgSubjectProgress}%</Text>
              </View>
            </Pressable>

            {/* Today's Homework */}
            <Pressable style={styles.rowCard} onPress={() => onNavigateTab('homework')}>
              <View style={styles.rowIconBox}>
                <Ionicons name="checkbox-outline" size={20} color={THEME.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Today’s Homework</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {latestHomework
                    ? `${latestHomework.subject}: ${latestHomework.title}`
                    : 'No pending homework posted'}
                </Text>
              </View>
              <View style={styles.viewPill}>
                <Text style={styles.viewPillText}>View</Text>
              </View>
            </Pressable>

            {/* Upcoming Test */}
            <Pressable style={styles.rowCard} onPress={() => onNavigateTab('lms', 'tests')}>
              <View style={styles.rowIconBox}>
                <Ionicons name="document-text-outline" size={20} color={THEME.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Upcoming Test</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {upcomingTest
                    ? `${upcomingTest.subject} — ${upcomingTest.title}`
                    : 'No online tests published yet'}
                </Text>
              </View>
              <View style={styles.viewPill}>
                <Text style={styles.viewPillText}>Start</Text>
              </View>
            </Pressable>

            {/* Recent School Notice */}
            <Pressable style={styles.rowCard} onPress={() => onNavigateTab('notices')}>
              <View style={styles.rowIconBox}>
                <Ionicons name="megaphone-outline" size={20} color={THEME.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Recent School Notice</Text>
                <Text style={styles.rowSub} numberOfLines={2}>
                  {latestNotice ? latestNotice.title : 'No recent announcements'}
                </Text>
              </View>
              <View style={styles.viewPill}>
                <Text style={styles.viewPillText}>View</Text>
              </View>
            </Pressable>
          </View>
        ) : (
          /* TEACHER & SCHOOL ADMIN DASHBOARD */
          <View style={styles.body}>
            <View style={styles.kpiGrid2}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Students</Text>
                <Text style={styles.kpiBig}>{data?.kpis.studentsCount ?? 0}</Text>
                <Text style={styles.kpiFoot}>
                  {data?.kpis.teachersCount ?? 0} teachers · {data?.kpis.parentsCount ?? 0} parents
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Live & Tests</Text>
                <Text style={styles.kpiBig}>
                  {(data?.kpis.liveClassesCount ?? 0) + (data?.kpis.publishedTestsCount ?? 0)}
                </Text>
                <Text style={styles.kpiFoot}>
                  {data?.kpis.liveClassesCount ?? 0} live · {data?.kpis.publishedTestsCount ?? 0} tests
                </Text>
              </View>
            </View>

            <View style={styles.quickGrid}>
              {[
                { key: 'timetable', label: 'Timetable', icon: 'calendar-outline' as const },
                { key: 'attendance', label: 'Attendance', icon: 'checkmark-done-outline' as const },
                { key: 'homework', label: 'Homework', icon: 'document-text-outline' as const },
                { key: 'batches', label: 'Classes', icon: 'book-outline' as const },
                { key: 'reports', label: 'Results', icon: 'ribbon-outline' as const },
                { key: 'notices', label: 'Notices', icon: 'megaphone-outline' as const },
                ...(role === 'school_admin'
                  ? [
                      { key: 'accounts', label: 'Admin Hub', icon: 'shield-checkmark-outline' as const },
                      { key: 'fees', label: 'Fees', icon: 'wallet-outline' as const },
                    ]
                  : []),
              ].map((item) => (
                <Pressable
                  key={item.key}
                  style={styles.quickTile}
                  onPress={() => onNavigateTab(item.key)}
                >
                  <View style={styles.rowIconBox}>
                    <Ionicons name={item.icon} size={20} color={THEME.primary} />
                  </View>
                  <Text style={styles.quickLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>

            {latestNotice ? (
              <Pressable style={styles.rowCard} onPress={() => onNavigateTab('notices')}>
                <View style={styles.rowIconBox}>
                  <Ionicons name="megaphone-outline" size={20} color={THEME.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Latest School Notice</Text>
                  <Text style={styles.rowSub} numberOfLines={2}>
                    {latestNotice.title}
                  </Text>
                </View>
                <View style={styles.viewPill}>
                  <Text style={styles.viewPillText}>Open</Text>
                </View>
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Multi-Organisation Switcher Modal */}
      <Modal
        visible={orgModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setOrgModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Switch School Organisation</Text>
                <Text style={styles.modalSub}>
                  Only schools verified for your account appear below.
                </Text>
              </View>
              <Pressable onPress={() => setOrgModalOpen(false)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </Pressable>
            </View>

            {orgsLoading ? (
              <ActivityIndicator style={{ marginVertical: 24 }} color={THEME.primary} />
            ) : orgs.length === 0 ? (
              <Text style={styles.cardSub}>No additional organisations found for this account.</Text>
            ) : (
              orgs.map((org) => (
                <Pressable
                  key={`${org.instituteId}-${org.role}`}
                  style={[styles.orgRow, org.isCurrent && styles.orgRowCurrent]}
                  disabled={Boolean(switchingOrgId)}
                  onPress={() => handleSwitchOrg(org)}
                >
                  <View style={styles.rowIconBox}>
                    <Ionicons name="business-outline" size={18} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{org.instituteName}</Text>
                    <Text style={styles.rowSub}>
                      {org.instituteCode} · {ROLE_META[org.role].label}
                    </Text>
                  </View>
                  {switchingOrgId === org.instituteId ? (
                    <ActivityIndicator size="small" color={THEME.primary} />
                  ) : org.isCurrent ? (
                    <View style={styles.activeTag}>
                      <Text style={styles.activeTagText}>Active</Text>
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={THEME.textMuted} />
                  )}
                </Pressable>
              ))
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  scrollContent: { paddingBottom: 28 },
  heroHeader: {
    backgroundColor: THEME.skyBg,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  topBrandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 17, fontWeight: '900', color: THEME.text },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: THEME.primary,
  },
  greeting: { fontSize: 25, fontWeight: '900', color: THEME.text, marginTop: 14 },
  greetingSub: { fontSize: 13, color: THEME.textMuted, marginTop: 3 },
  pillRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  contextPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.surface,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  contextPillText: { flex: 1, fontSize: 12, fontWeight: '700', color: THEME.text },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  body: { padding: 16, gap: 12 },
  nextClassCard: {
    backgroundColor: THEME.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  nextClassTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  nextClassTagText: { fontSize: 11, fontWeight: '800', color: THEME.primary },
  nextClassTitle: { fontSize: 21, fontWeight: '900', color: THEME.text },
  nextClassMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nextClassTime: { fontSize: 13, color: THEME.textMuted, flex: 1 },
  nextClassActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  joinBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.primary,
    paddingVertical: 12,
    borderRadius: 14,
  },
  joinBtnText: { color: THEME.white, fontSize: 14, fontWeight: '800' },
  timetablePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  timetablePillText: { color: THEME.primary, fontSize: 13, fontWeight: '800' },
  progressCard: {
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  progressRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 6,
    borderColor: THEME.primary,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRingText: { fontSize: 15, fontWeight: '900', color: THEME.text },
  rowCard: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: THEME.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '800', color: THEME.text },
  rowSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  viewPill: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  viewPillText: { fontSize: 12, fontWeight: '800', color: THEME.primary },
  childRow: { gap: 10 },
  childPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  childPillActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  childName: { fontSize: 13, fontWeight: '800', color: THEME.text },
  childSub: { fontSize: 11, color: THEME.textMuted },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: THEME.primary },
  segmentText: { fontSize: 13, fontWeight: '700', color: THEME.textMuted },
  segmentTextActive: { color: THEME.white },
  kpiGrid2: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 4,
  },
  kpiIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: THEME.textMuted },
  kpiBig: { fontSize: 26, fontWeight: '900', color: THEME.text },
  kpiFoot: { fontSize: 11, color: THEME.textMuted },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  cardSub: { fontSize: 13, color: THEME.textMuted, lineHeight: 19 },
  primaryCta: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryCtaText: { color: THEME.white, fontSize: 13, fontWeight: '800' },
  resultMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: THEME.border,
  },
  resultMiniTitle: { fontSize: 14, fontWeight: '700', color: THEME.text },
  resultMiniSub: { fontSize: 12, color: THEME.textMuted },
  resultMiniScore: { fontSize: 14, fontWeight: '800', color: THEME.primary },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: {
    width: '48%',
    backgroundColor: THEME.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickLabel: { fontSize: 14, fontWeight: '800', color: THEME.text },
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
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  modalTitle: { fontSize: 17, fontWeight: '800', color: THEME.text },
  modalSub: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  orgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: THEME.bg,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  orgRowCurrent: { borderColor: THEME.primary, backgroundColor: THEME.primarySoft },
  activeTag: {
    backgroundColor: THEME.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activeTagText: { color: THEME.white, fontSize: 11, fontWeight: '800' },
});
