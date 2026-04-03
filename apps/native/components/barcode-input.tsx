import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { useUITheme } from "@/lib/ui-theme";

type BarcodeInputProps = {
  label: string;
  hint: string;
  actionLabel: string;
  onSubmit: (code: string) => void;
  presets?: string[];
  pending?: boolean;
};

export function BarcodeInput({
  label,
  hint,
  actionLabel,
  onSubmit,
  presets = [],
  pending,
}: BarcodeInputProps) {
  const theme = useUITheme();
  const inputRef = useRef<TextInput>(null);
  const [value, setValue] = useState("");

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      inputRef.current?.focus();
    }, 200);

    return () => clearTimeout(timeoutId);
  }, []);

  function submit(code: string) {
    const nextCode = code.trim().toUpperCase();
    if (!nextCode || pending) {
      return;
    }
    onSubmit(nextCode);
    setValue("");
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text
          style={{
            color: theme.text,
            fontFamily: "Inter_800ExtraBold",
            fontSize: 22,
          }}
        >
          {label}
        </Text>
        <Text style={{ color: theme.textMuted, lineHeight: 22 }}>{hint}</Text>
      </View>

      <View
        style={{
          borderRadius: 24,
          borderCurve: "continuous",
          backgroundColor: theme.inputBg,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <TextInput
          ref={inputRef}
          accessibilityLabel={`${label} input`}
          value={value}
          onChangeText={setValue}
          onSubmitEditing={() => submit(value)}
          autoCapitalize="characters"
          autoCorrect={false}
          blurOnSubmit={false}
          returnKeyType="done"
          placeholder="Scan or enter barcode"
          placeholderTextColor={theme.textSoft}
          style={{
            color: theme.text,
            fontSize: 18,
            fontFamily: "Inter_700Bold",
            minHeight: 24,
          }}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={() => submit(value)}
        style={{
          borderRadius: 24,
          borderCurve: "continuous",
          backgroundColor: pending ? theme.accentMuted : theme.accent,
          paddingVertical: 16,
          alignItems: "center",
        }}
      >
        <Text
          style={{
            color: pending && !theme.isLight ? theme.accentText : "#FFFFFF",
            fontFamily: "Inter_800ExtraBold",
            fontSize: 16,
          }}
        >
          {actionLabel}
        </Text>
      </Pressable>

      {presets.length ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.textSoft }}>Tags</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {presets.map((preset) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={`Use preset tag ${preset}`}
                onPress={() => submit(preset)}
                style={{
                  borderRadius: 999,
                  borderCurve: "continuous",
                  backgroundColor: theme.accentMuted,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                }}
              >
                <Text
                  style={{
                    color: theme.accentText,
                    fontFamily: "Inter_700Bold",
                  }}
                >
                  {preset}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
