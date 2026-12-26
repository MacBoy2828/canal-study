import { Tabs } from 'expo-router';

import { FloatingTabBar } from '@/src/components/FloatingTabBar';

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Study' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
      <Tabs.Screen name="add" options={{ title: 'Add' }} />
      <Tabs.Screen name="cards" options={{ title: 'Cards' }} />
      {/* Opened from the switch at the top of Cards; not a tab of its own. */}
      <Tabs.Screen name="archive" options={{ title: 'Archive', href: null }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
