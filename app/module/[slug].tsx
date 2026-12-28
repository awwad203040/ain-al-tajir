import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useEffect, useState } from "react";

import { AppHeader, PrimaryButton, StatusPill } from "@/components/app-ui";
import { ScreenContainer } from "@/components/screen-container";
import { SubscriptionGuard } from "@/components/subscription-guard";
import { SubscriptionPanel } from "@/components/subscription-panel";
import { StoreIntegrationsPanel } from "@/components/store-integrations-panel";
import { useApp } from "@/lib/app-context";
import { branchPerformance, moduleContent, type ModuleSlug } from "@/lib/demo-data";
import { haptic } from "@/lib/haptics";
import { isOfflineLocalUser } from "@/lib/local-account";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { clearTrialReminderSchedule, getTrialReminderPreference, scheduleTrialReminders, setTrialReminderPreference } from "@/lib/trial-notifications";

const ACTIVITY: Record<ModuleSlug, { ar: string; en: string; metaAr: string; metaEn: string; status: "success" | "warning" | "error" | "primary" }[]> = {
  purchases: [
    { ar: "طلب شراء #PO-1042", en: "Purchase order #PO-1042", metaAr: "12 منتجًا • بانتظار الاعتماد", metaEn: "12 products • Awaiting approval", status: "warning" },
    { ar: "طلب شراء #PO-1038", en: "Purchase order #PO-1038", metaAr: "تم الاستلام اليوم", metaEn: "Received today", status: "success" },
  ],
  suppliers: [
    { ar: "شركة إمداد الخليج", en: "Gulf Supply Co.", metaAr: "التزام 96% • توريد 3 أيام", metaEn: "96% reliability • 3-day lead time", status: "success" },
    { ar: "مورد المشروبات المتحدة", en: "United Beverages Supplier", metaAr: "ارتفعت الأسعار 9%", metaEn: "Prices increased 9%", status: "error" },
  ],
  branches: branchPerformance.map((branch) => ({ ar: branch.name.ar, en: branch.name.en, metaAr: `${branch.sales} ر.س • ${branch.delta}`, metaEn: `SAR ${branch.sales} • ${branch.delta}`, status: branch.delta.startsWith("-") ? "error" : "success" })),
  integrations: [
    { ar: "سلة", en: "Salla", metaAr: "متصل • تمت المزامنة قبل 8 دقائق", metaEn: "Connected • Synced 8 min ago", status: "success" },
    { ar: "ملف المخزون", en: "Inventory file", metaAr: "يحتاج إلى تحديث", metaEn: "Update required", status: "warning" },
    { ar: "زد", en: "Zid", metaAr: "غير متصل", metaEn: "Not connected", status: "primary" },
  ],
  notifications: [
    { ar: "مخزون القهوة العربية منخفض", en: "Arabic coffee stock is low", metaAr: "سينفد خلال 3 أيام", metaEn: "Expected to run out in 3 days", status: "error" },
    { ar: "فشلت مزامنة ملف المخزون", en: "Inventory file sync failed", metaAr: "نحتاج إلى إعادة الاتصال بالمصدر", metaEn: "The source needs to be reconnected", status: "warning" },
  ],
  tasks: [],
  reports: [
    { ar: "تقرير المبيعات الأسبوعي", en: "Weekly sales report", metaAr: "PDF • تم إنشاؤه اليوم", metaEn: "PDF • Created today", status: "success" },
    { ar: "تقرير مخزون الفروع", en: "Branch inventory report", metaAr: "Excel • آخر 30 يومًا", metaEn: "Excel • Last 30 days", status: "primary" },
  ],
  employees: [
    { ar: "خالد العتيبي", en: "Khalid Alotaibi", metaAr: "مالك المتجر • وصول كامل", metaEn: "Store owner • Full access", status: "success" },
    { ar: "نورة السالم", en: "Noura Alsalem", metaAr: "مديرة فرع الرياض", metaEn: "Riyadh branch manager", status: "primary" },
  ],
  settings: [],
  subscription: [
    { ar: "استخدام الذكاء الاصطناعي", en: "AI usage", metaAr: "680 من 1,000 تحليل", metaEn: "680 of 1,000 analyses", status: "warning" },
    { ar: "مصادر البيانات", en: "Data sources", metaAr: "2 من 5 تكاملات", metaEn: "2 of 5 integrations", status: "success" },
  ],
  admin: [
    { ar: "مزامنات تحتاج مراجعة", en: "Syncs needing review", metaAr: "11 خطأ خلال آخر 24 ساعة", metaEn: "11 errors in the last 24 hours", status: "error" },
    { ar: "استخدام الذكاء الاصطناعي", en: "AI usage", metaAr: "18,420 طلبًا هذا الشهر", metaEn: "18,420 requests this month", status: "primary" },
  ],
};

