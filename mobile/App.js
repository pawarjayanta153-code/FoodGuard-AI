import React from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/AuthContext';
import { colors } from './src/theme';
import { ForgotPasswordScreen, LoginScreen, RegisterScreen } from './src/screens/AuthScreens';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { InventoryScreen, AddFoodScreen, FoodDetailScreen } from './src/screens/InventoryScreens';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { ProfileScreen, SettingsScreen } from './src/screens/ProfileScreens';
import { PredictionScreen, ScannerScreen } from './src/screens/AIScreens';

const Root = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function BrandSplash() {
  return <View style={styles.loading}><Text style={styles.logo}>F</Text><Text style={styles.brand}>FoodGuard AI</Text><ActivityIndicator color={colors.green} style={{ marginTop: 12 }} /></View>;
}
function AccountNavigator() {
  return <AuthStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}><AuthStack.Screen name="Login" component={LoginScreen} /><AuthStack.Screen name="Register" component={RegisterScreen} /><AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} /></AuthStack.Navigator>;
}
function MainTabs() {
  const tabIcons = { Home: ['home-outline', 'home'], Inventory: ['basket-outline', 'basket'], Alerts: ['notifications-outline', 'notifications'], Analytics: ['stats-chart-outline', 'stats-chart'], Profile: ['person-circle-outline', 'person-circle'] };
  return <Tabs.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: colors.forest, tabBarInactiveTintColor: '#859287', tabBarLabelStyle: { fontSize: 9, fontWeight: '700', marginBottom: 3 }, tabBarStyle: { height: 64, paddingTop: 7, borderTopColor: colors.border, backgroundColor: colors.white }, tabBarIcon: ({ color, focused, size }) => <Ionicons name={tabIcons[route.name][focused ? 1 : 0]} size={size || 21} color={color} /> })}>
    <Tabs.Screen name="Home" component={DashboardScreen} options={{ title: 'Home' }} /><Tabs.Screen name="Inventory" component={InventoryScreen} options={{ title: 'Pantry' }} /><Tabs.Screen name="Alerts" component={NotificationsScreen} options={{ title: 'Alerts' }} /><Tabs.Screen name="Analytics" component={AnalyticsScreen} options={{ title: 'Impact' }} /><Tabs.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
  </Tabs.Navigator>;
}
function AppRouter() {
  const { user, loading } = useAuth();
  if (loading) return <BrandSplash />;
  if (!user) return <AccountNavigator />;
  return <Root.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas }, animation: 'slide_from_right' }}>
    <Root.Screen name="Main" component={MainTabs} /><Root.Screen name="AddFood" component={AddFoodScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} /><Root.Screen name="FoodDetail" component={FoodDetailScreen} /><Root.Screen name="Prediction" component={PredictionScreen} /><Root.Screen name="Scanner" component={ScannerScreen} options={{ presentation: 'modal' }} /><Root.Screen name="Settings" component={SettingsScreen} />
  </Root.Navigator>;
}
export default function App() {
  return <SafeAreaProvider><AuthProvider><NavigationContainer><StatusBar barStyle="dark-content" backgroundColor={colors.canvas} /><AppRouter /></NavigationContainer></AuthProvider></SafeAreaProvider>;
}
const styles = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas }, logo: { overflow: 'hidden', width: 48, height: 48, borderRadius: 16, textAlign: 'center', textAlignVertical: 'center', backgroundColor: colors.forest, color: '#fff', fontSize: 24, fontWeight: '900' }, brand: { marginTop: 12, color: colors.forest, fontWeight: '800', fontSize: 14, letterSpacing: -0.4 } });
