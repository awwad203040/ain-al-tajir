import "@/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { Platform, Pressable, Text, View } from "react-native";
import "@/lib/_core/nativewind-pressable";
import { ThemeProvider } from "@/lib/theme-provider";
import { AppProvider, useApp } from "@/lib/app-context";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import type { EdgeInsets, Rect } from "react-native-safe-area-context";

import { trpc, createTRPCClient } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { isOfflineLocalUser } from "@/lib/local-account";
import { clearTrialReminderSchedule, getTrialReminderPreference, scheduleTrialReminders } from "@/lib/trial-notifications";

import * as SplashScreen from "expo-splash-screen";

// Allow native splash screen to auto-hide as soon as the first frame renders
SplashScreen.hideAsync().catch(() => {});

const DEFAULT_WEB_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_WEB_FRAME: Rect = { x: 0, y: 0, width: 0, height: 0 };

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
} catch {}

export const unstable_settings = {
  initialRouteName: "index",
};

function AppReadyGate({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return <>{children}</>;
}

function BranchNotificationObserver() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    try {
      const openBranchReceipt = (response: Notifications.NotificationResponse | null) => {
        try {
          const route = response?.notification?.request?.content?.data?.route;
          if (route === "/branch-transfers") router.push("/branch-transfers" as never);
          if (route === "/inventory-operations") router.push("/inventory-operations" as never);
        } catch {}
      };
      void Notifications.getLastNotificationResponseAsync().then(openBranchReceipt).catch(() => undefined);
      const subscription = Notifications.addNotificationResponseReceivedListener(openBranchReceipt);
      return () => subscription.remove();
    } catch {}
  }, []);
  return null;
}

function TrialReminderObserver() {
  const { user, isAuthenticated } = useAuth();
  const isOfflineSession = isOfflineLocalUser(user);
  const { language } = useApp();
  const account = trpc.access.status.useQuery(undefined, { enabled: Boolean(isAuthenticated) && !isOfflineSession, retry: false, staleTime: 30_000 });

  useEffect(() => {
    if (Platform.OS === "web" || !isAuthenticated || isOfflineSession || account.isLoading) return;
    void (async () => {
      try {
        const enabled = await getTrialReminderPreference();
        if (enabled && account.data?.access?.kind === "trial" && account.data?.profile?.trialEndsAt) {
          await scheduleTrialReminders(account.data.profile.trialEndsAt, language);
        } else if (!enabled || account.data?.access?.kind === "paid" || account.data?.access?.kind === "subscription") {
          await clearTrialReminderSchedule();
        }
      } catch {}
    })();
  }, [account.data?.access?.kind, account.data?.profile?.trialEndsAt, account.isLoading, isAuthenticated, isOfflineSession, language]);
  return null;
}

export default function RootLayout() {
  const initialInsets = initialWindowMetrics?.insets ?? DEFAULT_WEB_INSETS;
  const initialFrame = initialWindowMetrics?.frame ?? DEFAULT_WEB_FRAME;

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Create clients once and reuse them
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Disable automatic refetching on window focus for mobile
            refetchOnWindowFocus: false,
            // Retry failed requests once
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() => createTRPCClient());

  // Ensure minimum padding for top and bottom on mobile
  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? { insets: initialInsets, frame: initialFrame };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top: Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, [initialInsets, initialFrame]);

  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <trpc.Provider client={trpcClient} queryClient={queryClient}>
        <QueryClientProvider client={queryClient}>
          {/* Default to hiding native headers so raw route segments don't appear (e.g. "(tabs)", "products/[id]"). */}
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="auth/continue" />
            <Stack.Screen name="register" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="assistant" />
            <Stack.Screen name="price-scout" />
            <Stack.Screen name="channel-fees" />
            <Stack.Screen name="margin-target" />
            <Stack.Screen name="pricing-decisions" />
            <Stack.Screen name="procurement" />
            <Stack.Screen name="inventory-operations" />
            <Stack.Screen name="replenishment-history" />
            <Stack.Screen name="replenishment-history/[requestId]" />
            <Stack.Screen name="replenishment-variance" />
            <Stack.Screen name="branch-transfers" />
            <Stack.Screen name="scan-barcode" />
            <Stack.Screen name="insight/[id]" />
            <Stack.Screen name="module/[slug]" />
            <Stack.Screen name="subscription/success" />
            <Stack.Screen name="subscription/cancel" />
            <Stack.Screen name="legal/[document]" />
          </Stack>
          <BranchNotificationObserver />
          <TrialReminderObserver />
          <StatusBar style="auto" />
        </QueryClientProvider>
      </trpc.Provider>
    </GestureHandlerRootView>
  );

  return (
    <ThemeProvider>
      <AppProvider>
        <SafeAreaProvider initialMetrics={providerInitialMetrics}>
          <AppReadyGate>{content}</AppReadyGate>
        </SafeAreaProvider>
      </AppProvider>
    </ThemeProvider>
  );
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#F4F7F6", justifyContent: "center", alignItems: "center", padding: 24 }}>
      <Text style={{ fontSize: 20, fontWeight: "bold", color: "#0F766E", marginBottom: 12 }}>عين التاجر</Text>
      <Text style={{ fontSize: 14, color: "#667A77", textAlign: "center", marginBottom: 20 }}>
        {error?.message || "تعذر بدء الواجهة، يرجى إعادة المحاولة."}
      </Text>
      <Pressable onPress={retry} style={{ backgroundColor: "#0F766E", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 }}>
        <Text style={{ color: "#FFFFFF", fontWeight: "bold", fontSize: 15 }}>إعادة المحاولة</Text>
      </Pressable>
    </View>
  );
}