export default function ModuleScreen() {
  const { slug: rawSlug } = useLocalSearchParams<{ slug: string }>();
  const slug = (rawSlug && rawSlug in moduleContent ? rawSlug : "notifications") as ModuleSlug;
  if (slug === "purchases") return <Redirect href="/procurement" />;
  if (slug === "suppliers") return <Redirect href="/procurement?tab=suppliers" />;
  if (slug === "branches") return <Redirect href="/branch-transfers" />;
  if (slug === "subscription") return <ModuleScreenContent slug={slug} />;
  return <SubscriptionGuard><ModuleScreenContent slug={slug} /></SubscriptionGuard>;
}

function ModuleScreenContent({ slug }: { slug: ModuleSlug }) {
  const { t, isRTL, language, setLanguage, tasks, toggleTask } = useApp();
  const { user, isAuthenticated, logout } = useAuth();
  const isOfflineSession = isOfflineLocalUser(user);
  const account = trpc.access.status.useQuery(undefined, { enabled: slug === "settings" && isAuthenticated && !isOfflineSession, retry: false, staleTime: 30_000 });
  const changePasswordMutation = trpc.auth.changePassword.useMutation();
  const [trialRemindersEnabled, setTrialRemindersEnabled] = useState(true);
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const module = moduleContent[slug];
  const activities = ACTIVITY[slug];

  useEffect(() => {
    if (slug === "settings") void getTrialReminderPreference().then(setTrialRemindersEnabled);
  }, [slug]);

  const changeTrialReminderPreference = async (enabled: boolean) => {
    setTrialRemindersEnabled(enabled);
    await setTrialReminderPreference(enabled);
    if (enabled && account.data?.access.kind === "trial" && account.data.profile?.trialEndsAt) {
      await scheduleTrialReminders(account.data.profile.trialEndsAt, language);
    } else if (!enabled) {
      await clearTrialReminderSchedule();
    }
  };

  const performLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      haptic.success();
      router.replace("/login" as never);
    } finally {
      setSigningOut(false);
    }
  };

  const confirmLogout = () => {
    haptic.light();
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm(isRTL ? "هل تريد تسجيل الخروج من حسابك الحالي؟" : "Do you want to sign out of your current account?")) {
        void performLogout();
      }
      return;
    }
    Alert.alert(
      isRTL ? "تسجيل الخروج" : "Sign out",
      isRTL ? "هل تريد تسجيل الخروج والعودة إلى شاشة الدخول؟" : "Do you want to sign out and return to the sign-in screen?",
      [
        { text: isRTL ? "إلغاء" : "Cancel", style: "cancel" },
        { text: isRTL ? "تسجيل الخروج" : "Sign out", style: "destructive", onPress: () => void performLogout() },
      ],
    );
  };

  const submitPasswordChange = async () => {
    if (!currentPassword || newPassword.length < 8) {
      Alert.alert(
        isRTL ? "تحقق من كلمة المرور" : "Check password",
        isRTL ? "أدخل كلمة المرور الحالية وكلمة مرور جديدة من 8 أحرف على الأقل." : "Enter your current password and a new password of at least 8 characters.",
      );
      return;
    }
    try {
      await changePasswordMutation.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordFormOpen(false);
      haptic.success();
      Alert.alert(isRTL ? "تم التحديث" : "Updated", isRTL ? "تم تغيير كلمة المرور بنجاح." : "Your password was updated successfully.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      Alert.alert(
        isRTL ? "تعذر تغيير كلمة المرور" : "Password update failed",
        message.includes("incorrect")
          ? (isRTL ? "كلمة المرور الحالية غير صحيحة." : "The current password is incorrect.")
          : (isRTL ? "تعذر تحديث كلمة المرور حالياً. حاول مرة أخرى." : "Could not update the password right now. Please try again."),
      );
    }
  };

  const showConfirm = (title: string) => {
    haptic.light();
    Alert.alert(title, isRTL ? "تم تسجيل الطلب للمراجعة. لن ينفذ أي إجراء حساس دون تأكيدك." : "The request is ready for review. No sensitive action will run without your confirmation.");
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]} className="px-4">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><MaterialIcons name={isRTL ? "arrow-forward" : "arrow-back"} size={22} color="#14201F" /></Pressable>
        <AppHeader title={module.title[language]} subtitle={module.subtitle[language]} />

        {slug !== "subscription" && module.stats.length ? (
          <View className="mb-6 flex-row flex-wrap justify-between gap-y-3">
            {module.stats.map((stat) => (
              <View key={stat.label.ar} style={styles.statCard}>
                <Text className={`text-xs leading-5 text-muted ${isRTL ? "text-right" : "text-left"}`}>{stat.label[language]}</Text>
                <Text className={`mt-2 text-xl font-bold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{stat.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {slug === "settings" ? (
          <View className="gap-4">
            <View className="rounded-3xl border border-border bg-surface p-4">
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <View className="h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
                  <MaterialIcons name={isOfflineSession ? "explore" : "verified-user"} size={24} color="#0F766E" />
                </View>
                <View className="flex-1">
                  <Text className={`text-base font-bold text-foreground ${isRTL ? "text-right" : "text-left"}`}>
                    {user?.name || (isRTL ? "حساب التاجر" : "Merchant account")}
                  </Text>
                  <Text className={`mt-0.5 text-xs text-muted ${isRTL ? "text-right" : "text-left"}`}>
                    {user?.email || (isRTL ? "بدون بريد مسجّل" : "No email linked")}
                  </Text>
                </View>
                <StatusPill
                  label={isOfflineSession ? (isRTL ? "تجريبي" : "Demo") : (isRTL ? "مسجّل" : "Active")}
                  tone={isOfflineSession ? "warning" : "success"}
                />
              </View>
            </View>

            <View className="rounded-3xl border border-border bg-surface p-4">
              <Text className={`mb-3 text-sm font-bold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{t("language")}</Text>
              <View className={`flex-row gap-2 ${isRTL ? "flex-row-reverse" : ""}`}>
                {(["ar", "en"] as const).map((item) => (
                  <Pressable key={item} onPress={() => void setLanguage(item)} style={[styles.languageChoice, language === item && styles.languageChoiceActive]}>
                    <Text className={`text-sm font-bold ${language === item ? "text-white" : "text-foreground"}`}>{item === "ar" ? t("arabic") : t("english")}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View className="rounded-3xl border border-border bg-surface p-4">
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <MaterialIcons name="notifications-active" size={22} color="#0F766E" />
                <View className="flex-1">
                  <Text className={`text-sm font-bold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "تذكيرات انتهاء التجربة" : "Trial expiry reminders"}</Text>
                  <Text className={`mt-1 text-xs leading-5 text-muted ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "تنبيه قبل 3 أيام وقبل يوم من انتهاء الفترة المجانية." : "Get reminders 3 days and 1 day before the free period ends."}</Text>
                </View>
                <Switch accessibilityLabel={isRTL ? "تفعيل تذكيرات انتهاء التجربة" : "Enable trial expiry reminders"} value={trialRemindersEnabled} onValueChange={(value) => void changeTrialReminderPreference(value)} trackColor={{ false: "#CBD8D5", true: "#9FCAC2" }} thumbColor={trialRemindersEnabled ? "#0F766E" : "#F4F7F6"} />
              </View>
            </View>

            <Pressable accessibilityRole="button" onPress={() => router.push("/notifications" as never)} style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}>
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <MaterialIcons name="notifications-none" size={22} color="#0F766E" />
                <Text className={`flex-1 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "إعدادات التنبيهات" : "Alert preferences"}</Text>
                <MaterialIcons name={isRTL ? "chevron-left" : "chevron-right"} size={21} color="#8AA09C" />
              </View>
            </Pressable>

            <Pressable accessibilityRole="button" onPress={() => router.push("/module/subscription" as never)} style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}>
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <MaterialIcons name="workspace-premium" size={22} color="#0F766E" />
                <Text className={`flex-1 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "الاشتراك والفواتير" : "Subscription & billing"}</Text>
                <MaterialIcons name={isRTL ? "chevron-left" : "chevron-right"} size={21} color="#8AA09C" />
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (isOfflineSession) {
                  Alert.alert(
                    isRTL ? "الوضع التجريبي" : "Demo Mode",
                    isRTL ? "تغيير كلمة المرور متاح للحسابات المسجّلة. سجّل الخروج ثم أنشئ حساباً جديداً." : "Password changes are available for registered accounts. Sign out to register a real account.",
                  );
                  return;
                }
                setPasswordFormOpen((open) => !open);
              }}
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
            >
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <MaterialIcons name="shield" size={22} color="#0F766E" />
                <Text className={`flex-1 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "الأمان وتغيير كلمة المرور" : "Security & change password"}</Text>
                <MaterialIcons name={passwordFormOpen ? "expand-less" : (isRTL ? "chevron-left" : "chevron-right")} size={21} color="#8AA09C" />
              </View>
            </Pressable>

            {passwordFormOpen && !isOfflineSession ? (
              <View className="gap-3 rounded-3xl border border-border bg-surface p-4">
                <TextInput
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={isRTL ? "كلمة المرور الحالية" : "Current password"}
                  placeholderTextColor="#8AA09C"
                  style={[styles.passwordInput, isRTL ? styles.textRight : styles.textLeft]}
                />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={isRTL ? "كلمة المرور الجديدة (8 أحرف على الأقل)" : "New password (min 8 chars)"}
                  placeholderTextColor="#8AA09C"
                  style={[styles.passwordInput, isRTL ? styles.textRight : styles.textLeft]}
                />
                <PrimaryButton
                  label={changePasswordMutation.isPending ? (isRTL ? "جارٍ الحفظ…" : "Saving…") : (isRTL ? "تحديث كلمة المرور" : "Update password")}
                  icon="lock-reset"
                  onPress={() => void submitPasswordChange()}
                />
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => Alert.alert(isRTL ? "العملة والضريبة" : "Currency & VAT", isRTL ? "العملة المعتمدة: الريال السعودي (SAR — ر.س)\nضريبة القيمة المضافة الافتراضية: 15%" : "Default currency: Saudi Riyal (SAR)\nDefault VAT rate: 15%")}
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
            >
              <View className={`flex-row items-center gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                <MaterialIcons name="currency-exchange" size={22} color="#0F766E" />
                <Text className={`flex-1 text-sm font-semibold text-foreground ${isRTL ? "text-right" : "text-left"}`}>{isRTL ? "العملة والضريبة (ر.س • 15%)" : "Currency & tax (SAR • 15%)"}</Text>
                <MaterialIcons name={isRTL ? "chevron-left" : "chevron-right"} size={21} color="#8AA09C" />
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={signingOut}
              onPress={confirmLogout}
              style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}
            >
              <MaterialIcons name="logout" size={20} color="#C73737" />
              <Text style={styles.logoutText}>
                {signingOut ? (isRTL ? "جارٍ تسجيل الخروج…" : "Signing out…") : (isRTL ? "تسجيل الخروج" : "Sign out")}
              </Text>
            </Pressable>
          </View>
        ) : slug === "tasks" ? (
          <View className="gap-3">
            {tasks.map((task) => (
              <Pressable key={task.id} onPress={() => toggleTask(task.id)} style={({ pressed }) => [styles.activityCard, pressed && styles.pressed]}>
                <View className={`flex-row items-start gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                  <MaterialIcons name={task.completed ? "check-circle" : "radio-button-unchecked"} size={24} color={task.completed ? "#16855B" : "#D97706"} />
                  <View className="flex-1"><Text className={`text-sm font-bold leading-6 ${task.completed ? "text-muted line-through" : "text-foreground"} ${isRTL ? "text-right" : "text-left"}`}>{task.id === "task-1" ? (isRTL ? "مراجعة فرق المخزون في فرع الرياض" : "Review Riyadh branch stock variance") : task.id === "task-2" ? (isRTL ? "اعتماد طلب إعادة المخزون" : "Approve inventory replenishment order") : task.title}</Text><Text className={`mt-1 text-xs text-muted ${isRTL ? "text-right" : "text-left"}`}>{task.dueLabel}</Text></View>
                </View>
              </Pressable>
            ))}
          </View>
        ) : slug === "subscription" ? (
          <SubscriptionPanel />
        ) : slug === "integrations" ? (
          <StoreIntegrationsPanel />
        ) : (
          <View className="gap-3">
            {activities.map((activity) => (
              <Pressable key={activity.ar} style={({ pressed }) => [styles.activityCard, pressed && styles.pressed]}>
                <View className={`flex-row items-start gap-3 ${isRTL ? "flex-row-reverse" : ""}`}>
                  <View className="h-11 w-11 items-center justify-center rounded-2xl bg-background"><MaterialIcons name={module.icon} size={21} color="#0F766E" /></View>
                  <View className="flex-1"><Text className={`text-sm font-bold leading-6 text-foreground ${isRTL ? "text-right" : "text-left"}`}>{language === "ar" ? activity.ar : activity.en}</Text><Text className={`mt-1 text-xs leading-5 text-muted ${isRTL ? "text-right" : "text-left"}`}>{language === "ar" ? activity.metaAr : activity.metaEn}</Text></View>
                  <StatusPill label={activity.status === "success" ? (isRTL ? "طبيعي" : "Normal") : activity.status === "error" ? t("high") : activity.status === "warning" ? t("medium") : t("open")} tone={activity.status} />
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {slug === "purchases" ? <View className="mt-5"><PrimaryButton label={isRTL ? "إنشاء أمر شراء مقترح" : "Create suggested purchase order"} icon="add-shopping-cart" onPress={() => showConfirm(isRTL ? "أمر شراء مقترح" : "Suggested purchase order")} /></View> : null}
        {slug === "reports" ? <View className="mt-5"><PrimaryButton label={isRTL ? "طلب تصدير جديد" : "Request new export"} icon="download" onPress={() => showConfirm(isRTL ? "طلب تصدير" : "Export request")} /></View> : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 28, paddingTop: 12 },
  backButton: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 14, borderWidth: 1, height: 44, justifyContent: "center", marginBottom: 22, width: 44 },
  statCard: { backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 19, borderWidth: 1, minHeight: 102, padding: 14, width: "48.5%" },
  activityCard: { backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 20, borderWidth: 1, padding: 15 },
  settingRow: { backgroundColor: "#FFFFFF", borderColor: "#DDE7E4", borderRadius: 18, borderWidth: 1, padding: 16 },
  languageChoice: { alignItems: "center", backgroundColor: "#F4F7F6", borderRadius: 14, flex: 1, justifyContent: "center", minHeight: 46 },
  languageChoiceActive: { backgroundColor: "#0F766E" },
  passwordInput: { backgroundColor: "#F8FAF9", borderColor: "#DDE7E4", borderRadius: 14, borderWidth: 1, color: "#14201F", fontSize: 15, minHeight: 48, paddingHorizontal: 14 },
  textRight: { textAlign: "right" },
  textLeft: { textAlign: "left" },
  logoutButton: { alignItems: "center", backgroundColor: "#FDECEC", borderColor: "#F3C1C1", borderRadius: 18, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "center", marginTop: 6, minHeight: 52 },
  logoutText: { color: "#C73737", fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.72 },
});
