import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { loadApiBaseUrl, loadStoredToken, schoolApi } from './src/api/client';
import { AccountsScreen } from './src/screens/AccountsScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { FeesScreen } from './src/screens/FeesScreen';
import { HomeworkScreen } from './src/screens/HomeworkScreen';
import { LmsScreen } from './src/screens/LmsScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { NoticesScreen } from './src/screens/NoticesScreen';
import { ReportCardScreen } from './src/screens/ReportCardScreen';
import { THEME } from './src/theme';
import type { AuthSession } from './src/types';

type TabKey = 'home' | 'lms' | 'attendance' | 'homework' | 'fees' | 'notices' | 'reports' | 'accounts';

interface TabItem {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('home');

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
    setActiveTab('home');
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
        <StatusBar style="light" />
        <LoginScreen
          onAuthenticated={(next) => {
            setSession(next);
            setActiveTab('home');
          }}
        />
      </>
    );
  }

  const role = session.account.role;
  const tabs: TabItem[] =
    role === 'school_admin'
      ? [
          { key: 'home', label: 'Home', icon: 'home-outline' },
          { key: 'accounts', label: 'Accounts', icon: 'people-outline' },
          { key: 'attendance', label: 'Attend', icon: 'checkmark-done-outline' },
          { key: 'fees', label: 'Fees', icon: 'wallet-outline' },
          { key: 'notices', label: 'Notices', icon: 'megaphone-outline' },
        ]
      : role === 'teacher'
        ? [
            { key: 'home', label: 'Home', icon: 'home-outline' },
            { key: 'attendance', label: 'Attend', icon: 'checkmark-done-outline' },
            { key: 'homework', label: 'Work', icon: 'book-outline' },
            { key: 'lms', label: 'Live', icon: 'videocam-outline' },
            { key: 'reports', label: 'Marks', icon: 'ribbon-outline' },
          ]
        : role === 'parent'
          ? [
              { key: 'home', label: 'Home', icon: 'home-outline' },
              { key: 'attendance', label: 'Attend', icon: 'checkmark-done-outline' },
              { key: 'fees', label: 'Fees', icon: 'wallet-outline' },
              { key: 'reports', label: 'Report', icon: 'ribbon-outline' },
              { key: 'notices', label: 'Notices', icon: 'megaphone-outline' },
            ]
          : [
              { key: 'home', label: 'Home', icon: 'home-outline' },
              { key: 'lms', label: 'Study', icon: 'play-circle-outline' },
              { key: 'homework', label: 'Work', icon: 'book-outline' },
              { key: 'attendance', label: 'Attend', icon: 'checkmark-done-outline' },
              { key: 'fees', label: 'Fees', icon: 'wallet-outline' },
            ];

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {activeTab === 'home' && (
          <DashboardScreen
            session={session}
            onNavigateTab={(tab) => setActiveTab(tab as TabKey)}
            onLogout={handleLogout}
          />
        )}
        {activeTab === 'lms' && <LmsScreen session={session} />}
        {activeTab === 'attendance' && <AttendanceScreen session={session} />}
        {activeTab === 'homework' && <HomeworkScreen session={session} />}
        {activeTab === 'fees' && <FeesScreen session={session} />}
        {activeTab === 'notices' && <NoticesScreen session={session} />}
        {activeTab === 'reports' && <ReportCardScreen session={session} />}
        {activeTab === 'accounts' && <AccountsScreen session={session} />}
      </View>

      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const focused = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={styles.tabBtn}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={tab.icon}
                size={21}
                color={focused ? THEME.navy : THEME.textMuted}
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
    backgroundColor: THEME.navy,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: { color: THEME.white, fontSize: 20, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderColor: THEME.border,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: THEME.textMuted },
  tabLabelActive: { color: THEME.navy, fontWeight: '800' },
});
