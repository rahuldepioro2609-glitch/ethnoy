import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import { ROLE_META, THEME } from '../theme';
import type { AuthSession, SchoolAppRole, SchoolBranding } from '../types';

interface LoginScreenProps {
  onAuthenticated: (session: AuthSession) => void;
}

const ROLES: SchoolAppRole[] = ['student', 'parent', 'teacher', 'school_admin'];

export function LoginScreen({ onAuthenticated }: LoginScreenProps) {
  const [schoolCode, setSchoolCode] = useState('');
  const [verifiedSchool, setVerifiedSchool] = useState<SchoolBranding | null>(null);
  const [availableSchools, setAvailableSchools] = useState<SchoolBranding[]>([]);
  const [role, setRole] = useState<SchoolAppRole>('student');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await schoolApi.listInstitutes();
        if (active && Array.isArray(res.institutes)) {
          setAvailableSchools(res.institutes);
        }
      } catch {
        // User can still type School Code manually
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleVerifySchool() {
    if (!schoolCode.trim()) {
      setError('Please enter your School Code (Org Code) first.');
      return;
    }
    setError(null);
    setLookingUp(true);
    try {
      const res = await schoolApi.lookupInstitute(schoolCode.trim());
      setVerifiedSchool(res.institute);
    } catch (err) {
      setVerifiedSchool(null);
      setError(err instanceof Error ? err.message : 'Could not verify School Code.');
    } finally {
      setLookingUp(false);
    }
  }

  function handleSelectSchool(school: SchoolBranding) {
    setSchoolCode(school.instituteCode);
    setVerifiedSchool(school);
    setError(null);
  }

  async function handleSignIn() {
    if (!schoolCode.trim()) {
      setError('School Code is required.');
      return;
    }
    if (!loginId.trim() || !password) {
      setError('Login ID and Password are required.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const session = await schoolApi.login({
        instituteCode: schoolCode.trim(),
        role,
        loginId: loginId.trim(),
        password,
        deviceName: `ELTNOY School (${Platform.OS})`,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <View style={styles.brandRow}>
            <View style={styles.logoBadge}>
              <Ionicons name="school" size={26} color={THEME.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>ELTNOY School</Text>
              <Text style={styles.brandSub}>Dedicated School App · Student · Parent · Teacher</Text>
            </View>
          </View>

          {verifiedSchool ? (
            <View style={styles.verifiedPill}>
              <Ionicons name="checkmark-circle" size={18} color="#34D399" />
              <View style={{ flex: 1 }}>
                <Text style={styles.verifiedName}>{verifiedSchool.instituteName}</Text>
                <Text style={styles.verifiedCode}>School Code: {verifiedSchool.instituteCode}</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.heroHint}>
              Select your school or enter your School Code, then sign in with your role.
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>1. School Code</Text>
          <View style={styles.codeRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={schoolCode}
              onChangeText={(txt: string) => {
                setSchoolCode(txt);
                setVerifiedSchool(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Enter School Code"
              placeholderTextColor={THEME.textMuted}
            />
            <Pressable
              style={styles.verifyBtn}
              onPress={handleVerifySchool}
              disabled={lookingUp}
            >
              {lookingUp ? (
                <ActivityIndicator size="small" color={THEME.white} />
              ) : (
                <Text style={styles.verifyBtnText}>Verify</Text>
              )}
            </Pressable>
          </View>

          {availableSchools.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 10 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {availableSchools.map((sch) => {
                const selected = verifiedSchool?.instituteId === sch.instituteId;
                return (
                  <Pressable
                    key={sch.instituteId}
                    style={[styles.schoolChip, selected && styles.schoolChipActive]}
                    onPress={() => handleSelectSchool(sch)}
                  >
                    <Text
                      style={[styles.schoolChipText, selected && { color: THEME.white }]}
                      numberOfLines={1}
                    >
                      {sch.instituteName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>2. Login As</Text>
          <View style={styles.roleGrid}>
            {ROLES.map((item) => {
              const meta = ROLE_META[item];
              const active = role === item;
              return (
                <Pressable
                  key={item}
                  style={[
                    styles.roleCard,
                    active && { borderColor: meta.color, backgroundColor: meta.bg },
                  ]}
                  onPress={() => setRole(item)}
                >
                  <Ionicons
                    name={meta.icon}
                    size={22}
                    color={active ? meta.color : THEME.textMuted}
                  />
                  <Text style={[styles.roleTitle, active && { color: meta.color }]}>
                    {meta.label}
                  </Text>
                  <Text style={styles.roleSub} numberOfLines={2}>
                    {meta.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>3. Account Credentials</Text>
          <TextInput
            style={styles.input}
            value={loginId}
            onChangeText={setLoginId}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={
              role === 'school_admin'
                ? 'School Admin Login ID or Email'
                : 'Mobile Number, Roll No, or Login ID'
            }
            placeholderTextColor={THEME.textMuted}
          />

          <View style={styles.passwordWrap}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Password"
              placeholderTextColor={THEME.textMuted}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowPassword((prev) => !prev)}
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={THEME.textMuted}
              />
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={THEME.rose} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
            onPress={handleSignIn}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={THEME.white} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>
                  Sign In as {ROLE_META[role].label}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={THEME.white} />
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  scrollContent: { paddingBottom: 36 },
  hero: {
    backgroundColor: THEME.navy,
    paddingTop: 56,
    paddingBottom: 28,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.indigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { color: THEME.white, fontSize: 22, fontWeight: '800' },
  brandSub: { color: '#C7D2FE', fontSize: 12, marginTop: 2 },
  heroHint: { color: '#E0E7FF', fontSize: 13, marginTop: 16, lineHeight: 19 },
  verifiedPill: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.4)',
    padding: 12,
    borderRadius: 14,
  },
  verifiedName: { color: THEME.white, fontSize: 14, fontWeight: '700' },
  verifiedCode: { color: '#A7F3D0', fontSize: 12, marginTop: 2 },
  card: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: THEME.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.navy,
    marginBottom: 8,
  },
  codeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  schoolChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.indigoLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    maxWidth: 210,
  },
  schoolChipActive: {
    backgroundColor: THEME.navy,
    borderColor: THEME.navy,
  },
  schoolChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.navy,
  },
  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: THEME.text,
    backgroundColor: '#FAFAFC',
    marginBottom: 12,
  },
  verifyBtn: {
    backgroundColor: THEME.indigo,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    minWidth: 74,
    alignItems: 'center',
  },
  verifyBtnText: { color: THEME.white, fontWeight: '700', fontSize: 13 },
  roleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  roleCard: {
    width: '48%',
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
    backgroundColor: THEME.white,
  },
  roleTitle: { fontSize: 14, fontWeight: '700', color: THEME.text, marginTop: 6 },
  roleSub: { fontSize: 11, color: THEME.textMuted, marginTop: 3, lineHeight: 15 },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    backgroundColor: '#FAFAFC',
    marginBottom: 12,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.roseBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: THEME.rose, fontSize: 13, flex: 1 },
  primaryBtn: {
    backgroundColor: THEME.navy,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { color: THEME.white, fontWeight: '700', fontSize: 15 },
});
