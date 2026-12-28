import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { PrimaryButton } from "@/components/app-ui";
import { ScreenContainer } from "@/components/screen-container";
import { useAuth } from "@/hooks/use-auth";
import * as Auth from "@/lib/_core/auth";
import { useApp } from "@/lib/app-context";
import { haptic } from "@/lib/haptics";
import { clearLocalAccountData, loginAsDemoUser } from "@/lib/local-account";
import { trpc } from "@/lib/trpc";

export default function LoginScreen() {
  const { t, isRTL, language, setLanguage } = useApp();
  const { isAuthenticated, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [starting, setStarting] = useState(false);
  const loginMutation = trpc.auth.login.useMutation();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    if (!loading && isAuthenticated) {
      try {
        router.replace("/auth/continue" as never);
      } catch {}
    }
  }, [isAuthenticated, loading]);

  const signIn = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail) || password.length < 1) {
      Alert.alert(
        isRTL ? "تحقق من بيانات الدخول" : "Check sign-in details",
        isRTL ? "أدخل البريد الإلكتروني وكلمة المرور المسجّلة للمتابعة." : "Enter your registered email and password to sign in.",
      );
      return;
    }

    setStarting(true);
    try {
      const result = await loginMutation.mutateAsync({
        email: normalizedEmail,
        password,
      });
      await clearLocalAccountData();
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
      haptic.success();
      router.replace("/auth/continue" as never);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const invalidCredentials = message.includes("Invalid email or password") || message.includes("UNAUTHORIZED");
      Alert.alert(
        isRTL ? "تعذر تسجيل الدخول" : "Sign-in failed",
        invalidCredentials
          ? (isRTL ? "البريد الإلكتروني أو كلمة المرور غير صحيحة." : "Incorrect email or password.")
          : (isRTL ? "تعذر الاتصال بالخادم حالياً. يمكنك المحاولة لاحقاً أو تجربة النسخة التجريبية (Demo)." : "Could not reach the server right now. Try again later or use Demo Mode."),
      );
    } finally {
      setStarting(false);
    }
  };

  const startDemo = async () => {
    setStarting(true);
    try {
      await loginAsDemoUser();
      haptic.success();
      router.replace("/(tabs)/dashboard" as never);
    } finally {
      setStarting(false);
    }
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]} className="px-6">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.loginContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View className={`mb-8 flex-row items-center justify-between ${isRTL ? "flex-row-reverse" : ""}`}>
            <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
              <Image source={require("@/assets/images/icon.png")} style={styles.logo} />
              <Text className="text-lg font-bold text-foreground">{t("appName")}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => { haptic.selection(); void setLanguage(language === "ar" ? "en" : "ar"); }} style={({ pressed }) => [styles.languageButton, pressed && styles.pressed]}>
              <MaterialIcons name="language" size={18} color="#0F766E" />
              <Text className="text-sm font-bold text-primary">{language === "ar" ? "EN" : "ع"}</Text>
            </Pressable>
          </View>

          <View className="mb-6">
            <Text className={`text-3xl font-bold leading-10 text-foreground ${isRTL ? "text-right" : "text-left"}`}>{t("welcome")}</Text>
            <Text className={`mt-3 text-base leading-7 text-muted ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "سجّل دخولك بحسابك لمتابعة متجرك، أو أنشئ حساباً جديداً وابدأ 7 أيام مجاناً." : "Sign in to manage your store, or register a new account and start 7 days free."}</Text>
          </View>

          <View className="mb-5 gap-3 rounded-3xl border border-border bg-surface p-5">
            <View>
              <Text className={`mb-2 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "البريد الإلكتروني" : "Email address"}</Text>
              <View style={styles.inputWrap}>
                <MaterialIcons name="alternate-email" size={20} color="#667A77" />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="name@example.com"
                  placeholderTextColor="#8AA09C"
                  returnKeyType="next"
                  style={[styles.input, isRTL ? styles.textRight : styles.textLeft]}
                />
              </View>
            </View>

            <View>
              <Text className={`mb-2 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "كلمة المرور" : "Password"}</Text>
              <View style={styles.inputWrap}>
                <MaterialIcons name="lock-outline" size={20} color="#667A77" />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  secureTextEntry
                  placeholder="••••••••"
                  placeholderTextColor="#8AA09C"
                  returnKeyType="done"
                  onSubmitEditing={() => void signIn()}
                  style={[styles.input, isRTL ? styles.textRight : styles.textLeft]}
                />
              </View>
            </View>
          </View>

          <View className="gap-3">
            <PrimaryButton label={starting || loginMutation.isPending ? (isRTL ? "جارٍ تسجيل الدخول…" : "Signing in…") : (isRTL ? "تسجيل الدخول والمتابعة" : "Sign in and continue")} onPress={() => void signIn()} icon="login" />
            <Pressable accessibilityRole="button" onPress={() => { haptic.light(); router.push("/register"); }} style={({ pressed }) => [styles.freeRegistrationButton, pressed && styles.pressed]}>
              <MaterialIcons name="person-add-alt-1" size={19} color="#0F766E" />
              <Text style={styles.freeRegistrationText}>{isRTL ? "تسجيل جديد — ابدأ 7 أيام مجانًا" : "New registration — start 7 days free"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void startDemo()} style={({ pressed }) => [styles.demoButton, pressed && styles.pressed]}>
              <MaterialIcons name="explore" size={19} color="#2D5A54" />
              <Text style={styles.demoButtonText}>{isRTL ? "الدخول السريع للنسخة التجريبية (Demo)" : "Quick access to Demo Mode"}</Text>
            </Pressable>
          </View>

          <View className="mt-7 rounded-2xl bg-primary/10 p-4">
            <View className={`flex-row items-start gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
              <MaterialIcons name="info-outline" color="#0F766E" size={21} />
              <Text className={`flex-1 text-xs leading-5 text-muted ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "لن تُطلب بطاقة أو تُنفذ أي عملية دفع عند بدء الفترة المجانية. تُفتح أدوات الحساب لمدة 7 أيام بعد حفظ بيانات التاجر والمتجر." : "No card is requested and no charge is made when free use starts. Account tools open for 7 days after merchant and store details are saved."}</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  loginContent: { flexGrow: 1, justifyContent: "center", paddingBottom: 24, paddingTop: 16 },
  logo: { borderRadius: 14, height: 44, width: 44 },
  languageButton: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingVertical: 9 },
  inputWrap: { alignItems: "center", backgroundColor: "#F8FAF9", borderColor: "#DDE7E4", borderRadius: 14, borderWidth: 1, flexDirection: "row", paddingHorizontal: 14 },
  input: { color: "#14201F", flex: 1, fontSize: 15, minHeight: 48, paddingHorizontal: 10 },
  textRight: { textAlign: "right" },
  textLeft: { textAlign: "left" },
  freeRegistrationButton: { alignItems: "center", backgroundColor: "#E4F5F1", borderColor: "#9FCAC2", borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 50 },
  freeRegistrationText: { color: "#0F766E", fontSize: 14, fontWeight: "800" },
  demoButton: { alignItems: "center", backgroundColor: "#F0F5F4", borderColor: "#C8DCD8", borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  demoButtonText: { color: "#2D5A54", fontSize: 13, fontWeight: "700" },
  pressed: { opacity: 0.72 },
});
