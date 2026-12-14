import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { loadApiBaseUrl, loadStoredToken, schoolApi } from './src/api/client';
import { AccountsScreen } from './src/screens/AccountsScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { BatchesScreen } from './src/screens/BatchesScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { FeesScreen } from './src/screens/FeesScreen';
import { HomeworkScreen } from './src/screens/HomeworkScreen';
import { LmsScreen, type LmsTab } from './src/screens/LmsScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { NoticesScreen } from './src/screens/NoticesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ReportCardScreen } from './src/screens/ReportCardScreen';
import { TimetableScreen } from './src/screens/TimetableScreen';
import { THEME } from './src/theme';
import type { AuthSession } from './src/types';

type ScreenKey =
  | 'home'
  | 'batches'
  | 'timetable'
  | 'lms'
  | 'attendance'
  | 'homework'
  | 'fees'
  | 'notices'
  | 'reports'
  | 'accounts'
  | 'chats'
  | 'profile';

interface TabItem {
  key: ScreenKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('home');
  const [lmsInitialTab, setLmsInitialTab] = useState<LmsTab>('live');
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadApiBaseUrl();
        const token = await loadStoredToken();
        if (token) {
          const me = await schoolApi.me();
          if (active) {
            setSession({
              token,
              expiresAt: '',
              account: me.account,
              institute: me.institute,
              linkedStudent: me.linkedStudent,
            });
            setSelectedChildId(me.linkedStudent?.id ?? null);
          }
        }
      } catch {
        // Stored token invalid or expired -> show login
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await schoolApi.logout();
    setSession(null);
    setSelectedChildId(null);
    setActiveScreen('home');
  }

  function handleSessionChange(next: AuthSession) {
    setSession(next);
    setSelectedChildId(next.linkedStudent?.id ?? null);
    setActiveScreen('home');
  }

  function handleNavigate(tab: string, lmsTab?: LmsTab) {
    if (lmsTab) setLmsInitialTab(lmsTab);
    setActiveScreen(tab as ScreenKey);
  }

  if (booting) {
    return (
      <View style={styles.boot}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={THEME.white} />
        <Text style={styles.bootText}>ELTNOY School</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <>
        <StatusBar style="dark" />
        <LoginScreen onAuthenticated={handleSessionChange} />
      </>
    );
  }

  const role = session.account.role;
  const tabs: TabItem[] =
    role === 'school_admin'
      ? [
          { key: 'home', label: 'Home', icon: 'home-outline' },
          { key: 'accounts', label: 'Admin', icon: 'shield-checkmark-outline' },
          { key: 'fees', label: 'Fees', icon: 'wallet-outline' },
          { key: 'timetable', label: 'Schedule', icon: 'calendar-outline' },
          { key: 'profile', label: 'Profile', icon: 'person-outline' },
        ]
      : role === 'teacher'
        ? [
            { key: 'home', label: 'Home', icon: 'home-outline' },
            { key: 'batches', label: 'Classes', icon: 'book-outline' },
            { key: 'attendance', label: 'Attend', icon: 'checkmark-done-outline' },
            { key: 'homework', label: 'Tasks', icon: 'checkbox-outline' },
            { key: 'profile', label: 'Profile', icon: 'person-outline' },
          ]
        : role === 'parent'
          ? [
              { key: 'home', label: 'Home', icon: 'home-outline' },
              { key: 'attendance', label: 'Progress', icon: 'bar-chart-outline' },
              { key: 'homework', label: 'Tasks', icon: 'checkbox-outline' },
              { key: 'fees', label: 'Fees', icon: 'wallet-outline' },
              { key: 'profile', label: 'Profile', icon: 'person-outline' },
            ]
          : [
              { key: 'home', label: 'Home', icon: 'home-outline' },
              { key: 'batches', label: 'Classes', icon: 'school-outline' },
              { key: 'homework', label: 'Tasks', icon: 'checkbox-outline' },
              { key: 'timetable', label: 'Timetable', icon: 'calendar-outline' },
              { key: 'profile', label: 'Profile', icon: 'person-outline' },
            ];

  const isPrimaryTab = tabs.some((t) => t.key === activeScreen);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      {!isPrimaryTab ? (
        <Pressable style={styles.backBanner} onPress={() => setActiveScreen('home')}>
          <Ionicons name="arrow-back" size={16} color={THEME.primary} />
          <Text style={styles.backBannerText}>Back to Home</Text>
        </Pressable>
      ) : null}

      <View style={{ flex: 1 }}>
        {activeScreen === 'home' && (
          <DashboardScreen
            session={session}
            selectedChildId={selectedChildId}
            onSelectChild={setSelectedChildId}
            onSessionUpdated={handleSessionChange}
            onNavigateTab={handleNavigate}
            onLogout={handleLogout}
          />
        )}
        {activeScreen === 'batches' && (
          <BatchesScreen
            session={session}
            selectedChildId={selectedChildId}
            onNavigateTab={handleNavigate}
          />
        )}
        {activeScreen === 'timetable' && <TimetableScreen session={session} />}
        {activeScreen === 'lms' && <LmsScreen session={session} initialTab={lmsInitialTab} />}
        {activeScreen === 'attendance' && (
          <AttendanceScreen session={session} selectedChildId={selectedChildId} />
        )}
        {activeScreen === 'homework' && (
          <HomeworkScreen session={session} selectedChildId={selectedChildId} />
        )}
        {activeScreen === 'fees' && <FeesScreen session={session} />}
        {activeScreen === 'notices' && <NoticesScreen session={session} />}
        {activeScreen === 'reports' && <ReportCardScreen session={session} />}
        {activeScreen === 'accounts' && <AccountsScreen session={session} />}
        {activeScreen === 'chats' && <ChatScreen session={session} />}
        {activeScreen === 'profile' && (
          <ProfileScreen
            session={session}
            onNavigateTab={handleNavigate}
            onLogout={handleLogout}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const focused = activeScreen === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.tabBtn, focused && styles.tabBtnActive]}
              onPress={() => setActiveScreen(tab.key)}
            >
              <Ionicons
                name={tab.icon}
                size={21}
                color={focused ? THEME.primary : THEME.textMuted}
              />
              <Text style={[styles.tabLabel, focused && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  boot: {
    flex: 1,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: { color: THEME.white, fontSize: 20, fontWeight: '800' },
  backBanner: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderColor: THEME.border,
  },
  backBannerText: { color: THEME.primary, fontSize: 13, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
    borderRadius: 14,
  },
  tabBtnActive: { backgroundColor: THEME.primarySoft },
  tabLabel: { fontSize: 11, fontWeight: '600', color: THEME.textMuted },
  tabLabelActive: { color: THEME.primary, fontWeight: '800' },
});
