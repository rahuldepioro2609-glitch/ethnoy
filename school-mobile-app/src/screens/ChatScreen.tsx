import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import type { AuthSession, NoticeItem } from '../types';

export function ChatScreen({ session }: { session: AuthSession }) {
  const [messages, setMessages] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState('');
  const [audience, setAudience] = useState<'all' | 'students' | 'parents' | 'teachers'>('all');
  const [sending, setSending] = useState(false);

  const canBroadcast =
    session.account.role === 'teacher' || session.account.role === 'school_admin';

  const load = useCallback(async () => {
    try {
      const res = await schoolApi.notices();
      setMessages(res.notices ?? []);
    } catch (err) {
      Alert.alert('Chats Error', err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSend() {
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      const firstLine = text.split('\n')[0].slice(0, 80);
      await schoolApi.createNotice({
        title: firstLine.length >= 2 ? firstLine : 'School Broadcast',
        body: text,
        audience,
        priority: 'normal',
      });
      setDraft('');
      await load();
    } catch (err) {
      Alert.alert('Send Failed', err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topBar}>
        <View>
          <Text style={styles.title}>School Chats & Broadcasts</Text>
          <Text style={styles.sub}>{session.institute.instituteName} · Official Channel</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.indigo} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.feed}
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
          {messages.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="chatbubbles-outline" size={44} color={THEME.textMuted} />
              <Text style={styles.emptyTitle}>No messages yet</Text>
              <Text style={styles.emptySub}>
                Official announcements from teachers and school admin appear here.
              </Text>
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id} style={styles.bubble}>
                <View style={styles.bubbleHead}>
                  <Text style={styles.sender}>{m.createdByName}</Text>
                  <Text style={styles.audienceTag}>{m.audience.toUpperCase()}</Text>
                </View>
                <Text style={styles.bubbleTitle}>{m.title}</Text>
                {m.body && m.body !== m.title ? (
                  <Text style={styles.bubbleBody}>{m.body}</Text>
                ) : null}
                <Text style={styles.bubbleTime}>
                  {m.createdAt ? new Date(m.createdAt).toLocaleString() : 'Just now'}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {canBroadcast ? (
        <View style={styles.composerWrap}>
          <View style={styles.audienceRow}>
            {(['all', 'students', 'parents', 'teachers'] as const).map((aud) => (
              <Pressable
                key={aud}
                style={[styles.audPill, audience === aud && styles.audPillActive]}
                onPress={() => setAudience(aud)}
              >
                <Text style={[styles.audText, audience === aud && styles.audTextActive]}>
                  {aud === 'all' ? 'All' : aud.charAt(0).toUpperCase() + aud.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Send announcement to school batch..."
              value={draft}
              onChangeText={setDraft}
              multiline
            />
            <Pressable
              style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.5 }]}
              onPress={handleSend}
              disabled={!draft.trim() || sending}
            >
              <Ionicons name="send" size={18} color={THEME.white} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.readOnlyBar}>
          <Ionicons name="lock-closed-outline" size={14} color={THEME.textMuted} />
          <Text style={styles.readOnlyText}>
            Official School Broadcast Channel (Teachers & Admin can post)
          </Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.bg },
  topBar: {
    backgroundColor: THEME.navy,
    paddingTop: 52,
    paddingBottom: 18,
    paddingHorizontal: 18,
  },
  title: { color: THEME.white, fontSize: 20, fontWeight: '800' },
  sub: { color: '#C7D2FE', fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  feed: { padding: 16, gap: 10 },
  emptyWrap: { alignItems: 'center', marginTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: THEME.text },
  emptySub: { fontSize: 13, color: THEME.textMuted, textAlign: 'center' },
  bubble: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  bubbleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sender: { fontSize: 12, fontWeight: '800', color: THEME.indigo },
  audienceTag: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.navy,
    backgroundColor: THEME.indigoLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bubbleTitle: { fontSize: 15, fontWeight: '700', color: THEME.text },
  bubbleBody: { fontSize: 13, color: THEME.text, marginTop: 4, lineHeight: 19 },
  bubbleTime: { fontSize: 11, color: THEME.textMuted, marginTop: 8 },
  composerWrap: {
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderColor: THEME.border,
    padding: 10,
    gap: 8,
  },
  audienceRow: { flexDirection: 'row', gap: 6 },
  audPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: THEME.bg,
  },
  audPillActive: { backgroundColor: THEME.navy },
  audText: { fontSize: 11, fontWeight: '700', color: THEME.textMuted },
  audTextActive: { color: THEME.white },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#FAFAFC',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readOnlyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 12,
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderColor: THEME.border,
  },
  readOnlyText: { fontSize: 12, color: THEME.textMuted, fontWeight: '600' },
});
