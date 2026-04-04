import { useMutation, useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { useUITheme } from "@/lib/ui-theme";
import { queryClient, trpc } from "@/utils/trpc";

type ForumPost = {
  id: string;
  title: string;
  description: string;
  proofImageUrl: string | null;
  createdAt: string | Date;
  author: {
    id: string;
    name: string;
    role: "student" | "worker" | "admin";
  };
  replies: Array<{
    id: string;
    body: string;
    createdAt: string | Date;
    author: {
      id: string;
      name: string;
      role: "student" | "worker" | "admin";
    };
  }>;
};

function ActionButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const theme = useUITheme();

  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: 999,
        borderCurve: "continuous",
        alignSelf: "flex-start",
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: theme.accentMuted,
      }}
    >
      <Text
        style={{
          color: theme.accentText,
          fontFamily: "Inter_700Bold",
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function InputField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  const theme = useUITheme();

  return (
    <View
      style={{
        borderRadius: 22,
        borderCurve: "continuous",
        backgroundColor: theme.inputBg,
        paddingHorizontal: 16,
        paddingVertical: 14,
      }}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSoft}
        autoCapitalize="sentences"
        multiline
        numberOfLines={4}
        style={{
          color: theme.text,
          fontSize: 16,
          fontFamily: "Inter_700Bold",
          minHeight: 88,
          textAlignVertical: "top",
        }}
      />
    </View>
  );
}

function formatTimestamp(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ForumPostDetailScreen() {
  const theme = useUITheme();
  const demo = useDemoApp();
  const { data: session } = authClient.useSession();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;
  const params = useLocalSearchParams<{ postId?: string }>();
  const postId = typeof params.postId === "string" ? params.postId : "";
  const [replyBody, setReplyBody] = useState("");

  const forumQuery = useQuery(
    trpc.forumList.queryOptions(undefined, {
      enabled: isLive,
    }),
  );

  const livePost = (forumQuery.data ?? []).find((item) => item.id === postId) as ForumPost | undefined;
  const demoPost = useMemo<ForumPost | undefined>(() => {
    const post = demo.forumPosts.find((item) => item.id === postId);
    if (!post) {
      return undefined;
    }

    return {
      id: post.id,
      title: post.title,
      description: post.description,
      proofImageUrl: post.proofImageUrl,
      createdAt: post.createdAt,
      author: demo.users.find((user) => user.id === post.userId) ?? {
        id: post.userId,
        name: "Unknown user",
        role: "student",
      },
      replies: demo.forumReplies
        .filter((reply) => reply.postId === post.id)
        .map((reply) => ({
          id: reply.id,
          body: reply.body,
          createdAt: reply.createdAt,
          author: demo.users.find((user) => user.id === reply.userId) ?? {
            id: reply.userId,
            name: "Unknown user",
            role: "student",
          },
        })),
    };
  }, [demo.forumPosts, demo.forumReplies, demo.users, postId]);

  const post = isLive ? livePost : demoPost;

  const replyToPost = useMutation(
    trpc.forumReplyToPost.mutationOptions({
      onSuccess() {
        setReplyBody("");
        queryClient.invalidateQueries();
      },
    }),
  );

  function primeReply(targetName: string) {
    setReplyBody((current) => (current.trim().length ? current : `@${targetName} `));
  }

  function submitReply() {
    const body = replyBody.trim();
    if (!postId || body.length < 2) {
      return;
    }

    if (isLive) {
      replyToPost.mutate({ postId, body });
      return;
    }

    demo.replyToForumPost({ postId, body });
    setReplyBody("");
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenShell title="Thread" role={role}>
        {post ? (
          <>
            <GlassPanel className="p-5" style={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={{ color: theme.text, fontSize: 28, lineHeight: 32, fontFamily: "Inter_900Black" }}>
                  {post.title}
                </Text>
                <Text style={{ color: theme.textSoft }}>
                  {post.author.name} • {post.author.role} • {formatTimestamp(post.createdAt)}
                </Text>
              </View>

              <Text style={{ color: theme.textMuted, lineHeight: 24 }}>{post.description}</Text>

              {post.proofImageUrl ? (
                <Image
                  source={{ uri: post.proofImageUrl }}
                  style={{
                    width: "100%",
                    height: 320,
                    borderRadius: 28,
                    backgroundColor: theme.panelAlt,
                  }}
                />
              ) : null}

              <ActionButton label="Reply to post" onPress={() => primeReply(post.author.name)} />
            </GlassPanel>

            <GlassPanel className="p-5" style={{ gap: 12 }}>
              <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
                Add a reply
              </Text>
              <InputField value={replyBody} onChangeText={setReplyBody} placeholder="Write your reply here..." />
              <Pressable
                onPress={submitReply}
                style={{
                  borderRadius: 24,
                  borderCurve: "continuous",
                  alignItems: "center",
                  paddingVertical: 16,
                  backgroundColor: theme.accent,
                  opacity: replyToPost.isPending ? 0.7 : 1,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontFamily: "Inter_800ExtraBold", fontSize: 16 }}>
                  {replyToPost.isPending ? "Replying..." : "Post reply"}
                </Text>
              </Pressable>
            </GlassPanel>

            <GlassPanel className="p-5">
              <Text
                style={{
                  color: theme.text,
                  fontSize: 22,
                  fontFamily: "Inter_800ExtraBold",
                  marginBottom: 16,
                }}
              >
                Replies
              </Text>
              <View style={{ gap: 12 }}>
                {post.replies.length ? (
                  post.replies.map((reply) => (
                    <View
                      key={reply.id}
                      style={{
                        gap: 10,
                        borderRadius: 24,
                        borderCurve: "continuous",
                        backgroundColor: theme.panelAlt,
                        padding: 16,
                      }}
                    >
                      <View style={{ gap: 4 }}>
                        <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                          {reply.author.name} • {reply.author.role}
                        </Text>
                        <Text style={{ color: theme.textSoft }}>{formatTimestamp(reply.createdAt)}</Text>
                      </View>
                      <Text style={{ color: theme.textMuted, lineHeight: 22 }}>{reply.body}</Text>
                      <ActionButton label="Reply" onPress={() => primeReply(reply.author.name)} />
                    </View>
                  ))
                ) : (
                  <Text style={{ color: theme.textMuted }}>No replies yet.</Text>
                )}
              </View>
            </GlassPanel>
          </>
        ) : (
          <GlassPanel className="p-5">
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
              Thread not found
            </Text>
            <Text style={{ color: theme.textMuted, marginTop: 10, lineHeight: 22 }}>
              This post was removed or the link is invalid.
            </Text>
          </GlassPanel>
        )}
      </ScreenShell>
    </>
  );
}
