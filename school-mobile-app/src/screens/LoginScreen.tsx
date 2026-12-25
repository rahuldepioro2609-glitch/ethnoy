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
  useWindowDimensions,
  View,
} from 'react-native';
import { schoolApi } from '../api/client';
import type { AuthSession, SchoolAppRole, SchoolBranding } from '../types';

interface LoginScreenProps {
  onAuthenticated: (session: AuthSession) => void;
}

const ROLES: Array<{
  key: SchoolAppRole;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  idLabel: string;
  idPlaceholder: string;
}> = [
  {
    key: 'student',
    label: 'Student',
    icon: 'school-outline',
    idLabel: 'Student Login ID / Roll No',
    idPlaceholder: 'Enter Student Mobile, Roll No or ID',
  },
  {
    key: 'parent',
    label: 'Parent',
    icon: 'people-outline',
    idLabel: 'Parent Mobile / Login ID',
    idPlaceholder: 'Enter Parent Mobile Number or ID',
  },
  {
    key: 'teacher',
    label: 'Teacher',
    icon: 'easel-outline',
    idLabel: 'Teacher Login ID / Email',
    idPlaceholder: 'Enter Teacher Employee ID or Email',
  },
  {
    key: 'school_admin',
    label: 'School Admin',
    icon: 'shield-checkmark-outline',
    idLabel: 'Admin Login ID / Email',
    idPlaceholder: 'Enter School Admin ID or Email',
  },
];

const CP_BLUE = '#0B63F6';
const CP_BLUE_SOFT = '#EFF6FF';
const CP_BLUE_TINT = '#DCEBFF';
const CP_BORDER = '#E2E8F0';
const CP_TEXT = '#0F172A';
const CP_MUTED = '#64748B';

