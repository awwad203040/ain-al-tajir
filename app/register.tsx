import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { AppHeader, PrimaryButton } from "@/components/app-ui";
import { ScreenContainer } from "@/components/screen-container";
import { getApiBaseUrl } from "@/constants/oauth";
import * as Auth from "@/lib/_core/auth";
import { useApp } from "@/lib/app-context";
import { haptic } from "@/lib/haptics";
import { saveFreeRegistrationDraft, validateFreeRegistration } from "@/lib/free-registration";
import { clearLocalAccountData, createLocalUserSession } from "@/lib/local-account";
import { trpc } from "@/lib/trpc";

export default function RegisterScreen() {
  const { isRTL } = useApp();
  const [form, setForm] = useState({ ownerName: "", contactPhone: "", ownerEmail: "", password: "" });
  const [starting, setStarting] = useState(false);
  const registerMutation = trpc.auth.register.useMutation();
  const fields = [
    { key: "ownerName", label: isRTL ? "اسم صاحب المتجر" : "Store owner name", icon: "person-outline", keyboard: "default", secure: false },
    { key: "contactPhone", label: isRTL ? "رقم الجوال" : "Mobile number", icon: "phone-iphone", keyboard: "phone-pad", secure: false },
    { key: "ownerEmail", label: isRTL ? "البريد الإلكتروني" : "Email address", icon: "alternate-email", keyboard: "email-address", secure: false },
    { key: "password", label: isRTL ? "كلمة المرور (8 أحرف على الأقل)" : "Password (min 8 characters)", icon: "lock-outline", keyboard: "default", secure: true },
  ] as const;

  const begin = async () => {
    const invalid = validateFreeRegistration(form);
    if (invalid) {
      const copy = invalid === "owner_name" ? (isRTL ? "أدخل اسمًا صحيحًا لصاحب المتجر." : "Enter a valid store-owner name.") : invalid === "owner_email" ? (isRTL ? "أدخل بريدًا إلكترونيًا صحيحًا." : "Enter a valid email address.") : (isRTL ? "أدخل رقم جوال صحيحًا." : "Enter a valid mobile number.");
      return Alert.alert(isRTL ? "تحقق من بياناتك" : "Check your details", copy);
    }
    if (form.password.length < 8) {
      return Alert.alert(
        isRTL ? "كلمة المرور قصيرة" : "Password too short",
        isRTL ? "أدخل كلمة مرور من 8 أحرف على الأقل." : "Enter a password of at least 8 characters.",
      );
    }

    setStarting(true);
    try {
      await saveFreeRegistrationDraft({
        ownerName: form.ownerName,
        contactPhone: form.contactPhone,
        ownerEmail: form.ownerEmail,
      });

      const hasBackendConfigured = Platform.OS === "web" || Boolean(getApiBaseUrl());
      if (hasBackendConfigured) {
        const result = await registerMutation.mutateAsync({
          name: form.ownerName.trim(),
          email: form.ownerEmail.trim().toLowerCase(),
          password: form.password,
        });
        await clearLocalAccountData();
        await saveFreeRegistrationDraft({
          ownerName: form.ownerName,
          contactPhone: form.contactPhone,
          ownerEmail: form.ownerEmail,
        });
        if (result.sessionToken) {
          await Auth.setSessionToken(result.sessionToken);
        }
        if (result.user) {
          await Auth.setUserInfo({
            id: result.user.id,
            openId: result.user.openId,
            name: result.user.name,
            email: result.user.email,
            loginMethod: result.user.loginMethod,
            lastSignedIn: new Date(result.user.lastSignedIn),
          });
        }
      } else {
        await createLocalUserSession({
          name: form.ownerName.trim(),
          email: form.ownerEmail.trim().toLowerCase(),
          phone: form.contactPhone.trim(),
          loginMethod: "local",
        });
      }

      haptic.success();
      router.replace("/onboarding" as never);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("already exists") || message.includes("CONFLICT")) {
        Alert.alert(
          isRTL ? "الحساب موجود مسبقاً" : "Account already exists",
          isRTL ? "هذا البريد الإلكتروني مسجّل بالفعل. يرجى تسجيل الدخول بدلاً من ذلك." : "This email is already registered. Please sign in instead.",
        );
      } else {
        Alert.alert(
          isRTL ? "تعذر إنشاء الحساب" : "Registration failed",
          isRTL ? "تعذر إكمال التسجيل حالياً. تحقق من الاتصال وأعد المحاولة." : "Could not complete registration right now. Check your connection and try again.",
        );
      }
    } finally { setStarting(false); }
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]} className="px-6">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <MaterialIcons name={isRTL ? "arrow-forward" : "arrow-back"} size={22} color="#14201F" />
          </Pressable>
          <AppHeader title={isRTL ? "سجّل للتجربة المجانية" : "Register for free use"} subtitle={isRTL ? "أنشئ حسابك بكلمة مرور آمنة، ثم أكمل بيانات المتجر لبدء 7 أيام مجانًا." : "Create your account with a secure password, then complete store details to start 7 days free."} />
          <View className="gap-4">
            {fields.map((field) => (
              <View key={field.key}>
                <Text className={`mb-2 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{field.label}</Text>
                <View style={styles.inputWrap}>
                  <MaterialIcons name={field.icon} size={20} color="#667A77" />
                  <TextInput
                    value={form[field.key]}
                    onChangeText={(value) => setForm((current) => ({ ...current, [field.key]: value }))}
                    autoCapitalize={field.key === "ownerEmail" || field.key === "password" ? "none" : "sentences"}
                    keyboardType={field.keyboard}
                    secureTextEntry={field.secure}
                    returnKeyType={field.key === "password" ? "done" : "next"}
                    style={[styles.input, isRTL ? styles.textRight : styles.textLeft]}
                  />
                </View>
              </View>
            ))}
          </View>
          <View className="mt-6 rounded-2xl bg-primary/10 p-4"><View className={`flex-row items-start gap-3 ${isRTL ? "flex-row-reverse" : ""}`}><MaterialIcons name="event-available" size={21} color="#0F766E" /><Text className={`flex-1 text-xs leading-5 text-muted ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "لن تُطلب بطاقة. تحفظ هذه البيانات مع ملف متجرك وتبدأ الفترة المجانية بعد إكمال الإعداد." : "No card is required. These details are saved with your store profile and free use starts after setup."}</Text></View></View>
          <View className="mt-7">
            <PrimaryButton label={starting || registerMutation.isPending ? (isRTL ? "جارٍ المتابعة…" : "Continuing…") : (isRTL ? "متابعة واستكمال إعداد المتجر" : "Continue to store setup")} onPress={() => void begin()} icon="arrow-forward" />
            <Pressable accessibilityRole="button" onPress={() => { haptic.light(); router.replace("/login"); }} style={styles.loginLink}><Text className="text-sm font-semibold text-primary">{isRTL ? "لديك حساب؟ تسجيل الدخول" : "Already have an account? Sign in"}</Text></Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 28, paddingTop: 12 },
  backButton: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderColor: "#DDE7E4",
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    marginBottom: 24,
    width: 44,
  },
  inputWrap: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 16, borderWidth: 1, flexDirection: "row", paddingHorizontal: 15 },
  input: { color: "#14201F", flex: 1, fontSize: 16, minHeight: 54, paddingHorizontal: 12 },
  textRight: { textAlign: "right" },
  textLeft: { textAlign: "left" },
  loginLink: { alignItems: "center", padding: 16 },
});
