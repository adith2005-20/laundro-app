import { useMutation, useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";

import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { uploadForumImage } from "@/lib/forum-upload";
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
  disabled,
  loading,
  variant = "solid",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "solid" | "outline";
}) {
  const theme = useUITheme();

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={{
        borderRadius: 24,
        borderCurve: "continuous",
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 16,
        backgroundColor: variant === "solid" ? theme.accent : theme.panelAlt,
        opacity: disabled || loading ? 0.65 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator color={variant === "solid" ? "#FFFFFF" : theme.text} />
      ) : (
        <Text
          style={{
            color: variant === "solid" ? "#FFFFFF" : theme.text,
            fontFamily: "Inter_800ExtraBold",
            fontSize: 16,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const theme = useUITheme();

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.textSoft }}>{label}</Text>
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
          multiline={multiline}
          numberOfLines={multiline ? 4 : 1}
          style={{
            color: theme.text,
            fontSize: 16,
            fontFamily: "Inter_700Bold",
            minHeight: multiline ? 88 : undefined,
            textAlignVertical: multiline ? "top" : "center",
          }}
        />
      </View>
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

export default function ForumScreen() {
  const theme = useUITheme();
  const demo = useDemoApp();
  const { data: session } = authClient.useSession();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;

  const forumQuery = useQuery(
    trpc.forumList.queryOptions(undefined, {
      enabled: isLive,
    }),
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [selectedImagePreviewUrl, setSelectedImagePreviewUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const createPost = useMutation(
    trpc.forumCreatePost.mutationOptions({
      onSuccess() {
        setTitle("");
        setDescription("");
        setSelectedImageUrl(null);
        setSelectedImagePreviewUrl(null);
        queryClient.invalidateQueries();
      },
    }),
  );

  const createReply = useMutation(
    trpc.forumReplyToPost.mutationOptions({
      onSuccess() {
        queryClient.invalidateQueries();
      },
    }),
  );

  const posts = useMemo<ForumPost[]>(() => {
    if (isLive) {
      return (forumQuery.data ?? []) as ForumPost[];
    }

    return demo.forumPosts
      .map((post) => ({
        id: post.id,
        title: post.title,
        description: post.description,
        proofImageUrl: post.proofImageUrl,
        createdAt: post.createdAt,
        author: demo.users.find((user) => user.id === post.userId) ?? {
          id: post.userId,
          name: "Unknown user",
          role: "student" as const,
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
              role: "student" as const,
            },
          })),
      }))
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [demo.forumPosts, demo.forumReplies, demo.users, forumQuery.data, isLive]);

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 4],
      quality: 0.7,
      base64: true,
    });

    if (result.canceled || !result.assets?.length) {
      return;
    }

    const asset = result.assets[0];
    const previewUrl = asset.uri;

    if (!asset.base64) {
      throw new Error("Unable to read image data");
    }

    setUploadingImage(true);
    try {
      if (isLive) {
        const uploadedUrl = await uploadForumImage({
          base64: asset.base64,
          mimeType: asset.mimeType,
        });
        setSelectedImageUrl(uploadedUrl);
        setSelectedImagePreviewUrl(previewUrl);
      } else {
        const dataUrl = `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`;
        setSelectedImageUrl(dataUrl);
        setSelectedImagePreviewUrl(dataUrl);
      }
    } finally {
      setUploadingImage(false);
    }
  }

  function clearSelectedImage() {
    setSelectedImageUrl(null);
    setSelectedImagePreviewUrl(null);
  }

  function submitPost() {
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    if (trimmedTitle.length < 3 || trimmedDescription.length < 10) {
      return;
    }

    if (isLive) {
      createPost.mutate({
        title: trimmedTitle,
        description: trimmedDescription,
        proofImageUrl: selectedImageUrl,
      });
      return;
    }

    demo.createForumPost({
      title: trimmedTitle,
      description: trimmedDescription,
      proofImageUrl: selectedImageUrl,
    });
    setTitle("");
    setDescription("");
    clearSelectedImage();
  }

  function submitReply(postId: string) {
    const body = replyDrafts[postId]?.trim() ?? "";
    if (body.length < 2) {
      return;
    }

    if (isLive) {
      createReply.mutate(
        { postId, body },
        {
          onSuccess() {
            setReplyDrafts((current) => ({
              ...current,
              [postId]: "",
            }));
          },
        },
      );
      return;
    }

    demo.replyToForumPost({ postId, body });
    setReplyDrafts((current) => ({
      ...current,
      [postId]: "",
    }));
  }

  return (
    <ScreenShell title="Laundry forum" role={role}>
      <GlassPanel className="p-5" style={{ gap: 14 }}>
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
          Post extra cloth
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
          Upload a proof image and describe the extra cloth you received so the owner can reply in the thread.
        </Text>
        <InputField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="Extra blue sweatshirt received"
        />
        <InputField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="Mention color, size, brand tag, and when you received it."
          multiline
        />

        {selectedImagePreviewUrl ? (
          <View style={{ gap: 10 }}>
            <Image
              source={{ uri: selectedImagePreviewUrl }}
              style={{
                width: "100%",
                height: 220,
                borderRadius: 24,
                backgroundColor: theme.panelAlt,
              }}
            />
            <ActionButton label="Remove image" onPress={clearSelectedImage} variant="outline" />
          </View>
        ) : null}

        <ActionButton
          label={uploadingImage ? "Uploading image..." : "Choose image"}
          onPress={() => {
            void pickImage();
          }}
          loading={uploadingImage}
          variant="outline"
        />
        <ActionButton
          label={createPost.isPending ? "Posting..." : "Publish thread"}
          onPress={submitPost}
          loading={createPost.isPending}
          disabled={uploadingImage}
        />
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
          Community threads
        </Text>
        <View style={{ gap: 14 }}>
          {posts.length ? (
            posts.map((post) => (
              <View
                key={post.id}
                style={{
                  gap: 12,
                  borderRadius: 26,
                  borderCurve: "continuous",
                  backgroundColor: theme.panelAlt,
                  padding: 16,
                }}
              >
                <View style={{ gap: 4 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_800ExtraBold" }}>
                    {post.title}
                  </Text>
                  <Text style={{ color: theme.textSoft }}>
                    {post.author.name} • {post.author.role} • {formatTimestamp(post.createdAt)}
                  </Text>
                </View>

                <Text style={{ color: theme.textMuted, lineHeight: 22 }}>{post.description}</Text>

                {post.proofImageUrl ? (
                  <Image
                    source={{ uri: post.proofImageUrl }}
                    style={{
                      width: "100%",
                      height: 220,
                      borderRadius: 24,
                      backgroundColor: theme.panelBg,
                    }}
                  />
                ) : null}

                <View style={{ gap: 10 }}>
                  <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                    Replies ({post.replies.length})
                  </Text>

                  {post.replies.length ? (
                    post.replies.map((reply) => (
                      <View
                        key={reply.id}
                        style={{
                          borderRadius: 20,
                          borderCurve: "continuous",
                          backgroundColor: theme.panelBg,
                          padding: 14,
                          gap: 6,
                        }}
                      >
                        <Text style={{ color: theme.text, fontFamily: "Inter_700Bold" }}>
                          {reply.author.name} • {reply.author.role}
                        </Text>
                        <Text style={{ color: theme.textMuted, lineHeight: 21 }}>{reply.body}</Text>
                        <Text style={{ color: theme.textSoft }}>{formatTimestamp(reply.createdAt)}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={{ color: theme.textMuted }}>No replies yet.</Text>
                  )}
                </View>

                <View style={{ gap: 10 }}>
                  <InputField
                    label="Reply"
                    value={replyDrafts[post.id] ?? ""}
                    onChangeText={(value) =>
                      setReplyDrafts((current) => ({
                        ...current,
                        [post.id]: value,
                      }))
                    }
                    placeholder="Ask a question or claim the cloth."
                    multiline
                  />
                  <ActionButton
                    label={createReply.isPending ? "Replying..." : "Reply to thread"}
                    onPress={() => submitReply(post.id)}
                    loading={createReply.isPending}
                  />
                </View>
              </View>
            ))
          ) : (
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              No threads yet. The first student who gets an extra cloth should post it here.
            </Text>
          )}
        </View>
      </GlassPanel>
    </ScreenShell>
  );
}