function CampusIllustration({ compact }: { compact?: boolean }) {
  return (
    <View style={[styles.campusPanel, compact && styles.campusPanelCompact]}>
      {/* Brand Logo Top Left */}
      <View style={styles.brandHeader}>
        <View style={styles.brandIconCircle}>
          <Ionicons name="school" size={18} color="#FFFFFF" />
        </View>
        <Text style={styles.brandName}>ELTNOY School</Text>
      </View>

      {!compact ? (
        <View style={styles.sceneWrap}>
          {/* Soft Clouds */}
          <View style={[styles.cloud, { top: 24, left: 16, width: 62, height: 20 }]} />
          <View style={[styles.cloud, { top: 52, right: 20, width: 76, height: 24 }]} />

          {/* Illustrated School Building */}
          <View style={styles.buildingStage}>
            <View style={styles.flagPole}>
              <View style={styles.flagBanner} />
            </View>
            <View style={styles.roofTriangle} />
            <View style={styles.buildingBody}>
              <View style={styles.clockCircle}>
                <Ionicons name="time-outline" size={13} color={CP_BLUE} />
              </View>
              <View style={styles.windowRow}>
                <View style={styles.winPane} />
                <View style={styles.winPane} />
                <View style={styles.winPane} />
              </View>
              <View style={styles.doorArch} />
            </View>
          </View>

          {/* Green Lawn & Stacked Books with Graduation Cap */}
          <View style={styles.lawnStrip}>
            <View style={styles.treeLeft} />
            <View style={styles.treeRight} />
          </View>

          <View style={styles.booksCard}>
            <View style={styles.capBadge}>
              <Ionicons name="school" size={26} color="#FFFFFF" />
            </View>
            <View style={[styles.bookBar, { backgroundColor: '#FDE68A', width: 118 }]} />
            <View style={[styles.bookBar, { backgroundColor: '#93C5FD', width: 132 }]} />
            <View style={[styles.bookBar, { backgroundColor: '#BFDBFE', width: 144 }]} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function LoginScreen({ onAuthenticated }: LoginScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 620;

  const [step, setStep] = useState<'org' | 'credentials'>('org');
  const [schoolCode, setSchoolCode] = useState('');
  const [verifiedSchool, setVerifiedSchool] = useState<SchoolBranding | null>(null);
  const [availableSchools, setAvailableSchools] = useState<SchoolBranding[]>([]);
  const [role, setRole] = useState<SchoolAppRole>('school_admin');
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
          if (res.institutes.length === 1 && !schoolCode) {
            setSchoolCode(res.institutes[0].instituteCode);
          }
        }
      } catch {
        // User can enter Org Code manually
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const activeRoleMeta = ROLES.find((r) => r.key === role) ?? ROLES[0];

  async function handleFindMySchool() {
    const code = schoolCode.trim();
    if (!code) {
      setError('Please enter your School Org Code or select your school below.');
      return;
    }
    setError(null);
    setLookingUp(true);
    try {
      const res = await schoolApi.lookupInstitute(code);
      setVerifiedSchool(res.institute);
      setSchoolCode(res.institute.instituteCode);
      setStep('credentials');
    } catch (err) {
      setVerifiedSchool(null);
      setError(
        err instanceof Error ? err.message : 'Could not find a verified school for this Org Code.',
      );
    } finally {
      setLookingUp(false);
    }
  }

  function handleSelectSchool(school: SchoolBranding) {
    setSchoolCode(school.instituteCode);
    setVerifiedSchool(school);
    setError(null);
    setStep('credentials');
  }

  async function handleSignIn() {
    const code = (verifiedSchool?.instituteCode || schoolCode).trim();
    if (!code) {
      setStep('org');
      setError('Please select your school first.');
      return;
    }
    if (!loginId.trim() || !password) {
      setError('Please enter your Login ID and Password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const session = await schoolApi.login({
        instituteCode: code,
        role,
        loginId: loginId.trim(),
        password,
        deviceName: `ELTNOY School (${Platform.OS})`,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Sign-in failed. Please check your credentials.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.frame, isWide ? styles.frameWide : styles.frameNarrow]}>
        {/* Left Illustrated Sidebar (wide) or Compact Top Brand Bar (phone) */}
        <CampusIllustration compact={!isWide} />

        {/* Right Clean White Form Card */}
        <ScrollView
          style={styles.formPane}
          contentContainerStyle={styles.formPaneContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Bar: Back Button (Step 2) + Step Pill */}
          <View style={styles.cardTopRow}>
            {step === 'credentials' ? (
              <Pressable
                style={styles.backBtn}
                onPress={() => {
                  setStep('org');
                  setError(null);
                }}
              >
                <Ionicons name="arrow-back" size={18} color={CP_TEXT} />
              </Pressable>
            ) : (
              <View style={{ width: 36 }} />
            )}

            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>
                Step {step === 'org' ? '1' : '2'} of 2
              </Text>
            </View>
          </View>

          {step === 'org' ? (
            /* ================= STEP 1: SCHOOL DISCOVERY ================= */
            <View style={styles.stepBody}>
              <View style={styles.centerIconCircle}>
                <Ionicons name="business-outline" size={28} color={CP_BLUE} />
              </View>

              <Text style={styles.title}>Welcome to ELTNOY School</Text>
              <Text style={styles.subtitle}>
                Enter your School Org Code to access live classes, homework, tests and fees.
              </Text>

              <View style={styles.featureRow}>
                <View style={styles.featureChip}>
                  <Ionicons name="videocam-outline" size={14} color={CP_BLUE} />
                  <Text style={styles.featureChipText}>Live Classes</Text>
                </View>
                <View style={styles.featureChip}>
                  <Ionicons name="checkmark" size={15} color={CP_BLUE} />
                  <Text style={styles.featureChipText}>Attendance</Text>
                </View>
                <View style={styles.featureChip}>
                  <Ionicons name="document-text-outline" size={14} color={CP_BLUE} />
                  <Text style={styles.featureChipText}>Online Tests</Text>
                </View>
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>School Org Code</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="key-outline" size={18} color={CP_MUTED} />
                  <TextInput
                    style={styles.textInput}
                    value={schoolCode}
                    onChangeText={(txt: string) => {
                      setSchoolCode(txt);
                      setVerifiedSchool(null);
                      setError(null);
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="DEMO-EL-001-S"
                    placeholderTextColor="#94A3B8"
                    returnKeyType="search"
                    onSubmitEditing={handleFindMySchool}
                  />
                </View>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color="#E11D48" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.primaryBtn, lookingUp && { opacity: 0.72 }]}
                onPress={handleFindMySchool}
                disabled={lookingUp}
              >
                {lookingUp ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="search" size={17} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Find my school</Text>
                    <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                  </>
                )}
              </Pressable>

              {availableSchools.length > 0 ? (
                <View style={styles.schoolsWrap}>
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>OR SELECT YOUR SCHOOL</Text>
                    <View style={styles.dividerLine} />
                  </View>

                  {availableSchools.map((sch) => (
                    <Pressable
                      key={sch.instituteId}
                      style={styles.schoolCard}
                      onPress={() => handleSelectSchool(sch)}
                    >
                      <View style={styles.schoolIconBox}>
                        <Ionicons name="school" size={20} color={CP_BLUE} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.schoolCardTitle} numberOfLines={1}>
                          {sch.instituteName}
                        </Text>
                        <Text style={styles.schoolCardSub}>
                          Org Code: {sch.instituteCode}
                        </Text>
                      </View>
                      <View style={styles.selectChip}>
                        <Text style={styles.selectChipText}>Select</Text>
                        <Ionicons name="chevron-forward" size={14} color={CP_BLUE} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ) : (
            /* ================= STEP 2: ROLE & SECURE SIGN IN ================= */
            <View style={styles.stepBody}>
              <View style={styles.centerIconCircle}>
                <Ionicons name="shield-checkmark-outline" size={28} color={CP_BLUE} />
              </View>

              <View style={styles.verifiedTitleRow}>
                <Text style={styles.verifiedSchoolName} numberOfLines={1}>
                  {verifiedSchool?.instituteName || 'ELTNOY School'}
                </Text>
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={13} color={CP_BLUE} />
                  <Text style={styles.verifiedBadgeText}>Verified</Text>
                </View>
              </View>

              <Text style={styles.orgSubtitle}>
                Org Code: {verifiedSchool?.instituteCode || schoolCode} · ELTNOY School
              </Text>

              <Pressable
                style={styles.changeSchoolPill}
                onPress={() => {
                  setStep('org');
                  setError(null);
                }}
              >
                <Text style={styles.changeSchoolText}>Change School</Text>
              </Pressable>

              <View style={styles.roleSection}>
                <Text style={styles.roleHeading}>Choose how you&apos;ll sign in</Text>
                <Text style={styles.roleSubheading}>
                  Select your role to continue to your account.
                </Text>

                <View style={styles.roleRow}>
                  {ROLES.map((item) => {
                    const active = role === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        style={[styles.roleCard, active && styles.roleCardActive]}
                        onPress={() => {
                          setRole(item.key);
                          setError(null);
                        }}
                      >
                        {active ? (
                          <View style={styles.roleCheckDot}>
                            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                          </View>
                        ) : null}
                        <Ionicons
                          name={item.icon}
                          size={21}
                          color={active ? CP_BLUE : '#475569'}
                        />
                        <Text
                          style={[styles.roleCardLabel, active && styles.roleCardLabelActive]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>{activeRoleMeta.idLabel}</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="person-outline" size={18} color={CP_MUTED} />
                  <TextInput
                    style={styles.textInput}
                    value={loginId}
                    onChangeText={setLoginId}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={activeRoleMeta.idPlaceholder}
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Password</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="lock-closed-outline" size={18} color={CP_MUTED} />
                  <TextInput
                    style={styles.textInput}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="Enter your password"
                    placeholderTextColor="#94A3B8"
                    returnKeyType="done"
                    onSubmitEditing={handleSignIn}
                  />
                  <Pressable
                    style={styles.eyeBtn}
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={CP_MUTED}
                    />
                  </Pressable>
                </View>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color="#E11D48" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.primaryBtn, loading && { opacity: 0.72 }]}
                onPress={handleSignIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Proceed securely</Text>
                    <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                  </>
                )}
              </Pressable>
            </View>
          )}

          <View style={styles.trustFooter}>
            <Ionicons name="lock-closed" size={13} color="#10B981" />
            <Text style={styles.trustText}>
              100% Safe & Secured · Powered by ELTNOY School
            </Text>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EBF4FF',
  },
  frame: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  frameWide: {
    flexDirection: 'row',
  },
  frameNarrow: {
    flexDirection: 'column',
  },

  /* Left Campus Illustration Panel */
  campusPanel: {
    width: '34%',
    minWidth: 210,
    maxWidth: 300,
    backgroundColor: '#DCEEFF',
    paddingTop: 34,
    paddingHorizontal: 18,
    paddingBottom: 24,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  campusPanelCompact: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: CP_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 16,
    fontWeight: '800',
    color: CP_TEXT,
  },
  sceneWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    position: 'relative',
    paddingTop: 40,
  },
  cloud: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  buildingStage: {
    alignItems: 'center',
    marginBottom: -8,
    zIndex: 2,
  },
  flagPole: {
    width: 2,
    height: 22,
    backgroundColor: '#60A5FA',
    alignItems: 'flex-start',
  },
  flagBanner: {
    width: 14,
    height: 8,
    backgroundColor: CP_BLUE,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  roofTriangle: {
    width: 112,
    height: 16,
    backgroundColor: '#60A5FA',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  buildingBody: {
    width: 136,
    height: 86,
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    paddingTop: 8,
  },
  clockCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: CP_BLUE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  windowRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  winPane: {
    width: 18,
    height: 14,
    borderRadius: 3,
    backgroundColor: '#BFDBFE',
  },
  doorArch: {
    width: 22,
    height: 24,
    borderTopLeftRadius: 11,
    borderTopRightRadius: 11,
    backgroundColor: '#60A5FA',
  },
  lawnStrip: {
    width: '130%',
    height: 36,
    backgroundColor: '#BBF7D0',
    borderTopLeftRadius: 90,
    borderTopRightRadius: 90,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 26,
    marginBottom: -14,
  },
  treeLeft: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#4ADE80',
    marginTop: -14,
  },
  treeRight: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#22C55E',
    marginTop: -18,
  },
  booksCard: {
    alignItems: 'center',
    zIndex: 4,
    paddingTop: 8,
  },
  capBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#1E40AF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  bookBar: {
    height: 12,
    borderRadius: 6,
    marginTop: 4,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.06)',
  },

  /* Right White Form Pane */
  formPane: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  formPaneContent: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: CP_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPill: {
    backgroundColor: CP_BLUE_TINT,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: CP_BLUE,
  },
  stepBody: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  centerIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: CP_BLUE,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: CP_TEXT,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    color: CP_MUTED,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    maxWidth: 340,
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    marginBottom: 22,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  featureChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: CP_BLUE,
  },
  fieldBlock: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: CP_TEXT,
    marginBottom: 7,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 13,
    minHeight: 46,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: CP_TEXT,
    paddingVertical: 10,
  },
  eyeBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  errorBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  errorText: {
    color: '#E11D48',
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: CP_BLUE,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    shadowColor: CP_BLUE,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  schoolsWrap: {
    width: '100%',
    marginTop: 22,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: CP_BORDER,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  schoolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: CP_BORDER,
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
  },
  schoolIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: CP_BLUE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schoolCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: CP_TEXT,
  },
  schoolCardSub: {
    fontSize: 12,
    color: CP_MUTED,
    marginTop: 2,
  },
  selectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: CP_BLUE_SOFT,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  selectChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: CP_BLUE,
  },

  /* Step 2 Specific */
  verifiedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  verifiedSchoolName: {
    fontSize: 21,
    fontWeight: '800',
    color: CP_TEXT,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CP_BLUE_TINT,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: CP_BLUE,
  },
  orgSubtitle: {
    fontSize: 12.5,
    color: CP_MUTED,
    marginTop: 4,
    textAlign: 'center',
  },
  changeSchoolPill: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  changeSchoolText: {
    fontSize: 12,
    fontWeight: '700',
    color: CP_BLUE,
  },
  roleSection: {
    width: '100%',
    marginTop: 18,
    marginBottom: 14,
  },
  roleHeading: {
    fontSize: 15.5,
    fontWeight: '800',
    color: CP_TEXT,
  },
  roleSubheading: {
    fontSize: 12.5,
    color: CP_MUTED,
    marginTop: 2,
    marginBottom: 12,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  roleCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.2,
    borderColor: CP_BORDER,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    position: 'relative',
  },
  roleCardActive: {
    backgroundColor: CP_BLUE_SOFT,
    borderColor: CP_BLUE,
    borderWidth: 1.8,
  },
  roleCheckDot: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: CP_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  roleCardLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: CP_TEXT,
  },
  roleCardLabelActive: {
    color: CP_TEXT,
    fontWeight: '800',
  },
  trustFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 22,
  },
  trustText: {
    fontSize: 11.5,
    color: CP_MUTED,
    fontWeight: '600',
  },
});
