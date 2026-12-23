import { Tabs } from 'expo-router/js-tabs';

import { TABS } from '@/navigation/tabs';

/** The landing pages. Each draws the bar itself (`AppTabs`), so the navigator draws none. */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => null} backBehavior="firstRoute" screenOptions={{ headerShown: false }}>
      {TABS.map(({ route }) => (
        <Tabs.Screen key={route} name={route} />
      ))}
    </Tabs>
  );
}
