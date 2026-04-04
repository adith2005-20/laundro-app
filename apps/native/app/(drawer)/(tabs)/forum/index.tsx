import { useMutation, useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { router, type Href } from "expo-router";
import { useToast } from "heroui-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";

import { LoadingPanel } from "@/components/app-primitives";
import { GlassPanel } from "@/components/glass-panel";
import { ScreenShell } from "@/components/screen-shell";
import { SignedOutState } from "@/components/signed-out-state";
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

export default function ForumFeedScreen() {
  const theme = useUITheme();
  const sessionState = authClient.useSession();
  const session = sessionState.data;
  const isSessionPending = sessionState.isPending;
  const { toast } = useToast();
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? "student";

  const forumQuery = useQuery(
    trpc.forumList.queryOptions(undefined, {
      enabled: !!session?.user,
    }),
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [selectedImagePreviewUrl, setSelectedImagePreviewUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const createPost = useMutation(
    trpc.forumCreatePost.mutationOptions({
      async onSuccess() {
        setTitle("");
        setDescription("");
        setSelectedImageUrl(null);
        setSelectedImagePreviewUrl(null);
        await queryClient.invalidateQueries(trpc.forumList.queryFilter());
        await forumQuery.refetch();
        toast.show({
          variant: "success",
          label: "Thread published",
          duration: 3000,
        });
      },
      onError(error) {
        toast.show({
          variant: "danger",
          label: error.message || "Unable to publish thread",
          duration: 3000,
        });
      },
    }),
  );

  const posts = useMemo<ForumPost[]>(() => ((forumQuery.data ?? []) as ForumPost[]), [forumQuery.data]);

  if (isSessionPending) {
    return (
      <ScreenShell title="Forum" role="student">
        <LoadingPanel title="Loading forum" message="Checking your session and fetching the latest threads." />
      </ScreenShell>
    );
  }

  if (!session?.user) {
    return (
      <ScreenShell title="Forum" role="student">
        <SignedOutState title="Sign in to view the forum" />
      </ScreenShell>
    );
  }

  if (forumQuery.isLoading) {
    return (
      <ScreenShell title="Forum" role={role}>
        <LoadingPanel title="Loading forum" message="Fetching the latest published threads." />
      </ScreenShell>
    );
  }

  async function pickImage() {
    await openMediaPicker("library");
  }

  async function clickImage() {
    await openMediaPicker("camera");
  }

  async function openMediaPicker(source: "library" | "camera") {
    try {
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [4, 4],
            quality: 0.7,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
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
        const uploadedUrl = await uploadForumImage({
          base64: asset.base64,
          mimeType: asset.mimeType,
          fileName: asset.fileName ?? undefined,
        });
        setSelectedImageUrl(uploadedUrl);
        setSelectedImagePreviewUrl(previewUrl);
      } finally {
        setUploadingImage(false);
      }
    } catch (error) {
      setUploadingImage(false);
      toast.show({
        variant: "danger",
        label: error instanceof Error ? error.message : "Unable to upload image",
        duration: 3000,
      });
    }
  }

  function clearSelectedImage() {
    setSelectedImageUrl(null);
    setSelectedImagePreviewUrl(null);
  }

  function submitPost() {
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    if (trimmedTitle.length < 3) {
      toast.show({
        variant: "danger",
        label: "Title must be at least 3 characters",
        duration: 3000,
      });
      return;
    }

    if (trimmedDescription.length < 10) {
      toast.show({
        variant: "danger",
        label: "Description must be at least 10 characters",
        duration: 3000,
      });
      return;
    }

    if (uploadingImage) {
      toast.show({
        variant: "warning",
        label: "Wait for the image upload to finish",
        duration: 3000,
      });
      return;
    }

    createPost.mutate({
      title: trimmedTitle,
      description: trimmedDescription,
      proofImageUrl: selectedImageUrl,
    });
  }

  return (
    <ScreenShell title="Forum" role={role}>
      <GlassPanel className="p-5" style={{ gap: 14 }}>
        <Text style={{ color: theme.text, fontSize: 22, fontFamily: "Inter_800ExtraBold" }}>
          New thread
        </Text>
        <InputField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="Extra blue sweatshirt received"
        />
        <InputField
          label="Body"
          value={description}
          onChangeText={setDescription}
          placeholder="Mention tag, item details, and pickup context."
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

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <ActionButton
              label={uploadingImage ? "Uploading..." : "Choose image"}
              onPress={() => {
                void pickImage();
              }}
              loading={uploadingImage}
              variant="outline"
            />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton
              label={uploadingImage ? "Uploading..." : "Click image"}
              onPress={() => {
                void clickImage();
              }}
              loading={uploadingImage}
              variant="outline"
            />
          </View>
        </View>
        <ActionButton
          label={createPost.isPending ? "Posting..." : "Publish thread"}
          onPress={submitPost}
          loading={createPost.isPending}
          disabled={uploadingImage}
        />
        {createPost.isPending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ActivityIndicator color={theme.accent} />
            <Text style={{ color: theme.textMuted, fontFamily: "Inter_700Bold" }}>
              Publishing thread...
            </Text>
          </View>
        ) : null}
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
          Threads
        </Text>
        {forumQuery.isRefetching ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <ActivityIndicator color={theme.accent} />
            <Text style={{ color: theme.textMuted, fontFamily: "Inter_700Bold" }}>
              Refreshing threads...
            </Text>
          </View>
        ) : null}
        <View style={{ gap: 14 }}>
          {posts.length ? (
            posts.map((post) => (
              <Pressable
                key={post.id}
                onPress={() =>
                  router.push({
                    pathname: "/(drawer)/(tabs)/forum/[postId]",
                    params: { postId: post.id },
                  } as unknown as Href)
                }
                style={{
                  borderRadius: 28,
                  borderCurve: "continuous",
                  overflow: "hidden",
                  backgroundColor: theme.panelAlt,
                }}
              >
                {post.proofImageUrl ? (
                  <Image
                    source={{ uri: post.proofImageUrl }}
                    style={{
                      width: "100%",
                      height: 220,
                      backgroundColor: theme.panelBg,
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: "100%",
                      height: 220,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.panelBg,
                    }}
                  >
                    <Text style={{ color: theme.textSoft }}>No image</Text>
                  </View>
                )}
                <View style={{ padding: 16 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontFamily: "Inter_800ExtraBold" }}>
                    {post.title}
                  </Text>
                </View>
              </Pressable>
            ))
          ) : (
            <Text style={{ color: theme.textMuted, lineHeight: 22 }}>
              No threads yet. Post the first extra cloth image here.
            </Text>
          )}
        </View>
      </GlassPanel>
    </ScreenShell>
  );
}
